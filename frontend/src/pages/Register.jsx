import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { formatApiError } from "@/lib/api";
import { UserPlus } from "@phosphor-icons/react";

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      await register(name, email, pw);
      nav("/scan");
    } catch (ex) {
      setErr(formatApiError(ex));
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-6 fade-up">
      <div className="w-full max-w-md">
        <div className="mono text-[10px] tracking-[0.3em] text-white/40 mb-2">// NEW_OPERATOR</div>
        <h1 className="text-4xl md:text-5xl font-black tracking-tighter mb-8">
          Provision<br/>your console.
        </h1>

        <form onSubmit={submit} className="space-y-5" data-testid="register-form">
          <div>
            <label className="lbl">Name / Callsign</label>
            <input data-testid="reg-name" type="text" className="field" placeholder="Analyst 01"
                   value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="lbl">Email</label>
            <input data-testid="reg-email" type="email" className="field" placeholder="you@company.com"
                   value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="lbl">Password</label>
            <input data-testid="reg-password" type="password" className="field" placeholder="At least 6 characters"
                   value={pw} onChange={(e) => setPw(e.target.value)} required minLength={6} />
          </div>

          {err && (
            <div data-testid="register-error" className="mono text-xs text-[#FF3333] border border-[#FF3333]/40 bg-[#FF3333]/10 p-3">
              &gt; ERR: {err}
            </div>
          )}

          <button data-testid="register-submit" type="submit" disabled={loading}
                  className="btn-primary w-full flex items-center justify-center gap-2">
            <UserPlus size={16} weight="bold" />
            {loading ? "PROVISIONING..." : "CREATE ACCOUNT"}
          </button>

          <div className="mono text-xs text-white/50 pt-4 border-t border-white/10">
            Already have credentials?{" "}
            <Link to="/login" data-testid="link-login" className="text-white link-underline">Login →</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
