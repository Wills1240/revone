// Écrans du lecteur sécurisé : mise en page, consentement, séquence d'entrée, fenêtres d'autorisation.
import { useCallback, useEffect, useRef, useState } from "react";
import GrowBox from "@/components/revone/GrowBox";
import { motion } from "framer-motion";
import { Check, X, CheckCircle2, ShieldCheck, MapPin } from "lucide-react";

export const SYMBOL_PATH = "M50 7L93 50L50 93L7 50ZM50 19L81 50L50 81L19 50ZM50 31L69 50L50 69L31 50Z";
export function BrandSymbol({ size = 40, className = "" }) {
  return <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden><path fill="#C9A84C" fillRule="evenodd" d={SYMBOL_PATH} /></svg>;
}

export function Centered({ children }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg-base)" }}>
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
      className="inline-flex items-center justify-center w-8 h-8 rounded transition-colors"
      style={{ background: "var(--bg-base)", border: `1px solid ${isBlocked ? "var(--crimson)" : "var(--rv-border)"}`, color: isBlocked ? "var(--crimson)" : "var(--text-primary)" }}>
      {children}
    </button>
  );
}

// Consentement explicite à la journalisation (RGPD), recueilli AVANT toute géolocalisation.
export function ConsentCard({ fileName, onAccept, onRefuse }) {
  const [agree, setAgree] = useState(false);
  const [gps, setGps] = useState(true);
  return (
    <FormCard icon={<BrandSymbol size={44} />} label="◈ DOCUMENT CONFIDENTIEL" title="AVANT D'OUVRIR CE DOCUMENT"
      subtitle={<>« <strong style={{ color: "var(--text-primary)" }}>{fileName}</strong> » est protégé par REVONE. Son ouverture est journalisée et communiquée à l'expéditeur.</>}>
      <ul className="space-y-2.5 mb-5 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
        <li className="flex gap-2.5"><span aria-hidden className="mt-1.5 w-1.5 h-1.5 flex-shrink-0 rotate-45" style={{ background: "var(--gold)" }} />Date et heure, appareil et navigateur, adresse IP et localisation.</li>
        <li className="flex gap-2.5"><span aria-hidden className="mt-1.5 w-1.5 h-1.5 flex-shrink-0 rotate-45" style={{ background: "var(--gold)" }} />Localisation précise uniquement si vous l'autorisez ; sinon, approximative (adresse IP), via ipapi.co et BigDataCloud.</li>
        <li className="flex gap-2.5"><span aria-hidden className="mt-1.5 w-1.5 h-1.5 flex-shrink-0 rotate-45" style={{ background: "var(--gold)" }} />Les tentatives de capture, de copie ou d'impression non autorisées sont bloquées et signalées.</li>
      </ul>
      <label className="flex items-center justify-between gap-3 p-3 mb-3 cursor-pointer" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
        <span className="flex items-center gap-2 font-body text-[13px]" style={{ color: "var(--text-primary)" }}><MapPin size={15} style={{ color: "var(--gold-dark)" }} aria-hidden /> Partager ma position précise</span>
        <input type="checkbox" checked={gps} onChange={(e) => setGps(e.target.checked)} className="w-4 h-4 accent-[var(--gold)]" />
      </label>
      <label className="flex items-start gap-3 mb-5 cursor-pointer font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[var(--gold)]" />
        <span>J'ai compris et j'accepte que ma consultation soit journalisée. <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "var(--gold-dark)" }}>Politique de confidentialité</a></span>
      </label>
      <button className="btn-primary w-full" disabled={!agree} onClick={() => onAccept({ gps })}><span>ACCEPTER ET CONTINUER ◈</span></button>
      <button className="btn-secondary w-full mt-2" onClick={onRefuse}>REFUSER</button>
    </FormCard>
  );
}

// Séquence d'entrée : les contrôles franchis s'affichent un à un avant l'ouverture du document.
const STEPS = ["Identité vérifiée", "Session sécurisée ouverte", "Document déchiffré", "Protection active"];
export function EntrySequence({ fileName, onDone }) {
  const [done, setDone] = useState(0);
  const finished = useRef(false);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { onDone(); return undefined; }
    const timers = STEPS.map((_, i) => setTimeout(() => setDone(i + 1), 220 + i * 230));
    timers.push(setTimeout(() => { if (!finished.current) { finished.current = true; onDone(); } }, 220 + STEPS.length * 230 + 260));
    return () => timers.forEach(clearTimeout);
  }, [onDone]);
  return (
    <div className="fixed inset-0 z-[9990] flex items-center justify-center" style={{ background: "#050505" }} role="status" aria-label="Ouverture sécurisée du document">
      <div className="text-center px-6">
        <motion.div initial={{ scale: 0.8, opacity: 0, rotate: -45 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="flex justify-center">
          <BrandSymbol size={68} />
        </motion.div>
        <div className="mt-6 font-display text-[11px] uppercase tracking-[0.3em]" style={{ color: "#C9A84C" }}>OUVERTURE SÉCURISÉE</div>
        <div className="mt-2 font-display text-[15px] max-w-sm truncate mx-auto" style={{ color: "#EDEBE6" }}>{fileName}</div>
        <ul className="mt-8 space-y-2.5 inline-block text-left">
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
    </div>
  );
}

// Fenêtre du lecteur : apparaît réduite à son titre, s'agrandit jusqu'à la taille de son contenu, se replie à la
// fermeture (Échap, clic sur le fond, bouton). Les enfants peuvent être une fonction recevant « close ».
function Modal({ label, title, onClose, children, z = 9998, narrow = false }) {
  const [closing, setClosing] = useState(false);
  const idRef = useRef(`vm-${Math.random().toString(36).slice(2)}`);
  const close = useCallback(() => {
    if (!onClose) return;
    setClosing(true);
    window.setTimeout(onClose, 420);
  }, [onClose]);
  useEffect(() => {
    const prev = document.activeElement;
    const t = window.setTimeout(() => document.querySelector(`[data-viewer-modal="${idRef.current}"]`)?.querySelector("textarea,input,button")?.focus(), 180);
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(t); window.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [close]);
  return (
    <div className={`rv-modal rv-modal--top fixed inset-0 flex justify-center px-6 ${closing ? "is-closing" : "is-open"}`} style={{ zIndex: z }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="rv-modal__backdrop" aria-hidden />
      <GrowBox open={!closing} role="dialog" aria-modal="true" aria-labelledby={title ? `${idRef.current}-title` : undefined} data-viewer-modal={idRef.current}
        className={`rv-modal__card relative w-full ${narrow ? "max-w-sm" : "max-w-md"}`} style={{ border: "1px solid var(--border-strong)" }}>
        {(label || title) && (
          <div className="flex items-center justify-between px-6 pt-6 pb-4">
            <div>
              {label && <div className="label-tech" style={{ color: "var(--gold-dark)" }}>{label}</div>}
              {title && <h2 id={`${idRef.current}-title`} className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)" }}>{title}</h2>}
            </div>
            {onClose && <button onClick={close} className="rv-iconbtn" aria-label="Fermer"><X size={18} /></button>}
          </div>
        )}
        <div className={label || title ? "px-6 pb-6" : "p-6"}>
          {typeof children === "function" ? children(close) : children}
        </div>
      </GrowBox>
    </div>
  );
}

export function RequestModal({ label, sent, busy, message, onMessage, onSubmit, onClose, onEnterCode }) {
  if (sent) return (
    <Modal onClose={onClose}>
      {(close) => (
      <div className="text-center py-4">
        <CheckCircle2 size={40} style={{ color: "var(--emerald)", margin: "0 auto 16px" }} aria-hidden />
        <div className="font-display text-[16px]" style={{ color: "var(--text-primary)" }}>DEMANDE TRANSMISE</div>
        <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
          Le propriétaire vous enverra un <strong>code d'autorisation</strong>. Une fois reçu, saisissez-le ici.
        </p>
        <button onClick={onEnterCode} className="btn-primary mt-5 w-full"><span>SAISIR MON CODE D'AUTORISATION</span></button>
        <button onClick={close} className="btn-secondary mt-2 w-full">FERMER</button>
      </div>
      )}
    </Modal>
  );
  return (
    <Modal label="◈ ACTION PROTÉGÉE" title="DEMANDE D'AUTORISATION" onClose={onClose}>
      {(close) => (<>
      <div className="p-3 mb-4" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)", borderRadius: 4 }}>
        <p className="font-body text-[13px]" style={{ color: "var(--crimson)" }}>L'action « <strong>{label}</strong> » est bloquée par le propriétaire de ce document.</p>
      </div>
      <p className="font-body text-[13px] mb-4" style={{ color: "var(--text-secondary)" }}>Envoyez une demande : le propriétaire vous transmettra un <strong>code d'autorisation</strong> à usage unique.</p>
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label htmlFor="req-motif" className="label-tech block mb-2">MOTIF DE LA DEMANDE (FACULTATIF)</label>
          <textarea id="req-motif" value={message} onChange={(e) => onMessage(e.target.value)} rows={3} className="rv-input" maxLength={1000} placeholder="Ex. : archivage du document signé" />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "ENVOI…" : "ENVOYER LA DEMANDE ◈"}</span></button>
        <button type="button" onClick={close} className="btn-secondary w-full">ANNULER</button>
      </form>
      </>)}
    </Modal>
  );
}

export function AuthCodeModal({ label, pending, value, onChange, error, busy, onSubmit, onClose }) {
  return (
    <Modal label="◈ AUTORISATION REQUISE" title="CODE D'AUTORISATION" onClose={onClose} z={9997} narrow>
      {(close) => (<>
      <p className="font-body text-[13px] mb-4" style={{ color: "var(--text-secondary)" }}>Saisissez le code reçu du propriétaire pour : <strong>{label}</strong>.</p>
      {pending && (
        <div className="mb-3 p-2 font-display text-[11px] uppercase tracking-[0.1em]" style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", borderRadius: 4, border: "1px solid var(--border-strong)" }}>
          ◈ Votre demande est en attente d'approbation
        </div>
      )}
      <form onSubmit={onSubmit} className="space-y-3">
        <input required value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="rv-input text-center w-full" aria-label="Code d'autorisation"
          style={{ letterSpacing: "0.4em", fontSize: 18, fontWeight: 700, userSelect: "text", WebkitUserSelect: "text" }} placeholder="XXXXXXXX" maxLength={12} autoComplete="one-time-code" />
        {error && <div role="alert" className="p-2 font-display text-[11px] uppercase tracking-[0.1em]" style={{ background: "var(--crimson-bg)", color: "var(--crimson)", borderRadius: 4 }}>◈ {error}</div>}
        <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "VÉRIFICATION…" : "VALIDER ET CONTINUER ◈"}</span></button>
        <button type="button" onClick={close} className="btn-secondary w-full">ANNULER</button>
      </form>
      </>)}
    </Modal>
  );
}

export function ApprovedActionModal({ type, label, onRun }) {
  return (
    <Modal z={9996} narrow>
      <div className="text-center mb-5">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full mb-3" style={{ background: "var(--emerald-bg)", border: "2px solid var(--emerald)" }}>
          <ShieldCheck size={24} style={{ color: "var(--emerald)" }} aria-hidden />
        </div>
        <div className="label-tech" style={{ color: "var(--emerald)" }}>◈ CODE VALIDÉ</div>
        <h2 className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)" }}>ACTION AUTORISÉE</h2>
        <p className="font-body text-[13px] mt-2" style={{ color: "var(--text-secondary)" }}>Cliquez pour effectuer : <strong>{label}</strong></p>
      </div>
      <button onClick={onRun} className="btn-primary w-full">
        <span>◈ {type === "download" ? "TÉLÉCHARGER" : type === "print" ? "IMPRIMER" : "CONTINUER"}</span>
      </button>
    </Modal>
  );
}
