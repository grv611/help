import { useState } from "react";
import { CaretRight } from "@phosphor-icons/react";

const SECTIONS = [
  {
    id: "01",
    title: "High-Level Architecture",
    subtitle: "End-to-end request flow",
    body: [
      "Sentinel operates as a three-tier system: React SPA (client) → FastAPI gateway (edge) → Analysis pipeline (core).",
      "1. INGEST — User submits a URL / SMS / email through the Scanner UI. The client attaches a JWT (httpOnly cookie + Bearer fallback) and POSTs to /api/scan.",
      "2. GATEWAY — FastAPI authenticates the operator, rate-limits the request (per-user token bucket), and enqueues the payload into the analysis pipeline.",
      "3. HEURISTIC PASS — A deterministic rules engine runs first: URL parser checks TLDs, homoglyphs, shorteners, IP-hosts, brand impersonation; text parser scans for scam phrases, embedded links, credential-solicitation, and urgency triggers. This runs in <5ms and produces a preliminary score.",
      "4. LLM PASS — The signals + raw content are packaged into a structured prompt and sent to Gemini 3 Flash (via Emergent Universal Key). The model returns a JSON envelope: verdict, risk_score, indicators[], explanation.",
      "5. FUSION — A late-fusion policy takes the max of heuristic vs LLM score, escalating the verdict when either signal is high. This keeps FN rate low without exploding false positives.",
      "6. PERSIST — The scan is written to MongoDB (scans collection), attributed to the user, and streamed back to the UI which renders the bento result grid with a typewriter-effect briefing.",
    ],
  },
  {
    id: "02",
    title: "Core AI & ML Modules",
    subtitle: "Ensemble of specialized detectors",
    body: [
      "URL HEURISTIC ENGINE — hand-crafted rules covering: (a) suspicious TLDs (.zip, .top, .xyz…), (b) IP-based hosts, (c) URL shorteners, (d) Punycode / Cyrillic homograph attacks, (e) brand-lookalikes ('paypa1-security.co'), (f) '@' obfuscation, (g) sensitive path keywords (/login, /verify).",
      "TEXT NLP MODULE — regex + phrase-matching for scam lexicon (verify your account, urgent action, gift card, OTP, KYC, prize). Extracts embedded URLs and recursively scores them. Detects capitalisation-based urgency and crypto/wire payment requests.",
      "LLM SEMANTIC ANALYST — Gemini 3 Flash acts as a domain expert. Given the raw content + rule-based signals, it delivers contextual reasoning (e.g., recognising that an 'Amazon' email using amazon-support.help is impersonation) and outputs plain-English explanations that non-technical users can act on.",
      "FUSION LAYER — heuristic and LLM outputs are combined with a bias toward the higher risk signal. This mimics an ensemble classifier without training data — appropriate for a cold-start product that will collect labelled feedback over time.",
      "FUTURE UPGRADES — gradient-boosted classifier trained on user labels; sentence-transformer embeddings + FAISS for known-phishing recall; ML-Detect from PhishTank / OpenPhish feed for URL reputation.",
    ],
  },
  {
    id: "03",
    title: "Risk Scoring Engine",
    subtitle: "Explainable 0–100 threat score",
    body: [
      "Every heuristic emits a weighted signal (e.g., IP-host +30, shortener +20, brand impersonation +30). Signals are summed and clamped to [0,100] → the HEURISTIC_SCORE.",
      "The LLM returns its own LLM_SCORE and verdict, informed by the signals plus its own reasoning.",
      "FINAL_SCORE = max(HEURISTIC_SCORE, LLM_SCORE). Verdict is derived: ≥85 → FRAUDULENT, 40–84 → SUSPICIOUS, else → SAFE. If FINAL_SCORE ≥ 70 but the LLM said 'safe', we escalate to 'suspicious' (safety-first).",
      "EXPLANATIONS come from two channels: (a) machine-readable indicators list (each rule that fired + LLM-detected artefacts), and (b) a 2-3 sentence LLM briefing rendered as a typewriter to feel like real-time analyst output. This gives users both the WHAT and the WHY.",
    ],
  },
  {
    id: "04",
    title: "User Interface & Flow",
    subtitle: "Distribution across three surfaces",
    body: [
      "1. WEB APP (this build) — primary console. Tabbed input for URL / Message / Full Email. Live bento result: giant score, verdict badge, typewriter briefing, indicators list. Dashboard shows history, verdict distribution, search & filter.",
      "2. BROWSER EXTENSION (roadmap) — right-click 'Check with Sentinel'. Passive detection: highlights suspicious links inline on Gmail / Outlook / X / SMS gateways. Uses the same /api/scan endpoint with a browser-scoped API token.",
      "3. PUBLIC API (roadmap) — enterprise SDK for banks / email providers to embed inline scanning into their client apps (webhook + REST).",
      "The UI is intentionally 'Security Operations Center' — monochrome, JetBrains Mono, terminal echoes, no soft SaaS gradients. This builds operator trust: it looks like a serious analyst tool, not a marketing landing page.",
    ],
  },
  {
    id: "05",
    title: "Technology Stack",
    subtitle: "Chosen for speed, cost, and iteration",
    body: [
      "FRONTEND — React 19, React Router 7, Tailwind CSS, Phosphor icons. No heavy state library; local + React Query when history grows.",
      "BACKEND — FastAPI (async), Uvicorn, PyJWT + bcrypt for auth, Motor (async MongoDB driver), emergentintegrations for multi-LLM routing.",
      "AI/ML — Gemini 3 Flash for cost-optimal reasoning (~$0.075/M input tokens); interchangeable with GPT-5.2 / Claude Sonnet 4.6 via a single call.",
      "DATA — MongoDB for scans + users (schema-flexible for evolving indicator shapes). TTL indexes for anonymous/free-tier retention limits.",
      "INFRA — Kubernetes-native deployment (this environment), edge cache via Cloudflare, Redis for rate-limiting + hot dedup cache (recommended next step).",
      "OBSERVABILITY — structured JSON logs, per-scan trace ID, Prometheus histograms for latency + verdict distribution.",
    ],
  },
  {
    id: "06",
    title: "Impact & Evaluation",
    subtitle: "Proving cyber-awareness uplift",
    body: [
      "GOLD-SET BENCHMARK — curate 1,000 labelled samples split across (a) known phishing from PhishTank / APWG, (b) legitimate transactional emails from Enron, and (c) benign SMS. Measure Precision / Recall / F1 per verdict class. Target: F1 ≥ 0.90 on the FRAUDULENT class.",
      "USER STUDY — recruit 50 participants (mixed technical literacy). Pre-test: quiz them on 10 phishing samples. Have them use Sentinel for 2 weeks. Post-test: same-difficulty quiz. Success metric: ≥ 25% absolute lift in correct identification.",
      "TELEMETRY — track per-user: scans/week, share of FRAUDULENT verdicts acted on, time-to-decision. A rising share of 'I would have clicked this' self-reports is the strongest awareness signal.",
      "RED-TEAM — internal security team crafts novel phishing lures monthly and measures Sentinel's catch rate; results feed back into the heuristic rule set.",
      "COMMUNITY LOOP — users can flag mis-verdicts; labels feed a supervised fine-tuning pipeline. Over 3–6 months this improves both precision and calibration.",
    ],
  },
];

export default function Solution() {
  const [open, setOpen] = useState("01");

  return (
    <div className="max-w-[1200px] mx-auto p-4 md:p-8 fade-up">
      <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-1">// PROJECT_BLUEPRINT</div>
      <h1 className="text-3xl md:text-6xl font-black tracking-tighter mb-3">
        Sentinel: <span className="text-white/40">the solution document.</span>
      </h1>
      <p className="mono text-xs text-white/50 mb-10 max-w-2xl">
        End-to-end technical blueprint for an AI-enabled system that detects phishing, suspicious URLs and identity-theft attempts in real time.
      </p>

      <div className="border border-white/10" data-testid="solution-sections">
        {SECTIONS.map((s) => {
          const isOpen = open === s.id;
          return (
            <div key={s.id} className="border-b border-white/10 last:border-b-0">
              <button
                data-testid={`section-${s.id}`}
                onClick={() => setOpen(isOpen ? "" : s.id)}
                className="w-full text-left p-6 flex items-center gap-6 hover:bg-white/[0.02] transition-colors"
              >
                <div className="mono text-3xl md:text-5xl font-black text-white/20 tracking-tighter shrink-0 w-16">
                  {s.id}
                </div>
                <div className="flex-1">
                  <div className="text-lg md:text-2xl font-bold tracking-tight">{s.title}</div>
                  <div className="mono text-[10px] tracking-[0.2em] uppercase text-white/40 mt-1">{s.subtitle}</div>
                </div>
                <CaretRight
                  size={20}
                  weight="bold"
                  className={`text-white/60 transition-transform ${isOpen ? "rotate-90" : ""}`}
                />
              </button>
              {isOpen && (
                <div className="px-6 md:px-24 pb-8 space-y-4">
                  {s.body.map((p, i) => (
                    <p key={i} className="text-sm md:text-[15px] leading-relaxed text-white/75">
                      {p}
                    </p>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-10 mono text-[10px] tracking-[0.3em] text-white/30 text-center">
        //  END_OF_BLUEPRINT  ·  v1.0  ·  {new Date().getFullYear()}
      </div>
    </div>
  );
}
