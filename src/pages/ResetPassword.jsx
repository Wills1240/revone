import { db } from '@/api/client';

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import Logo from "@/components/revone/Logo";
import { Eye, EyeOff, ArrowRight } from "lucide-react";

export default function ResetPassword() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const resetToken = urlParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    if (!resetToken) { setError("Lien invalide : ouvrez le lien reçu par e-mail."); return; }
    if (password !== confirm) { setError("Les mots de passe ne correspondent pas."); return; }
    setLoading(true); setError(null);
    try {
      await db.auth.resetPassword({ resetToken, newPassword: password });
      setSuccess(true);
      setTimeout(() => navigate("/login"), 2000);
    } catch (err) {
      setError(err?.message ?? "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "var(--bg-base)" }}>
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-12"><Logo size={28} to="/" /></div>
        <div className="p-8" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
          <h1 className="font-display text-[18px] mb-2" style={{ color: "var(--text-primary)" }}>NOUVEAU MOT DE PASSE</h1>
          <p className="font-body text-[13px] mb-6" style={{ color: "var(--text-secondary)" }}>Choisissez un nouveau mot de passe sécurisé.</p>
          {success ? (
            <p className="p-4 font-body text-[13px]" style={{ background: "var(--emerald-bg)", color: "var(--emerald)", borderRadius: 3 }}>
              ● Mot de passe mis à jour. Redirection vers la connexion...
            </p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-5">
              <div>
                <label className="label-tech block mb-2">NOUVEAU MOT DE PASSE</label>
                <div className="relative">
                  <input type={showPw ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} className="rv-input pr-11" />
                  <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }}>
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="label-tech block mb-2">CONFIRMER LE MOT DE PASSE</label>
                <input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={`rv-input ${confirm && confirm !== password ? "is-invalid" : ""}`} />
                {confirm && confirm !== password && <p className="mt-2 font-body text-[12px]" style={{ color: "var(--crimson)" }}>✕ Les mots de passe ne correspondent pas.</p>}
              </div>
              {error && <div className="p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: 3 }}>✕ {error}</div>}
              <button type="submit" className="btn-primary w-full inline-flex items-center justify-center gap-2" disabled={loading || (!!confirm && confirm !== password)}>
                <span>{loading ? "MISE À JOUR..." : "METTRE À JOUR MON MOT DE PASSE"}</span>
                {!loading && <ArrowRight size={14} style={{ position: "relative", zIndex: 1 }} />}
              </button>
            </form>
          )}
          <div className="mt-6 text-center">
            <Link to="/login" className="font-display text-[11px] uppercase tracking-[0.12em]" style={{ color: "var(--text-muted)" }}>← Retour à la connexion</Link>
          </div>
        </div>
      </div>
    </div>
  );
}