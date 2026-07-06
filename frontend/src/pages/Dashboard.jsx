import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Trash, MagnifyingGlass, Link as LinkIcon, EnvelopeSimple, ChatCircleText } from "@phosphor-icons/react";

const TYPE_ICONS = { url: LinkIcon, message: ChatCircleText, email: EnvelopeSimple };

function verdictClass(v) {
  if (v === "safe") return "text-[#00E676]";
  if (v === "suspicious") return "text-[#FFC107]";
  return "text-[#FF3333]";
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [scans, setScans] = useState([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([api.get("/stats"), api.get("/scans")]);
      setStats(s.data);
      setScans(l.data);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const del = async (id) => {
    if (!window.confirm("Delete this scan record?")) return;
    await api.delete(`/scans/${id}`);
    setScans((prev) => prev.filter((x) => x.id !== id));
    setSelected(null);
    const s = await api.get("/stats");
    setStats(s.data);
  };

  const filtered = scans.filter((s) => {
    if (filter !== "all" && s.verdict !== filter) return false;
    if (q && !s.content.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="max-w-[1400px] mx-auto p-4 md:p-8 fade-up">
      <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-1">// OPS_DASHBOARD</div>
      <h1 className="text-3xl md:text-5xl font-black tracking-tighter mb-8">Threat activity log.</h1>

      {/* Stats grid */}
      <div className="grid-lines grid grid-cols-2 md:grid-cols-4 mb-8" data-testid="stats-grid">
        {[
          { key: "total", label: "Total Scans", value: stats?.total ?? "—", color: "text-white" },
          { key: "safe", label: "Safe", value: stats?.safe ?? "—", color: "text-[#00E676]" },
          { key: "suspicious", label: "Suspicious", value: stats?.suspicious ?? "—", color: "text-[#FFC107]" },
          { key: "fraudulent", label: "Fraudulent", value: stats?.fraudulent ?? "—", color: "text-[#FF3333]" },
        ].map((s) => (
          <div key={s.key} className="p-6" data-testid={`stat-${s.key}`}>
            <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-2">{s.label}</div>
            <div className={`mono font-black text-4xl tracking-tighter ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[220px]">
          <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"/>
          <input
            data-testid="search-input"
            className="field pl-9"
            placeholder="Search content..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex gap-0 border border-white/20" data-testid="verdict-filters">
          {["all", "safe", "suspicious", "fraudulent"].map((f) => (
            <button
              key={f}
              data-testid={`filter-${f}`}
              onClick={() => setFilter(f)}
              className={`px-3 py-2 mono text-[10px] tracking-[0.2em] uppercase border-r border-white/10 last:border-r-0 ${
                filter === f ? "bg-white text-black" : "text-white/60 hover:text-white"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="border border-white/10">
        <div className="grid grid-cols-12 border-b border-white/10 bg-white/[0.02]">
          {[
            ["#", "col-span-1"],
            ["Type", "col-span-1"],
            ["Content", "col-span-6"],
            ["Score", "col-span-1"],
            ["Verdict", "col-span-2"],
            ["Actions", "col-span-1"],
          ].map(([h, c]) => (
            <div key={h} className={`${c} px-3 py-3 mono text-[10px] tracking-[0.2em] uppercase text-white/40`}>{h}</div>
          ))}
        </div>

        {loading ? (
          <div className="p-10 mono text-xs text-white/50 text-center">
            LOADING<span className="cursor"></span>
          </div>
        ) : filtered.length === 0 ? (
          <div data-testid="empty-state" className="p-10 mono text-xs text-white/50 text-center">
            &gt; No scans found. Run your first scan from the Scanner tab.
          </div>
        ) : (
          filtered.map((s, i) => {
            const Icon = TYPE_ICONS[s.scan_type];
            return (
              <button
                key={s.id}
                data-testid={`scan-row-${i}`}
                onClick={() => setSelected(s)}
                className="w-full text-left grid grid-cols-12 border-b border-white/5 hover:bg-white/[0.03] transition-colors"
              >
                <div className="col-span-1 px-3 py-3 mono text-xs text-white/40">{String(i + 1).padStart(3, "0")}</div>
                <div className="col-span-1 px-3 py-3 flex items-center gap-1 text-white/70">
                  <Icon size={14} />
                  <span className="mono text-[10px] uppercase tracking-wider">{s.scan_type}</span>
                </div>
                <div className="col-span-6 px-3 py-3 mono text-xs text-white/70 truncate">{s.content}</div>
                <div className={`col-span-1 px-3 py-3 mono text-sm font-bold ${verdictClass(s.verdict)}`}>{s.risk_score}</div>
                <div className={`col-span-2 px-3 py-3 mono text-[10px] tracking-[0.15em] uppercase font-bold ${verdictClass(s.verdict)}`}>{s.verdict}</div>
                <div className="col-span-1 px-3 py-3 flex justify-end">
                  <button
                    data-testid={`delete-${i}`}
                    onClick={(e) => { e.stopPropagation(); del(s.id); }}
                    className="text-white/40 hover:text-[#FF3333] transition-colors"
                    aria-label="Delete"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end" onClick={() => setSelected(null)}>
          <div
            data-testid="scan-detail"
            className="w-full max-w-xl bg-[#0A0A0C] border-l border-white/20 h-full overflow-y-auto p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-6">
              <div>
                <div className="mono text-[10px] tracking-[0.3em] text-white/40">// SCAN_DETAIL</div>
                <div className="mono text-xs text-white/50 mt-1">{new Date(selected.created_at).toLocaleString()}</div>
              </div>
              <button onClick={() => setSelected(null)} className="mono text-xs text-white/50 hover:text-white" data-testid="close-detail">✕ CLOSE</button>
            </div>

            <div className={`mono font-black text-7xl tracking-tighter mb-4 ${verdictClass(selected.verdict)}`}>
              {selected.risk_score}<span className="text-white/20 text-2xl align-super">/100</span>
            </div>
            <div className={`mono text-sm font-bold tracking-[0.2em] uppercase mb-6 ${verdictClass(selected.verdict)}`}>{selected.verdict}</div>

            <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-2">// TARGET</div>
            <div className="mono text-xs text-white/80 border border-white/10 p-3 mb-6 max-h-40 overflow-y-auto whitespace-pre-wrap break-words">
              {selected.content}
            </div>

            <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-2">// EXPLANATION</div>
            <p className="mono text-xs text-white/80 leading-relaxed mb-6">{selected.explanation}</p>

            <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-2">// INDICATORS ({selected.indicators?.length || 0})</div>
            <ul className="space-y-1 mb-6">
              {(selected.indicators || []).map((ind, idx) => (
                <li key={idx} className="mono text-xs text-white/70 border-b border-white/5 py-2">
                  <span className="text-white/30 mr-2">{String(idx + 1).padStart(2, "0")}</span>{ind}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
