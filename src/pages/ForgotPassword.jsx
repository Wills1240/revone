import { db } from '@/api/client';

import { useState } from "react";
import { Link } from "react-router-dom";

import Logo from "@/components/revone/Logo";
import { ArrowRight } from "lucide-react";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    await db.auth.resetPasswordRequest(email);
    setLoading(false);
    setSent(true);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "var(--bg-base)" }}>
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-12"><Logo size={28} to="/" /></div>
        <div className="p-8" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
          <h1 className="font-display text-[18px] mb-2" style={{ color: "var(--text-primary)" }}>RÉINITIALISATION DU MOT DE PASSE</h1>
          <p className="font-body text-[13px] mb-6" style={{ color: "var(--text-secondary)" }}>
            Indiquez votre adresse e-mail. Vous recevrez un lien sécurisé pour définir un nouveau mot de passe.
          </p>
          {sent ? (
            <p className="p-4 font-body text-[13px]" style={{ background: "var(--emerald-bg)", color: "var(--emerald)", borderRadius: 3 }}>
              ● Si cet e-mail existe, un lien de réinitialisation vous a été envoyé.
            </p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-5">
              <div>
                <label className="label-tech block mb-2">VOTRE ADRESSE E-MAIL</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" />
              </div>
              <button className="btn-primary w-full inline-flex items-center justify-center gap-2" disabled={loading}>
                <span>{loading ? "ENVOI..." : "ENVOYER LE LIEN DE RÉINITIALISATION"}</span>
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