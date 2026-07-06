# Sentinel — AI-Enabled Cyber Fraud Detection
## Comprehensive Project Solution Document

**Role**: Lead AI Architect & Cybersecurity Expert
**Scope**: End-to-end technical blueprint for early detection & prevention of phishing, suspicious URLs and identity-theft attempts.

---

## 1. High-Level Architecture

Sentinel is a three-tier system: **React SPA (client) → FastAPI gateway (edge) → Analysis pipeline (core)**.

**End-to-end request flow (URL / SMS / Email):**

1. **INGEST.** User submits content through the Scanner UI. Client attaches a JWT (httpOnly cookie + `Authorization: Bearer` fallback) and POSTs `POST /api/scan`.
2. **GATEWAY.** FastAPI authenticates the operator, rate-limits per user (token-bucket), and dispatches the payload to the analysis pipeline. The user_id is bound to every scan for auditability.
3. **HEURISTIC PASS.** A deterministic rules engine runs first (<5 ms):
   - **URL parser** checks TLDs, homoglyphs, shorteners, IP-hosts, brand impersonation, `@` obfuscation, sensitive-path keywords.
   - **Text parser** detects scam phrases, credential solicitation, urgency triggers and embedded URLs (which are recursively re-scored).
   Result: a **heuristic score** + list of matched indicators.
4. **LLM PASS.** Raw content + heuristic signals are packaged into a structured prompt and sent to **Gemini 3 Flash** (via the Emergent Universal Key). The model returns a strict JSON envelope: `{verdict, risk_score, indicators[], explanation}`.
5. **FUSION.** Late-fusion policy: `final_score = max(heuristic_score, llm_score)`. Any verdict discrepancy is resolved with a safety-first bias (LLM says "safe" but score ≥ 70 → escalate to "suspicious"). Score ≥ 85 → forced FRAUDULENT.
6. **PERSIST + RENDER.** Scan is written to MongoDB (`scans` collection) and returned to the UI which renders a bento result grid with a typewriter-effect analyst briefing.

```
┌─────────────┐    ┌─────────────┐    ┌────────────────────────────────┐
│  React SPA  │────│  FastAPI    │────│  ANALYSIS PIPELINE             │
│  (SOC UI)   │    │  gateway    │    │  ┌─────────┐  ┌──────────────┐ │
└─────────────┘    │  + JWT      │    │  │Heuristic│→ │Gemini 3 Flash│ │
                   └──────┬──────┘    │  │ engine  │  │ (LLM)        │ │
                          │           │  └────┬────┘  └──────┬───────┘ │
                          │           │       └───→ FUSION ←─┘         │
                          │           └────────────┬───────────────────┘
                          │                        ▼
                          └─────────────→ MongoDB (users, scans)
```

---

## 2. Core AI & Machine Learning Modules

**A. URL Heuristic Engine** — hand-crafted rules covering:
- Suspicious TLDs (.zip, .top, .xyz, .tk, .ml, .gq …)
- IP-based hosts
- URL shorteners (bit.ly, tinyurl, t.co, is.gd …)
- Punycode / Cyrillic homograph attacks
- Brand-lookalikes (`paypa1-security.co`, `arnaz0n-refund.help`)
- `@` obfuscation, excessive subdomains
- Sensitive-path keywords (`/login`, `/verify`, `/secure`)

**B. Text NLP Module** — regex + phrase-matching for a scam lexicon (verify your account, urgent action, gift card, OTP, KYC, prize, wire transfer, tax refund…). Extracts embedded URLs and recursively scores them. Detects capitalisation-based urgency and crypto/wire payment requests.

**C. LLM Semantic Analyst — Gemini 3 Flash.** Acts as a domain expert. Given raw content + rule-based signals it delivers **contextual reasoning** (e.g., recognising that an "Amazon" email using `amazon-support.help` is impersonation even though the raw hostname isn't in a blocklist) and outputs plain-English explanations non-technical users can act on. Chosen for its low latency (~1 s) and low cost (~$0.075 / 1M input tokens).

**D. Fusion Layer.** Late fusion (max of heuristic vs LLM) is used because the two signals have very different failure modes: heuristics are high-precision, low-recall; the LLM is high-recall, mid-precision. Max-fusion captures the union of their strengths.

**E. Roadmap (post-MVP).**
- Supervised classifier (XGBoost / LightGBM) trained on user-labelled feedback.
- Sentence-transformer embeddings + FAISS for known-phishing recall.
- URL reputation feeds: PhishTank, OpenPhish, Google Safe Browsing.
- Fine-tuning a small LLM (e.g., Gemini 2.5 Flash Lite) on domain-specific labels.

---

## 3. Risk Scoring Engine

**Signal weights** (heuristic engine, per positive match):

| Signal | Weight |
|---|---|
| IP-address host | +30 |
| Brand impersonation | +30 |
| Cyrillic homograph | +30 |
| Suspicious TLD | +20 |
| URL shortener | +20 |
| `@` in URL | +25 |
| HTTP (no TLS) | +15 |
| Excessive subdomains | +15 |
| Sensitive-action path keyword | +10 |
| Scam phrase (each) | +12 |
| Credential request (SSN/CVV/OTP) | +20 |
| Crypto/wire request | +15 |

Signals are summed and clamped to `[0, 100]` → **heuristic_score**.

The LLM independently returns its own **llm_score** and verdict.

**final_score = max(heuristic_score, llm_score)**

**Verdict thresholds:**
- `final_score ≥ 85` → **FRAUDULENT**
- `40 ≤ final_score < 85` → **SUSPICIOUS**
- `final_score < 40` → **SAFE**

**Explanations** come from two channels: (a) machine-readable indicators list (each rule that fired + LLM-detected artefacts); (b) a 2–3 sentence LLM briefing rendered as a typewriter effect to feel like real-time analyst output. This gives users both the *what* and the *why*.

---

## 4. User Interface & Flow

**Distribution surfaces:**

1. **Web App (this MVP).** Primary console. Tabbed input for URL / Message / Full Email. Real-time result: giant risk score, verdict badge, typewriter briefing, indicators list, dashboard with history + verdict distribution + search & filter.
2. **Browser Extension (roadmap).** Right-click "Check with Sentinel", passive detection that highlights suspicious links inline on Gmail / Outlook / X / SMS gateways. Reuses `/api/scan` with a browser-scoped API token.
3. **Public / Enterprise API (roadmap).** SDK for banks and email providers to embed inline scanning in their own clients (webhook + REST + client libs).

**Design language.** Intentionally *Security Operations Center* — monochrome palette, JetBrains Mono for data, terminal echoes, 1 px hairline borders, no soft SaaS gradients. This builds operator trust: it looks like an analyst tool, not a marketing landing page.

**Simplicity guarantees.**
- One-click scan (no config, no filters).
- Verdict is legible in <1 second of glance (huge score, color-coded).
- Explanation is written for non-technical readers.
- History is searchable and every past verdict is one click away.

---

## 5. Technology Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19 + React Router 7, Tailwind CSS, Phosphor icons | Ubiquitous, fast HMR, tiny bundle for a single-tenant SPA |
| Backend | FastAPI + Uvicorn (async) | Native async I/O for LLM latency + Mongo; auto OpenAPI |
| Auth | PyJWT + bcrypt, httpOnly cookies with Bearer fallback | Stateless, revocation via short TTL; safe from XSS token theft |
| LLM router | `emergentintegrations` (multi-provider) | Swap Gemini/Claude/GPT with 1 line; universal key covers billing |
| Primary AI | Gemini 3 Flash (`gemini-3-flash-preview`) | Cheapest reasoning model with high-quality JSON adherence |
| Data | MongoDB (via Motor) | Schema-flexible for evolving indicator shapes; TTL for free-tier retention |
| Cache & rate-limit (roadmap) | Redis | Hot dedup, token-bucket per user |
| Threat feeds (roadmap) | PhishTank / OpenPhish / Google Safe Browsing | Ground-truth URL reputation |
| Infra | Kubernetes-native container | Horizontal scale; edge cache via Cloudflare |
| Observability | Structured JSON logs, per-scan trace_id, Prometheus histograms | Latency, verdict distribution, LLM error rate |

---

## 6. Impact & Evaluation

The 6th expected result — *improving cyber awareness and preventing fraud* — is validated across four axes:

**A. Gold-set benchmark.** Curate 1,000 labelled samples:
- ~400 known phishing URLs from PhishTank / APWG
- ~300 legitimate transactional emails (Enron / SpamAssassin ham)
- ~300 benign SMS / phishing-SMS from the UCI SMS Spam Collection

Measure Precision / Recall / F1 per verdict class. **Target**: F1 ≥ 0.90 on the FRAUDULENT class; ≤ 3% false-positive rate on legitimate content.

**B. User study.** Recruit 50 participants with mixed technical literacy.
- **Pre-test**: quiz them on 10 phishing samples.
- **Intervention**: use Sentinel for 2 weeks.
- **Post-test**: same-difficulty quiz.
- **Success criterion**: ≥ 25% absolute lift in correct phishing identification.

**C. Telemetry.** Track per user:
- Scans/week, share of FRAUDULENT verdicts, time-to-decision.
- Optional 1-question survey after each scan: "Would you have clicked this without Sentinel?" — the rising share of "yes" answers is the strongest awareness signal.

**D. Red-team drills.** Monthly internal exercise: security team crafts novel phishing lures (previously unseen); measure Sentinel's catch rate. Misses feed back into the heuristic rule set and LLM prompt.

**E. Community feedback loop.** Users flag mis-verdicts through the UI; labels feed a supervised fine-tuning pipeline. Over 3–6 months this improves both precision and calibration.

---

## Appendix — API Surface (implemented in this MVP)

```
POST /api/auth/register        { email, password, name }
POST /api/auth/login           { email, password }         → { token, ...user }
POST /api/auth/logout
GET  /api/auth/me                                          → user

POST /api/scan                 { scan_type, content }      → ScanResult
GET  /api/scans                                            → [ScanResult]
GET  /api/stats                                            → { total, safe, suspicious, fraudulent, safe_rate }
DELETE /api/scans/{id}
```

**ScanResult shape**
```json
{
  "id": "uuid",
  "user_id": "uuid",
  "scan_type": "url|message|email",
  "content": "string",
  "verdict": "safe|suspicious|fraudulent",
  "risk_score": 0-100,
  "indicators": ["..."],
  "explanation": "2-3 sentence briefing",
  "heuristic_signals": ["..."],
  "created_at": "ISO-8601"
}
```

---

*Document v1.0 · Sentinel Fraud Detection · 2026*
