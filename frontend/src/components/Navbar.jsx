import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { ShieldCheck, SignOut } from "@phosphor-icons/react";

export default function Navbar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  const onLogout = async () => {
    await logout();
    nav("/login");
  };

  const linkClass = ({ isActive }) =>
    `mono text-xs tracking-[0.2em] uppercase transition-colors ${
      isActive ? "text-white" : "text-white/50 hover:text-white"
    }`;

  return (
    <header
      data-testid="app-navbar"
      className="sticky top-0 z-40 border-b border-white/10 backdrop-blur-xl bg-black/70"
    >
      <div className="max-w-[1400px] mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <Link to="/" data-testid="brand-link" className="flex items-center gap-2">
          <ShieldCheck size={22} weight="duotone" className="text-white" />
          <span className="mono font-bold tracking-[0.15em] text-sm">CYBERHELP_</span>
          <span className="mono text-white/40 text-[10px] tracking-[0.2em] hidden sm:inline">FRAUD.INTEL</span>
        </Link>

        {user && user !== false && (
          <nav className="flex items-center gap-6">
            <NavLink to="/scan" className={linkClass} data-testid="nav-scan">Scanner</NavLink>
            <NavLink to="/dashboard" className={linkClass} data-testid="nav-dashboard">Dashboard</NavLink>
            <NavLink to="/solution" className={linkClass} data-testid="nav-solution">Blueprint</NavLink>
            <button
              data-testid="logout-btn"
              onClick={onLogout}
              className="mono text-xs tracking-[0.2em] uppercase text-white/50 hover:text-white flex items-center gap-1"
            >
              <SignOut size={14} /> LOGOUT
            </button>
          </nav>
        )}
      </div>
    </header>
  );
}
