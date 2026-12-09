import { db } from '@/api/client';

import { useState } from "react";
import { useNavigate } from "react-router-dom";

import Logo from "@/initial/Logo";
import BackLink from "@/initial/BackLink";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { tr } from "@/i18n";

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
    if (!resetToken) { setError(tr("Lien invalide : ouvrez le lien reçu par e-mail.")); return; }
    if (password !== confirm) { setError(tr("Les mots de passe ne correspondent pas.")); return; }
    setLoading(true); setError(null);
    try {
      await db.auth.resetPassword({ resetToken, newPassword: password });
      setSuccess(true);
      setTimeout(() => navigate("/login"), 2000);
    } catch (err) {
      setError(err?.message ?? tr("Une erreur est survenue."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center px-6 py-24" style={{ background: "var(--bg-base)" }}>
      <BackLink to="/login" gutter="px-6">{tr("Retour à la connexion")}</BackLink>
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-12"><Logo size={28} to="/" /></div>
        <div className="p-8" style={{ background: "var(--bg-elevated)", boxShadow: "var(--shadow-card)", borderRadius: "var(--r-lg)" }}>
          <h1 className="font-display text-[18px] mb-2" style={{ color: "var(--text-primary)" }}>{tr("NOUVEAU MOT DE PASSE")}</h1>
          <p className="font-body text-[13px] mb-6" style={{ color: "var(--text-secondary)" }}>{tr("Choisissez un nouveau mot de passe sécurisé.")}</p>
          {success ? (
            <p className="p-4 font-body text-[13px]" style={{ background: "var(--emerald-bg)", color: "var(--emerald)", borderRadius: "var(--r-md)" }}>{tr("● Mot de passe mis à jour. Redirection vers la connexion...")}</p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-5">
              <div>
                <label className="label-tech block mb-2">{tr("NOUVEAU MOT DE PASSE")}</label>
                <div className="relative">
                  <input type={showPw ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} className="rv-input pe-11" />
                  <button type="button" onClick={() => setShowPw(!showPw)} className="absolute end-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }}>
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="label-tech block mb-2">{tr("CONFIRMER LE MOT DE PASSE")}</label>
                <input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={`rv-input ${confirm && confirm !== password ? "is-invalid" : ""}`} />
                {confirm && confirm !== password && <p className="mt-2 font-body text-[12px]" style={{ color: "var(--crimson)" }}>{tr("✕ Les mots de passe ne correspondent pas.")}</p>}
              </div>
              {error && <div className="p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>✕ {error}</div>}
              <button type="submit" className="btn-primary w-full inline-flex items-center justify-center gap-2" disabled={loading || (!!confirm && confirm !== password)}>
                <span>{loading ? tr("MISE À JOUR...") : tr("METTRE À JOUR MON MOT DE PASSE")}</span>
                {!loading && <ArrowRight size={14} style={{ position: "relative", zIndex: 1 }} />}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}