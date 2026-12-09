// Écrans du lecteur sécurisé : mise en page, consentement, séquence d'entrée, fenêtres d'autorisation.
import { useCallback, useEffect, useRef, useState } from "react";
import Modal, { MODAL_CLOSE_MS } from "@/components/revone/Modal";
import { motion } from "framer-motion";
import { Check, CheckCircle2, ShieldCheck, MapPin, ArrowRight, Send, KeyRound } from "lucide-react";
import { tr } from "@/i18n";
import LanguageSwitcher from "@/components/revone/LanguageSwitcher";

export const SYMBOL_PATH = "M50 7L93 50L50 93L7 50ZM50 19L81 50L50 81L19 50ZM50 31L69 50L50 69L31 50Z";
export function BrandSymbol({ size = 40, className = "" }) {
  return <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden><path fill="#C9A84C" fillRule="evenodd" d={SYMBOL_PATH} /></svg>;
}

export function Centered({ children }) {
  return (
    <main className="relative min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg-base)" }}>
      <div className="absolute top-4 end-4 z-10"><LanguageSwitcher className="rv-lang--corner" id="language-viewer" /></div>
      <div className="flex flex-col items-center w-full">{children}</div>
    </main>
  );
}

export function FormCard({ icon, label, title, subtitle, children }) {
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="rv-card p-8 max-w-md w-full" aria-labelledby="viewer-card-title">
      <div className="text-center mb-6">
        <div className="flex justify-center">{icon}</div>
        <div className="mt-3 label-tech">{label}</div>
        <h1 id="viewer-card-title" className="mt-2 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{title}</h1>
        {subtitle && <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{subtitle}</p>}
      </div>
      {children}
    </motion.section>
  );
}

export function ToolBtn({ children, onClick, title, isBlocked }) {
  return (
    <button onClick={onClick} title={title} aria-label={title}
      className="inline-flex items-center justify-center w-8 h-8 transition-colors"
      style={{ background: isBlocked ? "var(--crimson-bg)" : "var(--bg-surface)", borderRadius: "var(--r-sm)", color: isBlocked ? "var(--crimson)" : "var(--text-primary)" }}>
      {children}
    </button>
  );
}

// Consentement explicite à la journalisation (RGPD), recueilli AVANT toute géolocalisation.
export function ConsentCard({ fileName, onAccept, onRefuse, owner = false }) {
  const [agree, setAgree] = useState(false);
  const [gps, setGps] = useState(true);
  return (
    <FormCard icon={<BrandSymbol size={44} />} label={owner ? tr("VOTRE DOCUMENT") : tr("DOCUMENT CONFIDENTIEL")} title={owner ? tr("OUVERTURE TRACÉE") : tr("AVANT D'OUVRIR CE DOCUMENT")}
      subtitle={owner
        ? <>« <strong style={{ color: "var(--text-primary)" }}>{fileName}</strong>{" "}{tr("» est sous protection REVONE. Votre ouverture est inscrite dans votre journal de traçabilité, comme celle de tout destinataire.")}</>
        : <>« <strong style={{ color: "var(--text-primary)" }}>{fileName}</strong>{" "}{tr("» est protégé par REVONE. Son ouverture est journalisée et communiquée à l'expéditeur.")}</>}>
      <ul className="space-y-2.5 mb-5 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
        <li className="flex gap-2.5"><span aria-hidden className="mt-[7px] w-1.5 h-1.5 flex-shrink-0 rounded-full" style={{ background: "var(--gold)" }} />{tr("Date et heure, appareil et navigateur, adresse IP et localisation.")}</li>
        <li className="flex gap-2.5"><span aria-hidden className="mt-[7px] w-1.5 h-1.5 flex-shrink-0 rounded-full" style={{ background: "var(--gold)" }} />{tr("Localisation précise uniquement si vous l'autorisez : le quartier, la commune et la ville sont déduits de votre position via OpenStreetMap ; sinon, approximative (adresse IP), via ipapi.co.")}</li>
        <li className="flex gap-2.5"><span aria-hidden className="mt-[7px] w-1.5 h-1.5 flex-shrink-0 rounded-full" style={{ background: "var(--gold)" }} />{owner
          ? tr("Les tentatives de capture et de copie sont bloquées et journalisées ; le téléchargement et l'impression vous restent permis et sont tracés.")
          : tr("Toute action non autorisée (téléchargement, impression, copie, capture) est bloquée et signalée à l'expéditeur avec votre localisation.")}</li>
      </ul>
      <label className="flex items-center justify-between gap-3 p-3 mb-3 cursor-pointer" style={{ background: "var(--bg-surface)", borderRadius: "var(--r-md)" }}>
        <span className="flex items-center gap-2 font-body text-[13px]" style={{ color: "var(--text-primary)" }}><MapPin size={15} style={{ color: "var(--gold-dark)" }} aria-hidden />{" "}{tr("Partager ma position précise")}</span>
        <input type="checkbox" checked={gps} onChange={(e) => setGps(e.target.checked)} className="w-4 h-4 accent-[var(--gold)]" />
      </label>
      <label className="flex items-start gap-3 mb-5 cursor-pointer font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[var(--gold)]" />
        <span>{owner ? tr("J'ai compris que cette ouverture est journalisée. ") : tr("J'ai compris et j'accepte que ma consultation soit journalisée. ")}<a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "var(--gold-dark)" }}>{tr("Politique de confidentialité")}</a></span>
      </label>
      <button className="btn-primary w-full" disabled={!agree} onClick={() => onAccept({ gps })}><span className="inline-flex items-center justify-center gap-2">{tr("ACCEPTER ET CONTINUER")}{" "}<ArrowRight size={14} aria-hidden /></span></button>
      <button className="btn-secondary w-full mt-2" onClick={onRefuse}>{tr("REFUSER")}</button>
    </FormCard>
  );
}

// Séquence d'entrée : les contrôles franchis s'affichent un à un avant l'ouverture du document.
const STEPS = [tr("Identité vérifiée"), tr("Session sécurisée ouverte"), tr("Document déchiffré"), tr("Protection active")];
export function EntrySequence({ fileName, onDone, ready = true }) {
  const [shown, setShown] = useState(0);
  const [timeline, setTimeline] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const finished = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    const timers = STEPS.map((_, i) => setTimeout(() => setShown(i + 1), 140 + i * 170));
    timers.push(setTimeout(() => setTimeline(true), 140 + STEPS.length * 170 + 120));
    return () => timers.forEach(clearTimeout);
  }, []);
  // Les deux dernières étapes ne sont cochées que lorsque le document est réellement prêt
  const done = ready ? shown : Math.min(shown, 2);
  useEffect(() => {
    if (!timeline || !ready || finished.current) return undefined;
    finished.current = true;
    if (reduce) { doneRef.current(); return undefined; }
    setLeaving(true);
    window.setTimeout(() => doneRef.current(), 380);
    return undefined;
  }, [timeline, ready, reduce]);
  return (
    <motion.div className="fixed inset-0 z-[9990] flex items-center justify-center" style={{ background: "#050505", pointerEvents: "all" }} role="status" aria-label={tr("Ouverture sécurisée du document")}
      initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: leaving ? 0.38 : 0.2, ease: [0.32, 0.72, 0, 1] }}>
      <div className="text-center px-6">
        <motion.div initial={{ scale: 0.8, opacity: 0, rotate: -45 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }} className="flex justify-center">
          <BrandSymbol size={68} />
        </motion.div>
        <div className="mt-6 font-display text-[11px] uppercase tracking-[0.3em]" style={{ color: "#C9A84C" }}>{tr("OUVERTURE SÉCURISÉE")}</div>
        <div className="mt-2 font-display text-[15px] max-w-sm truncate mx-auto" style={{ color: "#EDEBE6" }}>{fileName}</div>
        <ul className="mt-8 space-y-2.5 inline-block text-start">
          {STEPS.map((s, i) => (
            <motion.li key={s} initial={{ opacity: 0, x: -8 }} animate={{ opacity: i < done ? 1 : 0.25, x: 0 }} transition={{ duration: 0.25 }} className="flex items-center gap-3 font-body text-[13px]" style={{ color: "#EDEBE6" }}>
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full" style={{ border: "1px solid #C9A84C", background: i < done ? "#C9A84C" : "transparent" }}>
                {i < done && <Check size={12} color="#141414" strokeWidth={3} aria-hidden />}
              </span>
              {s}
            </motion.li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}

// Fenêtre du lecteur : la fenêtre commune du système (atterrissage, agrandissement jusqu'au contenu, envol à la
// fermeture). Elle joue elle-même son envol puis prévient le parent, qui la démonte. Les enfants peuvent être une
// fonction recevant « close ».
function ViewerModal({ label, title, icon, onClose, children, z = 9998, narrow = false }) {
  const [open, setOpen] = useState(true);
  const closing = useRef(false);
  const close = useCallback(() => {
    if (!onClose || closing.current) return;
    closing.current = true;
    setOpen(false);
    window.setTimeout(onClose, MODAL_CLOSE_MS);
  }, [onClose]);
  return (
    <Modal open={open} onClose={onClose ? close : undefined} eyebrow={label} title={title} icon={icon} z={z} size={narrow ? "sm" : "md"}
      label={title || label ? undefined : tr("Information")}>
      {typeof children === "function" ? children(close) : children}
    </Modal>
  );
}

export function RequestModal({ label, sent, busy, message, onMessage, onSubmit, onClose, onEnterCode }) {
  if (sent) return (
    <ViewerModal onClose={onClose}>
      {(close) => (
      <div className="text-center py-4">
        <CheckCircle2 size={40} style={{ color: "var(--emerald)", margin: "0 auto 16px" }} aria-hidden />
        <div className="font-display text-[16px]" style={{ color: "var(--text-primary)" }}>{tr("DEMANDE TRANSMISE")}</div>
        <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Le propriétaire vous enverra un")}{" "}<strong>{tr("code d'autorisation")}</strong>{tr(". Une fois reçu, saisissez-le ici.")}</p>
        <button onClick={onEnterCode} className="btn-primary mt-5 w-full"><span>{tr("SAISIR MON CODE D'AUTORISATION")}</span></button>
        <button onClick={close} className="btn-secondary mt-2 w-full">{tr("FERMER")}</button>
      </div>
      )}
    </ViewerModal>
  );
  return (
    <ViewerModal label={tr("ACTION PROTÉGÉE")} title={tr("DEMANDE D'AUTORISATION")} icon={Send} onClose={onClose}>
      {(close) => (<>
      <div className="rv-callout rv-callout--crimson mb-4">
        <p className="font-body text-[13px]">{tr("L'action «")}{" "}<strong>{label}</strong>{" "}{tr("» est bloquée par le propriétaire de ce document.")}</p>
      </div>
      <p className="font-body text-[13px] mb-4" style={{ color: "var(--text-secondary)" }}>{tr("Envoyez une demande : le propriétaire vous transmettra un")}{" "}<strong>{tr("code d'autorisation")}</strong>{" "}{tr("à usage unique.")}</p>
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label htmlFor="req-motif" className="label-tech block mb-2">{tr("MOTIF DE LA DEMANDE (FACULTATIF)")}</label>
          <textarea id="req-motif" value={message} onChange={(e) => onMessage(e.target.value)} rows={3} className="rv-input" maxLength={1000} placeholder={tr("Ex. : archivage du document signé")} />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? tr("ENVOI EN COURS") : tr("ENVOYER LA DEMANDE")}</span></button>
        <button type="button" onClick={close} className="btn-secondary w-full">{tr("ANNULER")}</button>
      </form>
      </>)}
    </ViewerModal>
  );
}

export function AuthCodeModal({ label, pending, value, onChange, error, busy, onSubmit, onClose }) {
  return (
    <ViewerModal label={tr("AUTORISATION REQUISE")} title={tr("CODE D'AUTORISATION")} icon={KeyRound} onClose={onClose} z={9997} narrow>
      {(close) => (<>
      <p className="font-body text-[13px] mb-4" style={{ color: "var(--text-secondary)" }}>{tr("Saisissez le code reçu du propriétaire pour :")}{" "}<strong>{label}</strong>.</p>
      {pending && (
        <div className="mb-3 rv-callout rv-callout--gold font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }}>{tr("Votre demande est en attente d'approbation")}</div>
      )}
      <form onSubmit={onSubmit} className="space-y-3">
        <input required value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="rv-input text-center w-full" aria-label={tr("Code d'autorisation")}
          style={{ letterSpacing: "0.4em", fontSize: 18, fontWeight: 700, userSelect: "text", WebkitUserSelect: "text" }} placeholder={tr("XXXXXXXX")} maxLength={12} autoComplete="one-time-code" />
        {error && <div role="alert" className="rv-callout rv-callout--crimson font-display text-[11px] uppercase tracking-[0.1em]">{error}</div>}
        <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? tr("VÉRIFICATION EN COURS") : tr("VALIDER ET CONTINUER")}</span></button>
        <button type="button" onClick={close} className="btn-secondary w-full">{tr("ANNULER")}</button>
      </form>
      </>)}
    </ViewerModal>
  );
}

export function ApprovedActionModal({ type, label, onRun }) {
  return (
    <ViewerModal z={9996} narrow>
      <div className="text-center mb-5">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full mb-3" style={{ background: "var(--emerald-bg)" }}>
          <ShieldCheck size={24} style={{ color: "var(--emerald)" }} aria-hidden />
        </div>
        <div className="label-tech" style={{ color: "var(--emerald)" }}>{tr("CODE VALIDÉ")}</div>
        <h2 className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)" }}>{tr("ACTION AUTORISÉE")}</h2>
        <p className="font-body text-[13px] mt-2" style={{ color: "var(--text-secondary)" }}>{tr("Cliquez pour effectuer :")}{" "}<strong>{label}</strong></p>
      </div>
      <button onClick={onRun} className="btn-primary w-full">
        <span>{type === "download" ? tr("TÉLÉCHARGER") : type === "print" ? tr("IMPRIMER") : tr("CONTINUER")}</span>
      </button>
    </ViewerModal>
  );
}
