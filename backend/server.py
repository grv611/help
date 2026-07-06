from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import re
import json
import uuid
import bcrypt
import jwt
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Literal
from urllib.parse import urlparse

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, EmailStr
from motor.motor_asyncio import AsyncIOMotorClient

from emergentintegrations.llm.chat import LlmChat, UserMessage


# ---------- Config ----------
mongo_url = os.environ["MONGO_URL"]
db_name = os.environ["DB_NAME"]
client = AsyncIOMotorClient(mongo_url)
db = client[db_name]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
ACCESS_MIN = 60 * 24  # 1 day
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger("sentinel")

app = FastAPI(title="Sentinel Fraud Detection API")
api = APIRouter(prefix="/api")


# ---------- Password ----------
def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False


# ---------- JWT ----------
def create_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_MIN),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------- Models ----------
class RegisterInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class ScanInput(BaseModel):
    scan_type: Literal["url", "message", "email"]
    content: str = Field(min_length=1, max_length=20000)


class ScanResult(BaseModel):
    id: str
    user_id: str
    scan_type: str
    content: str
    verdict: Literal["safe", "suspicious", "fraudulent"]
    risk_score: int
    indicators: List[str]
    explanation: str
    heuristic_signals: List[str]
    created_at: str


# ---------- URL heuristics ----------
SUSPICIOUS_TLDS = {"zip", "mov", "review", "click", "top", "loan", "work", "gq", "tk", "ml", "cf", "ga", "xyz", "info", "biz"}
BRAND_KEYWORDS = ["paypal", "apple", "amazon", "netflix", "microsoft", "google", "facebook", "instagram", "bank", "chase", "wellsfargo", "hsbc", "sbi", "hdfc", "icici", "irs", "gov", "usps", "fedex", "dhl"]
SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "rebrand.ly", "cutt.ly"}
SCAM_PHRASES = [
    "verify your account", "click here", "urgent action", "your account is suspended",
    "confirm your identity", "wire transfer", "gift card", "one time password", "otp",
    "you have won", "prize", "lottery", "kyc update", "reactivate", "limited time",
    "act now", "unusual activity", "password expires", "tax refund",
]


def analyze_url_heuristics(url: str) -> tuple[list[str], int]:
    signals = []
    score = 0
    url_lower = url.lower().strip()

    if not re.match(r"^https?://", url_lower):
        url_lower = "http://" + url_lower

    try:
        parsed = urlparse(url_lower)
        host = parsed.hostname or ""
    except Exception:
        return ["Malformed URL"], 40

    if not host:
        return ["Malformed URL"], 40

    if parsed.scheme == "http":
        signals.append("Uses HTTP (no TLS)")
        score += 15

    if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", host):
        signals.append("IP address used instead of domain")
        score += 30

    if host.count(".") >= 3:
        signals.append(f"Excessive subdomains ({host.count('.')} dots)")
        score += 15

    tld = host.rsplit(".", 1)[-1] if "." in host else ""
    if tld in SUSPICIOUS_TLDS:
        signals.append(f"Suspicious TLD (.{tld})")
        score += 20

    if host in SHORTENERS:
        signals.append("URL shortener (obscures destination)")
        score += 20

    for brand in BRAND_KEYWORDS:
        if brand in host and not host.endswith(f".{brand}.com") and host != f"{brand}.com":
            if brand in host.replace(".", ""):
                signals.append(f"Brand impersonation attempt ({brand})")
                score += 30
                break

    if "@" in url_lower:
        signals.append("URL contains '@' (redirect obfuscation)")
        score += 25

    if re.search(r"[а-яА-Я]", url):
        signals.append("Cyrillic characters (possible homograph attack)")
        score += 30

    if len(host) > 40:
        signals.append("Unusually long hostname")
        score += 10

    if re.search(r"-{2,}|\d{5,}", host):
        signals.append("Unusual character patterns in domain")
        score += 10

    if parsed.path and any(k in parsed.path.lower() for k in ["login", "verify", "signin", "account", "secure", "update"]):
        signals.append("Sensitive-action keyword in path")
        score += 10

    return signals, min(score, 100)


def analyze_text_heuristics(text: str) -> tuple[list[str], int]:
    signals = []
    score = 0
    t = text.lower()

    for phrase in SCAM_PHRASES:
        if phrase in t:
            signals.append(f"Scam phrase: '{phrase}'")
            score += 12

    urls = re.findall(r"https?://[^\s<>\"']+", text)
    if urls:
        signals.append(f"Contains {len(urls)} URL(s)")
        score += 5
        for u in urls[:3]:
            u_signals, u_score = analyze_url_heuristics(u)
            if u_score >= 40:
                signals.append(f"Suspicious URL detected: {u[:60]}")
                score += 15

    if re.search(r"\+?\d[\d\-\s]{8,}\d", text):
        signals.append("Contains phone number")
        score += 5

    if re.search(r"[A-Z]{4,}", text) and text.count("!") >= 2:
        signals.append("Urgency-inducing formatting (CAPS + !!)")
        score += 8

    if re.search(r"\b(bitcoin|btc|eth|crypto|wallet address|usdt)\b", t):
        signals.append("Crypto/wire payment request")
        score += 15

    if re.search(r"\b(ssn|social security|cvv|pin code|password|otp)\b", t):
        signals.append("Requests sensitive credentials")
        score += 20

    return signals, min(score, 100)


# ---------- LLM Analysis ----------
async def llm_analyze(scan_type: str, content: str, heuristic_signals: list[str], heuristic_score: int) -> dict:
    system_msg = (
        "You are a senior cybersecurity threat analyst. Your job is to detect phishing, scams, "
        "and identity theft in user-provided URLs, SMS/messages, or emails. "
        "Always respond ONLY with valid minified JSON matching this schema: "
        '{"verdict": "safe" | "suspicious" | "fraudulent", '
        '"risk_score": <integer 0-100>, '
        '"indicators": [<short strings>], '
        '"explanation": "<2-3 sentence plain-English explanation for a non-technical user>"}. '
        "No markdown, no code fences, no extra prose."
    )

    prompt = f"""Analyze the following {scan_type.upper()} content for fraud, phishing, or identity theft risk.

CONTENT:
\"\"\"
{content[:6000]}
\"\"\"

RULE-BASED SIGNALS ALREADY DETECTED (score {heuristic_score}/100):
{json.dumps(heuristic_signals) if heuristic_signals else "None"}

Consider these signals but form your own independent judgment. Output ONLY the JSON object described in the system message."""

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"scan-{uuid.uuid4()}",
        system_message=system_msg,
    ).with_model("gemini", "gemini-3-flash-preview")

    try:
        response = await chat.send_message(UserMessage(text=prompt))
        raw = response.strip() if isinstance(response, str) else str(response).strip()
        # Strip code fences if present
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        # Grab first JSON object
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if match:
            raw = match.group(0)
        data = json.loads(raw)
        verdict = data.get("verdict", "suspicious").lower()
        if verdict not in ("safe", "suspicious", "fraudulent"):
            verdict = "suspicious"
        return {
            "verdict": verdict,
            "risk_score": max(0, min(100, int(data.get("risk_score", heuristic_score)))),
            "indicators": data.get("indicators", []) or [],
            "explanation": data.get("explanation", "Analysis completed."),
        }
    except Exception as e:
        logger.error(f"LLM analysis failed: {e}")
        # Fallback to heuristic-only decision
        if heuristic_score >= 60:
            verdict = "fraudulent"
        elif heuristic_score >= 30:
            verdict = "suspicious"
        else:
            verdict = "safe"
        return {
            "verdict": verdict,
            "risk_score": heuristic_score,
            "indicators": heuristic_signals[:5],
            "explanation": f"AI analysis unavailable; verdict based on {len(heuristic_signals)} rule-based signals. Score: {heuristic_score}/100.",
        }


# ---------- Auth Endpoints ----------
def _set_cookie(resp: Response, token: str):
    resp.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=ACCESS_MIN * 60,
        path="/",
    )


@api.post("/auth/register")
async def register(payload: RegisterInput, response: Response):
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": email,
        "name": payload.name,
        "password_hash": hash_password(payload.password),
        "role": "user",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    token = create_token(user_id, email)
    _set_cookie(response, token)
    return {"id": user_id, "email": email, "name": payload.name, "role": "user", "token": token}


@api.post("/auth/login")
async def login(payload: LoginInput, response: Response):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user["id"], user["email"])
    _set_cookie(response, token)
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user.get("name", ""),
        "role": user.get("role", "user"),
        "token": token,
    }


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user


# ---------- Scan Endpoints ----------
@api.post("/scan", response_model=ScanResult)
async def scan(payload: ScanInput, user: dict = Depends(get_current_user)):
    if payload.scan_type == "url":
        h_signals, h_score = analyze_url_heuristics(payload.content)
    else:
        h_signals, h_score = analyze_text_heuristics(payload.content)

    llm_out = await llm_analyze(payload.scan_type, payload.content, h_signals, h_score)

    # Combined final score: weighted avg (bias towards higher risk)
    final_score = max(llm_out["risk_score"], h_score)
    verdict = llm_out["verdict"]
    if final_score >= 70 and verdict == "safe":
        verdict = "suspicious"
    if final_score >= 85:
        verdict = "fraudulent"

    combined_indicators = list(dict.fromkeys((llm_out["indicators"] or []) + h_signals))[:10]

    result = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "scan_type": payload.scan_type,
        "content": payload.content[:5000],
        "verdict": verdict,
        "risk_score": final_score,
        "indicators": combined_indicators,
        "explanation": llm_out["explanation"],
        "heuristic_signals": h_signals,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.scans.insert_one({**result})
    return ScanResult(**result)


@api.get("/scans")
async def list_scans(user: dict = Depends(get_current_user), limit: int = 100):
    cursor = db.scans.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(limit)
    items = await cursor.to_list(limit)
    return items


@api.get("/stats")
async def stats(user: dict = Depends(get_current_user)):
    pipeline = [
        {"$match": {"user_id": user["id"]}},
        {"$group": {"_id": "$verdict", "count": {"$sum": 1}}},
    ]
    counts = {"safe": 0, "suspicious": 0, "fraudulent": 0}
    async for row in db.scans.aggregate(pipeline):
        counts[row["_id"]] = row["count"]
    total = sum(counts.values())
    return {
        "total": total,
        "safe": counts["safe"],
        "suspicious": counts["suspicious"],
        "fraudulent": counts["fraudulent"],
        "safe_rate": round((counts["safe"] / total) * 100, 1) if total else 0.0,
    }


@api.delete("/scans/{scan_id}")
async def delete_scan(scan_id: str, user: dict = Depends(get_current_user)):
    r = await db.scans.delete_one({"id": scan_id, "user_id": user["id"]})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"ok": True}


@api.get("/")
async def root():
    return {"service": "Sentinel Fraud Detection API", "status": "online"}


# ---------- Startup ----------
@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.scans.create_index("user_id")
    await db.scans.create_index("created_at")

    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@sentinel.io").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "Sentinel@2026")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Sentinel Admin",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin user: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password)}}
        )


@app.on_event("shutdown")
async def shutdown():
    client.close()


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_origin_regex=".*",
    allow_methods=["*"],
    allow_headers=["*"],
)
