import { useEffect, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import TerminalLoader from "@/components/TerminalLoader";
import { Link as LinkIcon, EnvelopeSimple, ChatCircleText, WarningCircle, ShieldCheck, ShieldWarning, Skull } from "@phosphor-icons/react";

const TABS = [
  { key: "url", label: "URL", icon: LinkIcon, placeholder: "https://suspicious-link.example/verify?u=..." },
  { key: "message", label: "Message / SMS", icon: ChatCircleText, placeholder: "Paste the SMS or chat message here..." },
  { key: "email", label: "Full Email", icon: EnvelopeSimple, placeholder: "Paste full email including headers, subject, and body..." },
];

function VerdictBadge({ v }) {
  if (v === "safe") return <span data-testid="verdict-badge" className="badge badge-safe"><ShieldCheck size={14} weight="bold"/> SAFE</span>;
  if (v === "suspicious") return <span data-testid="verdict-badge" className="badge badge-suspicious"><ShieldWarning size={14} weight="bold"/> SUSPICIOUS</span>;
  return <span data-testid="verdict-badge" className="badge badge-fraud"><Skull size={14} weight="bold"/> FRAUDULENT</span>;
}

function Typewriter({ text }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (!text) return;
    const id = setInterval(() => {
      setI((v) => {
        if (v >= text.length) { clearInterval(id); return v; }
        return v + 2;
      });
    }, 15);
    return () => clearInterval(id);
  }, [text]);
  return (
    <p className="mono text-sm leading-relaxed text-white/85">
      {text.slice(0, i)}
      {i < text.length && <span className="cursor"></span>}
    </p>
  );
}

export default function Scanner() {
  const [tab, setTab] = useState("url");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");

  const active = TABS.find((t) => t.key === tab);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setResult(null); setLoading(true);
    try {
      const { data } = await api.post("/scan", { scan_type: tab, content });
      setResult(data);
    } catch (ex) {
      setErr(formatApiError(ex));
    } finally { setLoading(false); }
  };

  const scoreColor = result && (
    result.verdict === "safe" ? "text-[#00E676]" :
    result.verdict === "suspicious" ? "text-[#FFC107]" :
    "text-[#FF3333]"
  );

  return (
    <div className="max-w-[1400px] mx-auto p-4 md:p-8 fade-up">
      <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-1">// THREAT_SCANNER</div>
      <h1 className="text-3xl md:text-5xl font-black tracking-tighter mb-2">
        Analyze anything.<br/><span className="text-white/40">Trust nothing.</span>
      </h1>
      <p className="mono text-xs text-white/50 mb-8">
        Paste a URL, message, or full email. Sentinel runs heuristic + LLM analysis in real-time.
      </p>

      {/* Tabs */}
      <div className="flex gap-0 border-b border-white/10 mb-6" data-testid="scanner-tabs">
        {TABS.map((t) => {
          const Icon = t.icon;
          const isActive = tab === t.key;
          return (
            <button
              key={t.key}
              data-testid={`tab-${t.key}`}
              onClick={() => { setTab(t.key); setContent(""); setResult(null); setErr(""); }}
              className={`px-4 md:px-6 py-3 mono text-xs tracking-[0.15em] uppercase flex items-center gap-2 border-b-2 transition-all ${
                isActive ? "border-white text-white" : "border-transparent text-white/40 hover:text-white/80"
              }`}
            >
              <Icon size={14} weight={isActive ? "fill" : "regular"} />
              {t.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} className="space-y-4">
        {tab === "url" ? (
          <input
            data-testid="scan-input"
            type="text"
            className="field"
            placeholder={active.placeholder}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />
        ) : (
          <textarea
            data-testid="scan-input"
            className="field mono"
            placeholder={active.placeholder}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            rows={tab === "email" ? 12 : 6}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="mono text-[10px] tracking-[0.2em] uppercase text-white/40">
            {content.length} chars &nbsp;|&nbsp; engine: heuristic + gemini-3-flash
          </div>
          <button data-testid="scan-submit" type="submit" disabled={loading || !content.trim()} className="btn-primary">
            {loading ? "SCANNING..." : "RUN SCAN →"}
          </button>
        </div>
      </form>

      {err && (
        <div data-testid="scan-error" className="mt-6 mono text-xs text-[#FF3333] border border-[#FF3333]/40 bg-[#FF3333]/10 p-3">
          &gt; ERR: {err}
        </div>
      )}

      {loading && (
        <div className="mt-8 card border-white/20">
          <TerminalLoader />
        </div>
      )}

      {result && !loading && (
        <div data-testid="scan-result" className="mt-8 fade-up">
          {/* Bento grid */}
          <div className="grid-lines grid grid-cols-1 md:grid-cols-3">
            {/* Score */}
            <div className="p-8 md:col-span-1 flex flex-col justify-between min-h-[220px]">
              <div className="mono text-[10px] tracking-[0.3em] text-white/40">// RISK_SCORE</div>
              <div className={`mono font-black text-7xl md:text-8xl tracking-tighter ${scoreColor}`}>
                {result.risk_score}
                <span className="text-white/20 text-3xl align-super">/100</span>
              </div>
              <VerdictBadge v={result.verdict} />
            </div>

            {/* Explanation */}
            <div className="p-8 md:col-span-2">
              <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-3">// AI_ANALYST_BRIEF</div>
              <Typewriter text={result.explanation} />
              <div className="mt-6 mono text-[10px] tracking-[0.3em] text-white/40 mb-2">// TARGET</div>
              <div className="mono text-xs text-white/60 break-all border-l-2 border-white/20 pl-3 py-1 max-h-24 overflow-y-auto">
                {result.content}
              </div>
            </div>
          </div>

          {/* Indicators */}
          <div className="mt-px border-t border-white/10 card">
            <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-4 flex items-center gap-2">
              <WarningCircle size={12} weight="bold"/> // THREAT_INDICATORS ({result.indicators?.length || 0})
            </div>
            {result.indicators?.length ? (
              <ul className="space-y-2">
                {result.indicators.map((ind, idx) => (
                  <li key={idx} data-testid={`indicator-${idx}`} className="mono text-xs text-white/80 flex items-start gap-3 py-2 border-b border-white/5 last:border-b-0">
                    <span className="text-white/30">{String(idx + 1).padStart(2, "0")}</span>
                    <span>{ind}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mono text-xs text-white/50">&gt; No threat indicators detected.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
