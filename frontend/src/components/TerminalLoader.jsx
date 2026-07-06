import { useEffect, useState } from "react";

const FRAMES = [
  "INIT_SCAN_ENGINE",
  "PARSING_PAYLOAD",
  "EXTRACTING_INDICATORS",
  "CROSS_REF_THREAT_DB",
  "INVOKING_LLM_ANALYST",
  "SCORING_RISK",
  "COMPILING_REPORT",
];

export default function TerminalLoader() {
  const [i, setI] = useState(0);
  const [dots, setDots] = useState("");

  useEffect(() => {
    const t1 = setInterval(() => setI((v) => (v + 1) % FRAMES.length), 700);
    const t2 = setInterval(() => setDots((d) => (d.length >= 3 ? "" : d + ".")), 300);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, []);

  return (
    <div data-testid="terminal-loader" className="mono text-sm text-[#00E676] flex items-center gap-3">
      <span className="pulse-dot"></span>
      <span className="tracking-[0.15em]">&gt; {FRAMES[i]}{dots}</span>
    </div>
  );
}
