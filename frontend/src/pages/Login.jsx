import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { formatApiError } from "@/lib/api";
import { ShieldCheck, LockKey } from "@phosphor-icons/react";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      await login(email, pw);
      nav("/scan");
    } catch (ex) {
      setErr(formatApiError(ex));
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] grid md:grid-cols-2 fade-up">
      {/* Left panel: terminal aesthetic */}
      <div className="hidden md:flex flex-col justify-between p-10 border-r border-white/10 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            background: "url('https://images.pexels.com/photos/5380618/pexels-photo-5380618.jpeg') center/cover",
            filter: "grayscale(1)"
          }}
        />
        <div className="relative z-10 flex items-center gap-2">
          <ShieldCheck size={28} weight="duotone" />
          <span className="mono font-bold tracking-[0.2em]">CYBERHELP_</span>
        </div>
        <div className="relative z-10 mono text-xs leading-loose text-white/60 max-w-md">
          <div className="text-white/40">&gt; boot_seq: 0x01A9</div>
          <div className="text-[#00E676]">&gt; threat_intel_db... <span className="text-white/60">LOADED</span></div>
          <div className="text-[#00E676]">&gt; llm_analyst.gemini-3-flash... <span className="text-white/60">READY</span></div>
          <div className="text-[#00E676]">&gt; heuristic_engine.v2.1... <span className="text-white/60">ARMED</span></div>
          <div className="text-white/40">&gt; awaiting_operator<span className="cursor"></span></div>
        </div>
        <div className="relative z-10 mono text-[10px] tracking-[0.3em] text-white/30">
          //  CYBERHELP · YOUR FIRST LINE OF DEFENSE AGAINST ONLINE FRAUD
        </div>
      </div>

      {/* Right panel: form */}
      <div className="flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-md">
          <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-2">// OPERATOR_LOGIN</div>
          <h1 className="text-4xl md:text-5xl font-black tracking-tighter mb-8">
            Access the<br/>threat console.
          </h1>

          <form onSubmit={submit} className="space-y-5" data-testid="login-form">
            <div>
              <label className="lbl">Email</label>
              <input
                data-testid="login-email"
                type="email"
                className="field"
                placeholder="analyst@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="lbl">Password</label>
              <input
                data-testid="login-password"
                type="password"
                className="field"
                placeholder="••••••••"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                required
              />
            </div>

            {err && (
              <div data-testid="login-error" className="mono text-xs text-[#FF3333] border border-[#FF3333]/40 bg-[#FF3333]/10 p-3">
                &gt; ERR: {err}
              </div>
            )}

            <button
              data-testid="login-submit"
              type="submit"
              disabled={loading}
              className="btn-primary w-full flex items-center justify-center gap-2"
            >
              <LockKey size={16} weight="bold" />
              {loading ? "AUTHENTICATING..." : "LOGIN"}
            </button>

            <div className="mono text-xs text-white/50 pt-4 border-t border-white/10">
              No account?{" "}
              <Link to="/register" data-testid="link-register" className="text-white link-underline">
                Create operator credentials →
              </Link>
            </div>
            <div className="mono text-[10px] text-white/30 leading-relaxed">
              Demo: <span className="text-white/60">admin@sentinel.io</span> / <span className="text-white/60">Sentinel@2026</span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
