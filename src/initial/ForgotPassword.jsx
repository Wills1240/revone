import { db } from '@/api/client';

import { useState } from "react";
import { Link } from "react-router-dom";

import Logo from "@/initial/Logo";
import BackLink from "@/initial/BackLink";
import Modal from "@/components/revone/Modal";
import { ArrowRight, MailCheck, UserX } from "lucide-react";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [unknown, setUnknown] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await db.auth.resetPasswordRequest(email.trim());
      setSent(true);
    } catch (err) {
      if (err.code === "account_not_found") setUnknown(true);
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center px-6 py-24" style={{ background: "var(--bg-base)" }}>
      <BackLink to="/login" gutter="px-6">Retour à la connexion</BackLink>
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-12"><Logo size={28} to="/" /></div>
        <div className="p-8" style={{ background: "var(--bg-elevated)", boxShadow: "var(--shadow-card)", borderRadius: "var(--r-lg)" }}>
          <h1 className="font-display text-[18px] mb-2" style={{ color: "var(--text-primary)" }}>RÉINITIALISATION DU MOT DE PASSE</h1>
          <p className="font-body text-[13px] mb-6" style={{ color: "var(--text-secondary)" }}>
            Indiquez votre adresse e-mail. Vous recevrez un lien sécurisé pour définir un nouveau mot de passe.
          </p>
          {sent ? (
            <div role="status" className="flex items-start gap-3 p-4 font-body text-[13px]" style={{ background: "var(--emerald-bg)", color: "var(--emerald)", borderRadius: "var(--r-sm)" }}>
              <MailCheck size={18} className="flex-shrink-0 mt-0.5" aria-hidden />
              <p>Un lien de réinitialisation vient d'être envoyé à <strong className="break-words">{email.trim()}</strong>. Il est valable une heure. Pensez à vérifier vos indésirables.</p>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-5">
              <div>
                <label className="label-tech block mb-2">VOTRE ADRESSE E-MAIL</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" />
              </div>
              {error && <p role="alert" className="p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-sm)" }}>{error}</p>}
              <button className="btn-primary w-full inline-flex items-center justify-center gap-2" disabled={loading}>
                <span>{loading ? "ENVOI..." : "ENVOYER LE LIEN DE RÉINITIALISATION"}</span>
                {!loading && <ArrowRight size={14} style={{ position: "relative", zIndex: 1 }} />}
              </button>
            </form>
          )}
        </div>
      </div>

      <Modal open={unknown} onClose={() => setUnknown(false)} size="md" icon={UserX}
        eyebrow="COMPTE INTROUVABLE" title="Aucun compte à cette adresse"
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setUnknown(false)} data-autofocus>Corriger l'adresse</button>
          <Link to="/register" className="btn-primary inline-flex items-center justify-center gap-2" onClick={() => setUnknown(false)}><span>Créer un compte</span></Link>
        </>}>
        <p className="font-body text-[13.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          Nous n'avons trouvé aucun compte REVONE associé à <strong className="break-words" style={{ color: "var(--text-primary)" }}>{email.trim()}</strong>.
          Vérifiez la saisie, ou créez votre accès avec cette adresse.
        </p>
      </Modal>
    </div>
  );
}