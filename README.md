
# 🛡️ CyberHelp — AI-Enabled Cyber Fraud Detection

> Real-time detection of phishing, suspicious URLs, and identity-theft attempts.
> A hybrid heuristic + LLM pipeline that classifies any input as 
**SAFE**, 
**SUSPICIOUS**, or
**FRAUDULENT**, and explains why in plain English.

---

## 📖 Table of Contents

1. [Problem Statement](#-problem-statement)
2. [Solution Overview](#-solution-overview)
3. [How Each Input Type Is Analyzed](#-how-each-input-type-is-analyzed)
   - [URL Analysis](#-url-analysis)
   - [Message / SMS Analysis](#-message--sms-analysis)
   - [Full Email Analysis](#-full-email-analysis)
4. [AI Model](#-ai-model)
5. [Risk Scoring Engine](#-risk-scoring-engine)
6. [Architecture & Workflow](#-architecture--workflow)
7. [Build Phases](#-build-phases)
8. [Tech Stack](#-tech-stack)
9. [Local Setup (Mac)](#-local-setup-mac)
10. [API Reference](#-api-reference)
11. [Screenshots](#-screenshots)
12. [Evaluation Plan](#-evaluation-plan)
13. [Roadmap](#-roadmap)

---

## 🎯 Problem Statement

Cybercrime losses crossed **$12.5B globally in 2024**, with phishing and identity theft leading the charts. The average user cannot reliably tell whether a link, SMS, or email is a scam — attacks are increasingly sophisticated, using brand impersonation, homoglyph domains, and social engineering pressure.

**Goal:** Build an AI-enabled system that:
- Detects phishing messages and suspicious URLs
- Analyzes user inputs to identify online fraud & identity theft indicators
- Provides real-time alerts with a risk score and plain-English explanation
- Classifies inputs as `SAFE`, `SUSPICIOUS`, or `FRAUDULENT`
- Offers a simple UI to check messages, links, or emails
- Improves cyber-awareness and supports early prevention

---

## 💡 Solution Overview

**CyberHelp** is a full-stack web app with a security-operations-center (SOC) aesthetic that lets any user paste a URL, SMS, or full email and get an instant threat verdict.

**Two engines run in parallel on every scan:**

1. **Rule-based heuristic engine** — deterministic pattern matcher for known indicators (suspicious TLDs, homoglyphs, brand impersonation, scam phrases, credential requests, etc.)
2. **LLM semantic analyst** — Google **Gemini 2.5 Flash** reads the raw content + heuristic signals, and returns a contextual verdict + natural-language explanation

Their outputs are **late-fused** (max score, safety-first verdict escalation) to produce a final `risk_score (0–100)`, `verdict`, `indicators[]`, and `explanation`.

Every scan is persisted so users get a **history dashboard** with stats and searchable logs — building situational awareness over time.

---

## 🧪 How Each Input Type Is Analyzed

### 🔗 URL Analysis

When a user submits a URL like `http://paypa1-secure-verify.tk/login?u=urgent`, CyberHelp runs the following pipeline:

**Step 1 — Heuristic URL parser** checks 12+ signals:

| Signal | Example | Weight |
|---|---|---|
| Insecure protocol (HTTP) | `http://...` | +15 |
| IP address instead of domain | `http://185.220.101.5/login` | +30 |
| Excessive subdomains | `secure.login.verify.example.com` | +15 |
| Suspicious TLD | `.tk`, `.zip`, `.top`, `.xyz`, `.ml`, `.gq` | +20 |
| URL shortener | `bit.ly`, `tinyurl.com`, `t.co` | +20 |
| Brand impersonation | `paypa1`, `arnaz0n`, `g00gle-support` | +30 |
| `@` obfuscation | `http://real.com@fake.com` | +25 |
| Cyrillic/homograph attack | `аpple.com` (Cyrillic 'а') | +30 |
| Unusually long hostname | `>40 chars` | +10 |
| Repeated hyphens / long digits | `secure--login-1234567.com` | +10 |
| Sensitive-action path | `/login`, `/verify`, `/secure`, `/account` | +10 |

Each fired rule contributes to a **heuristic_score** (clamped 0–100).

**Step 2 — LLM contextual analysis** (Gemini 2.5 Flash) receives the URL + heuristic signals and reasons about it. Example output:

```json
{
    \"verdict\": \"fraudulent\",
  \"risk_score\": 95,
  \"indicators\": [
    \"Typosquatting of 'PayPal' (paypa1)\",
    \"Free/abused TLD (.tk)\",
    \"Login page over insecure HTTP\",
    \"Urgency parameter (?u=urgent)\"
  ],
  \"explanation\": \"This URL impersonates PayPal by replacing the 'l' with a '1' and uses a free .tk domain frequently abused by scammers. The insecure HTTP connection on a login page is a strong phishing indicator. Do NOT enter your credentials.\"
}
```

**Step 3 — Fusion:** `final_score = max(heuristic_score, llm_score)`. If final ≥ 85 → forced FRAUDULENT.

---

### 💬 Message / SMS Analysis

When a user submits text like:

> *\"URGENT! Your HDFC bank account is suspended. Complete KYC now: http://bit.ly/kyc-update. Share OTP to secure your account.\"*

**Step 1 — Heuristic text parser** looks for:

| Signal | Example | Weight |
|---|---|---|
| Scam lexicon phrases | `verify your account`, `urgent action`, `KYC update`, `OTP`, `gift card`, `you have won`, `wire transfer` | +12 each |
| Embedded URLs | Recursively scored via URL engine | +5 base + URL score |
| Credential solicitation | Words like `SSN`, `CVV`, `PIN`, `password`, `OTP` | +20 |
| Crypto/wire payment request | `bitcoin`, `USDT`, `wallet address` | +15 |
| Urgency formatting | ALL CAPS + `!!` | +8 |
| Phone number | `+91 9999999999` | +5 |

**Step 2 — LLM read of the whole message.** Gemini identifies:
- The impersonated brand (HDFC Bank)
- Fake urgency (\"account is suspended\")
- The malicious call-to-action (share OTP)
- The suspicious shortened link

**Example output:**
```json
{
  \"verdict\": \"fraudulent\",
  \"risk_score\": 92,
  \"indicators\": [
    \"Impersonates HDFC Bank\",
    \"Fake urgency ('account suspended')\",
    \"Requests OTP (identity theft)\",
    \"Uses URL shortener (bit.ly)\",
    \"Fake KYC pretext\"
  ],
  \"explanation\": \"This is a classic bank-impersonation phishing SMS. Legitimate banks never ask for your OTP over SMS, and they don't shorten URLs. The 'account suspended / share OTP' pattern is one of the most common fraud vectors in India.\"
}
```

---

### 📧 Full Email Analysis

When a user pastes an entire email (headers + subject + body):

```
From: security@amaz0n-support.help
Reply-To: support@random-mailbox.ru
Subject: Your order #A2837 has been cancelled — action required

Dear Customer,
We detected unusual activity on your account. Click https://amaz0n-support.help/verify
to reconfirm your card details within 24 hours or your account will be
permanently locked.

Sincerely,
Amazon Security Team
```

**Step 1 — Heuristic text parser** flags:
- `unusual activity`, `reconfirm your card`, `permanently locked` (scam phrases)
- Embedded URL `https://amaz0n-support.help/verify` → recursively scored → brand impersonation + suspicious TLD
- 24-hour deadline (urgency)

**Step 2 — LLM analysis of the whole envelope.** Gemini spots subtleties heuristics miss:
- **Sender/Reply-To mismatch**: `@amaz0n-support.help` vs `@random-mailbox.ru`
- Character substitution in \"amaz0n\" (zero for 'o')
- Fake order number + fabricated urgency
- Domain `amaz0n-support.help` is not `amazon.com`

**Example output:**
```json
{
  \"verdict\": \"fraudulent\",
  \"risk_score\": 98,
  \"indicators\": [
    \"Sender domain impersonates Amazon (amaz0n vs amazon)\",
    \"Reply-To domain mismatch (.ru)\",
    \"Suspicious TLD (.help)\",
    \"Fabricated urgency (24-hour deadline)\",
    \"Requests card reconfirmation\",
    \"Generic greeting ('Dear Customer')\",
    \"Link points to lookalike domain, not amazon.com\"
  ],
  \"explanation\": \"This is a phishing email impersonating Amazon. The sender domain 'amaz0n-support.help' is a lookalike (zero instead of 'o'), the Reply-To is a Russian mailbox unrelated to Amazon, and the 24-hour deadline is designed to panic you into clicking. Delete this email — never click links in unsolicited 'account locked' notifications.\"
}
```

**Why full email > just message:**
- Sender/Reply-To domain analysis (impossible from body alone)
- Headers may contain SPF/DKIM anomalies
- Full envelope gives the LLM richer context to reason

---

## 🤖 AI Model

**Primary model:** **Google Gemini 2.5 Flash** (`gemini-2.5-flash`)

**Why this model?**

| Property | Value |
|---|---|
| Latency | ~1 second per scan |
| Cost | Free tier: 15 req/min · Paid: ~$0.075 / 1M input tokens |
| JSON adherence | Strong — reliably returns structured JSON |
| Multimodal | Yes (future: image/screenshot scanning) |
| Context window | 1M tokens (fits huge emails easily) |

**How we call it:**

```python
import google.generativeai as genai
genai.configure(api_key=os.environ[\"GEMINI_API_KEY\"])
model = genai.GenerativeModel(\"gemini-2.5-flash\")

response = await model.generate_content_async(prompt)
```

**Prompt design:** we send a strict JSON-only system prompt with the schema baked in:

```
{
  \"verdict\": \"safe\" | \"suspicious\" | \"fraudulent\",
  \"risk_score\": <0-100>,
  \"indicators\": [<short strings>],
  \"explanation\": \"<2-3 sentences for a non-technical user>\"
}
```

Plus the raw user content **plus** the heuristic signals already detected. This \"signals as hints\" pattern nudges the LLM to explicitly acknowledge or override rule-based conclusions, giving us calibrated verdicts.

**Fallback:** If Gemini fails (rate-limited, network down, invalid response), the app gracefully falls back to a heuristic-only verdict so users always get an answer.

**Interchangeable models:** The abstraction is thin — you can swap in GPT-5.4, Claude Sonnet 4.6, or Gemini 3 Flash in one line if you have those API keys.

---

## 📊 Risk Scoring Engine

**Formula:**
```
final_score = max(heuristic_score, llm_score)
```

**Verdict thresholds:**
| Score | Verdict | UI Color |
|---|---|---|
| 0–39 | 🟢 **SAFE** | Green (#00E676) |
| 40–84 | 🟡 **SUSPICIOUS** | Amber (#FFC107) |
| 85–100 | 🔴 **FRAUDULENT** | Red (#FF3333) |

**Safety-first escalation:** If `final_score ≥ 70` but the LLM said `safe`, we force it to `suspicious` — a false positive is far less harmful than a false negative in fraud detection.

**Explainability comes from two channels:**
1. **Machine-readable `indicators[]`** — every rule that fired + LLM-detected artefacts
2. **Human-readable `explanation`** — 2–3 sentence briefing, rendered with a typewriter animation to feel like real-time analyst output

---

## 🏗 Architecture & Workflow

```
┌─────────────┐    ┌─────────────┐    ┌────────────────────────────────┐
│  React SPA  │────│  FastAPI    │────│  ANALYSIS PIPELINE             │
│  (SOC UI)   │    │  gateway    │    │  ┌─────────┐  ┌──────────────┐ │
└─────────────┘    │  + JWT auth │    │  │Heuristic│→ │Gemini 2.5    │ │
                   └──────┬──────┘    │  │ engine  │  │ Flash (LLM)  │ │
                          │           │  └────┬────┘  └──────┬───────┘ │
                          │           │       └───→ FUSION ←─┘         │
                          │           └────────────┬───────────────────┘
                          │                        ▼
                          └─────────────→ MongoDB (users, scans)
```

**End-to-end request flow:**

1. **INGEST** — User submits content via Scanner UI. Client attaches JWT (httpOnly cookie + `Authorization: Bearer` fallback) and POSTs `/api/scan`.
2. **AUTH** — FastAPI validates the JWT, loads the user.
3. **HEURISTIC PASS** — Deterministic rules engine runs (<5 ms), emits signals + preliminary score.
4. **LLM PASS** — Raw content + heuristic signals are packaged into a structured prompt and sent to Gemini 2.5 Flash. Returns strict JSON.
5. **FUSION** — Max-fusion of heuristic vs LLM scores; verdict escalation if safety threshold crossed.
6. **PERSIST** — Scan is written to MongoDB (`scans` collection), scoped to the user.
7. **RENDER** — Frontend displays the result in a bento grid with a typewriter briefing.

---

## 🛠 Build Phases

The project was built in **6 phases** — each phase produced a working slice.

### Phase 1 — Discovery & Design 🎨
- Analyzed the problem statement, defined 3 input types (URL, message, email)
- Chose the *Security Operations Center* aesthetic — monochrome, JetBrains Mono, terminal echoes — to differentiate from generic SaaS UIs
- Generated design tokens (colors, spacing, borders) and locked the \"control-room grid\" layout
- Selected fonts: **Chivo** (headings) + **JetBrains Mono** (data/code)

### Phase 2 — Backend Foundation 🐍
- FastAPI skeleton with `/api` prefix routing
- MongoDB (Motor async driver) with collections: `users`, `scans`
- Environment-driven config (`MONGO_URL`, `DB_NAME`, `JWT_SECRET`, `GEMINI_API_KEY`)
- Structured logging & CORS

### Phase 3 — Authentication 🔐
- Custom JWT auth (HS256, 1-day access token)
- bcrypt password hashing
- Endpoints: `POST /api/auth/register`, `/login`, `/logout`, `GET /me`
- httpOnly cookie + `Authorization: Bearer` fallback (for cross-domain safety)
- Auto-seeded admin (`admin@sentinel.io / Sentinel@2026`) on first startup
- MongoDB unique index on `users.email`

### Phase 4 — Detection Engine 🕵️
- **URL heuristics** (`analyze_url_heuristics`) — 12+ signal detectors
- **Text heuristics** (`analyze_text_heuristics`) — scam lexicon, credential requests, urgency, embedded URLs (recursive scoring)
- **LLM integration** (`llm_analyze`) — Gemini 2.5 Flash via `google-generativeai` SDK
- **Fusion policy** — max score + safety-first verdict override
- Robust JSON parsing (strips code fences, extracts first `{...}` block, validates enum values)
- Graceful fallback to heuristic-only if LLM fails

### Phase 5 — Frontend UI ⚛️
- React 19 + React Router 7 SPA
- Route structure: `/login`, `/register`, `/scan`, `/dashboard`, `/solution`
- **AuthContext** with `useAuth()` hook (persistent session via localStorage token + cookie)
- **ProtectedRoute** wrapper for gated pages
- **Scanner page** — 3-tab interface (URL / Message / Email), bento result grid, typewriter explanation, terminal-style loading animation (\"ANALYZING_HEADERS...\", \"DECRYPTING_PAYLOAD...\")
- **Dashboard page** — stats grid, searchable + filterable history table, click-to-open detail drawer, delete action
- **Solution/Blueprint page** — expandable 6-section accordion documenting the whole approach
- Every interactive element has a `data-testid` for automated testing

### Phase 6 — Polish & Testing ✅
- Testing agent smoke test covering auth, scan, dashboard, and blueprint flows
- Test credentials documented at `/app/memory/test_credentials.md`
- Removed all AI-slop patterns: no purple gradients, no rounded pills, no generic Inter font
- Added `data-testid` audit
- Documented API + setup in this README

---

## 🧰 Tech Stack

**Frontend**
- React 19 · React Router 7
- Tailwind CSS 3
- @phosphor-icons/react (minimal icon set)
- Axios (with `withCredentials`)
- Craco (build tooling)

**Backend**
- Python 3.11+ · FastAPI · Uvicorn (async)
- Motor (async MongoDB driver)
- PyJWT + bcrypt (auth)
- google-generativeai (Gemini SDK)
- python-dotenv

**Database**
- MongoDB 7.x (local via Homebrew, or Atlas in prod)

**AI/ML**
- Google Gemini 2.5 Flash (primary)
- Interchangeable via one-line swap: GPT-5.4, Claude Sonnet 4.6, Gemini 3 Flash

---

## 💻 Local Setup (Mac)

### Prerequisites
```bash
# Homebrew
/bin/bash -c \"$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\"

# Python, Node, Yarn, MongoDB
brew install python@3.11 node yarn mongodb-community

# Start MongoDB
brew services start mongodb-community
```

### Backend
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pip install google-generativeai
```

Create `backend/.env`:
```env
MONGO_URL=\"mongodb://localhost:27017\"
DB_NAME=\"sentinel\"
CORS_ORIGINS=\"http://localhost:3000,http://localhost:3001\"
JWT_SECRET=\"change-this-to-any-random-64-char-hex\"
ADMIN_EMAIL=\"admin@sentinel.io\"
ADMIN_PASSWORD=\"Sentinel@2026\"
GEMINI_API_KEY=\"your-key-from-aistudio.google.com\"
```

Get a free Gemini key at → https://aistudio.google.com/app/apikey

Start the backend:
```bash
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

### Frontend
```bash
cd frontend
yarn install
```

Create `frontend/.env`:
```env
REACT_APP_BACKEND_URL=http://localhost:8001
```

Start the frontend:
```bash
yarn start
```

Open **http://localhost:3000** (or 3001 if 3000 is taken).

**Default login:** `admin@sentinel.io` / `Sentinel@2026`

### Startup Order (important!)
1. MongoDB (`brew services start mongodb-community`)
2. Backend (wait for `Application startup complete`)
3. Frontend (`yarn start`)

---

## 🔌 API Reference

**Base URL:** `http://localhost:8001`

### Auth

| Method | Endpoint | Body | Auth | Response |
|---|---|---|---|---|
| POST | `/api/auth/register` | `{email, password, name}` | ❌ | `{id, email, name, role, token}` |
| POST | `/api/auth/login` | `{email, password}` | ❌ | `{id, email, name, role, token}` |
| POST | `/api/auth/logout` | — | ✅ | `{ok: true}` |
| GET | `/api/auth/me` | — | ✅ | user object |

### Scan

| Method | Endpoint | Body | Auth | Response |
|---|---|---|---|---|
| POST | `/api/scan` | `{scan_type, content}` | ✅ | `ScanResult` |
| GET | `/api/scans` | — | ✅ | `[ScanResult]` |
| GET | `/api/stats` | — | ✅ | `{total, safe, suspicious, fraudulent, safe_rate}` |
| DELETE | `/api/scans/{id}` | — | ✅ | `{ok: true}` |

**`scan_type`** ∈ `\"url\"` \| `\"message\"` \| `\"email\"`

**`ScanResult` shape:**
```json
{
  \"id\": \"uuid\",
  \"user_id\": \"uuid\",
  \"scan_type\": \"url|message|email\",
  \"content\": \"string (max 5000 chars stored)\",
  \"verdict\": \"safe|suspicious|fraudulent\",
  \"risk_score\": 0-100,
  \"indicators\": [\"short strings\"],
  \"explanation\": \"2-3 sentence briefing\",
  \"heuristic_signals\": [\"only-rule-based signals\"],
  \"created_at\": \"ISO-8601 timestamp\"
}
```

---

## 📷 Screenshots

**Login page** — split-screen SOC terminal aesthetic
**Scanner** — 3-tab input, live analysis, bento result grid with typewriter explanation
**Dashboard** — dense table of history + stats grid
**Blueprint** — 6-section expandable accordion documenting the approach

*(Add screenshots to `/screenshots` folder and reference them here for demo.)*

---

## 📈 Evaluation Plan

How we prove CyberHelp improves cyber-awareness and prevents fraud:

### A. Gold-set benchmark
- 1,000 labelled samples (400 phishing URLs from PhishTank/APWG, 300 legitimate transactional emails, 300 mixed SMS)
- Measure Precision / Recall / F1 per verdict class
- **Target:** F1 ≥ 0.90 on FRAUDULENT class, ≤ 3% false-positive rate

### B. User study (50 participants)
- Pre-test: quiz on 10 phishing samples
- Post-test: same-difficulty quiz
- **Success criterion:** ≥ 25% absolute lift in correct identification

### C. Telemetry
- Scans/week, FRAUDULENT verdict share, time-to-decision
- Optional 1-question survey: \"Would you have clicked this without CyberHelp?\"

### D. Red-team drills
- Monthly novel phishing lures crafted by security team
- Measure CyberHelp's catch rate → feed misses back into rule set

### E. Community feedback loop
- Users flag mis-verdicts in UI → labelled data → supervised fine-tuning pipeline

---

## 🗺 Roadmap

**MVP (this build):** ✅ Web app with URL/message/email scanning, JWT auth, history dashboard, blueprint

**Post-hackathon:**
- 🧩 **Browser extension** — right-click \"Check with CyberHelp\", inline link highlighting on Gmail/Outlook/X
- 📡 **Enterprise API + SDK** — banks and email providers embed scanning in their apps
- 🎯 **Fine-tuned classifier** — XGBoost trained on user-labelled feedback
- 🌐 **Threat-feed integration** — PhishTank, OpenPhish, Google Safe Browsing for URL reputation
- 🔤 **Multilingual support** — Hindi, Marathi
- 📱 **iOS / Android app** with SMS/notification content scanning (with user permission)
- 🖼 **Screenshot analysis** — leverage Gemini's multimodal to scan images of suspicious messages
- 🔒 **On-device inference** — port heuristic engine to WASM for offline / privacy-first use

---

## 🙌 Credits

Built as a hackathon project. Stack: React · FastAPI · MongoDB · Gemini 2.5 Flash.

**License:** Team_Two-Factor

---

*\"Trust nothing. Verify everything.\"*