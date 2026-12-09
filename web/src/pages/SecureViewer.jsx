import { db } from '@/api/client';

import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { useParams } from "react-router-dom";
import {
  Shield, Lock, AlertTriangle, Eye, Loader2, KeyRound, Mail, Send, CheckCircle2, Maximize2, Minimize2,
  ZoomIn, ZoomOut, RotateCw, Download, Printer, Clock, Ban,
} from "lucide-react";
import { toast } from "sonner";
import { deviceFingerprint } from "@/components/viewer/device";
import { instantCover, setCoverRelease } from "@/components/viewer/shield";
import { useViewerProtections } from "@/components/viewer/useViewerProtections";
import RouteSlide from "@/components/revone/RouteSlide";
import { takeViewerInfo } from "@/lib/viewerPrefetch";
import { locateViewer } from "@/components/viewer/geo";
import { getPendingRequest, setPendingRequest, clearPendingRequest, storedConsent, consentKey } from "@/components/viewer/storage";
import TextViewer from "@/components/viewer/TextViewer";
import {
  Centered, FormCard, ToolBtn, ConsentCard, EntrySequence, RequestModal, AuthCodeModal, ApprovedActionModal,
} from "@/components/viewer/ViewerScreens";
import { tr } from "@/i18n";

// Visionneuses lourdes chargées seulement si le document en a besoin
const OfficeViewer = lazy(() => import("@/components/revone/OfficeViewer"));
const loadWatermark = () => import("@/lib/watermark");

const ACTION_LABELS = { download: tr("téléchargement"), print: "impression", screenshot: tr("capture d'écran") };

const GATE_ORDER = ["loading", "status", "consent", "email", "code", "request", "requested"];

const SESSION_END = {
  session_revoked: { title: tr("SESSION FERMÉE"), text: tr("Le propriétaire du document a fermé votre session de lecture.") },
  session_expired: { title: tr("SESSION EXPIRÉE"), text: tr("Votre session de lecture a expiré. Rechargez la page pour vous identifier à nouveau.") },
  session_network_mismatch: { title: tr("SESSION INTERROMPUE"), text: tr("Votre connexion réseau a changé. Pour votre sécurité, rechargez la page et identifiez-vous à nouveau.") },
  session_device_mismatch: { title: tr("SESSION INTERROMPUE"), text: tr("Cette session de lecture est liée à un autre navigateur.") },
};

export default function SecureViewer() {
  const { token } = useParams();
  const [stage, setStage] = useState("loading");
  const [link, setLink] = useState(null);
  const [trackedFile, setTrackedFile] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);
  const [consentVersion, setConsentVersion] = useState(null);
  const [email, setEmail] = useState("");
  const [readerFirstName, setReaderFirstName] = useState("");
  const [readerLastName, setReaderLastName] = useState("");
  const [code, setCode] = useState("");
  const [unlockError, setUnlockError] = useState(null);
  const gateRef = useRef("consent"); // écran à retrouver si l'ouverture échoue
  const [reqMsg, setReqMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [isFs, setIsFs] = useState(false);
  const shieldCountRef = useRef(0);
  const containerRef = useRef(null);

  // Fenêtres d'autorisation
  const [requestModal, setRequestModal] = useState(null); // { type, label }
  const [reqSent, setReqSent] = useState(false);
  const [reqBusy, setReqBusy] = useState(false);
  const [authCodeModal, setAuthCodeModal] = useState(null); // { type, label, isPending }
  const [authCodeInput, setAuthCodeInput] = useState("");
  const [authCodeError, setAuthCodeError] = useState("");
  const [authCodeBusy, setAuthCodeBusy] = useState(false);
  const [approvedAction, setApprovedAction] = useState(null);
  const executingActionRef = useRef(false);
  const [printUnlocked, setPrintUnlocked] = useState(false);
  const printUnlockedRef = useRef(false);
  useEffect(() => { printUnlockedRef.current = printUnlocked; }, [printUnlocked]);

  // Session de lecture : toujours lue dans une référence (elle est renouvelée pendant la lecture)
  const [viewerToken, setViewerToken] = useState(null);
  const viewerTokenRef = useRef(null);
  const refreshInRef = useRef(600);
  const geoRef = useRef(null);
  const geoValueRef = useRef(null);
  const shieldLockRef = useRef(false);
  const armedRef = useRef(false);

  // Localisation, UNIQUEMENT après consentement :
  // 1) position GPS du navigateur (si le lecteur l'a acceptée) puis ville par géocodage inverse ;
  // 2) à défaut, estimation par adresse IP (approximative : souvent la ville du fournisseur d'accès).
  function getGeoHint(gps = true) {
    if (!geoRef.current) geoRef.current = locateViewer(gps);
    geoRef.current.then((g) => { geoValueRef.current = g; });
    return geoRef.current;
  }

  // Position à joindre à une action : celle déjà obtenue, sinon on lui laisse quelques secondes pour arriver
  async function currentGeo() {
    if (geoValueRef.current) return geoValueRef.current;
    if (!geoRef.current) return {};
    return (await Promise.race([geoRef.current, new Promise((r) => setTimeout(r, 4000, null))])) || {};
  }

  const handleTerminal = useCallback((status, msg = null) => {
    const map = {
      not_found:     { icon: AlertTriangle, title: tr("LIEN INVALIDE"), text: tr("Ce lien n'existe pas ou a été supprimé.") },
      revoked:       { icon: Lock, title: tr("LIEN RÉVOQUÉ"), text: msg || tr("Ce lien a été révoqué par son propriétaire.") },
      expired:       { icon: Clock, title: tr("LIEN EXPIRÉ"), text: tr("La période de validité est dépassée.") },
      limit_reached: { icon: Lock, title: tr("LIMITE ATTEINTE"), text: tr("Nombre maximum de consultations atteint.") },
      refused:       { icon: Ban, title: tr("OUVERTURE ANNULÉE"), text: tr("Ce document ne peut pas être consulté sans journalisation. Vous pouvez fermer cette page.") },
    };
    setStatusMsg(map[status] || { icon: AlertTriangle, title: tr("ACTION IMPOSSIBLE"), text: msg || tr("Réessayez dans un instant.") });
    setStage("status");
  }, []);

  // Fin de session pendant la lecture (fermée par le propriétaire, expirée, lien révoqué)
  const endSession = useCallback((err) => {
    viewerTokenRef.current = null;
    instantCover(false, { force: true });
    const st = err?.data?.error?.status;
    if (st) return handleTerminal(st, err.message);
    const known = SESSION_END[err?.code];
    setStatusMsg({ icon: Lock, ...(known || SESSION_END.session_expired) });
    setStage("status");
  }, [handleTerminal]);

  useEffect(() => {
    const onEnded = (e) => {
      if (!viewerTokenRef.current) return;
      const d = e.detail || {};
      endSession({ code: d.code, message: d.message, data: { error: { status: d.status === 410 ? (d.code || "revoked") : undefined } } });
    };
    window.addEventListener("revone:viewer-session-ended", onEnded);
    return () => window.removeEventListener("revone:viewer-session-ended", onEnded);
  }, [endSession]);

  // Étape suivant le consentement : identité, code, ou ouverture directe
  async function proceedAfterConsent(info, consent) {
    getGeoHint(consent.gps !== false); // préparée pendant la saisie
    if (!info.requires_email && !info.requires_code) {
      try { await unlock(consent); } catch (err) { onUnlockError(err); }
    } else setStage(info.requires_email ? "email" : "code");
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const info = await takeViewerInfo(token);
        if (!alive) return;
        const cfg = info.config || {};
        setLink({ id: info.link_id, config: cfg, code_required: info.requires_code, requires_email: info.requires_email, info });
        setConsentVersion(info.consent_version);
        setTrackedFile({ id: info.link_id, file_url: null, file_type: info.file.file_type, display_name: info.file.display_name, original_name: info.file.original_name, steg_sequence: "" });
        const prior = storedConsent(info.link_id, info.consent_version);
        if (prior) await proceedAfterConsent(info, prior);
        else setStage("consent");
      } catch (err) {
        const st = err?.data?.error?.status;
        if (st) handleTerminal(st, err.message); else handleTerminal("error", err?.message);
      }
    })();
    return () => { alive = false; };
  }, [token]);

  function acceptConsent({ gps }) {
    const consent = { version: consentVersion, gps, at: new Date().toISOString() };
    try { sessionStorage.setItem(consentKey(link.id), JSON.stringify(consent)); } catch { /* stockage indisponible */ }
    proceedAfterConsent(link.info, consent);
  }

  // Déverrouillage côté serveur : consentement, e-mail et code vérifiés, consultation journalisée, session ouverte
  async function unlock(consentOverride) {
    gateRef.current = stage === "loading" || stage === "entering" ? "consent" : stage;
    setStage("entering");
    const consent = consentOverride || storedConsent(link?.id, consentVersion) || {};
    const version = consent.version || consentVersion;
    // La localisation ne bloque jamais l'ouverture : on lui laisse le temps de l'écran d'entrée (sauf verrouillage géographique,
    // qui en a besoin pour décider). Une position qui arrive après est ajoutée au journal juste après.
    const geoPromise = getGeoHint(consent.gps !== false);
    const needsGeo = !!link?.config?.geo_lock;
    const early = await Promise.race([geoPromise, new Promise((r) => setTimeout(r, needsGeo ? 6000 : consent.gps === false ? 900 : 2200, null))]);
    const geo = early || {};
    const res = await db.viewer.unlock(token, {
      email: email.trim().toLowerCase(), first_name: readerFirstName, last_name: readerLastName, code: code.trim(), geo,
      device_fp: deviceFingerprint(), consent_version: version,
    });
    viewerTokenRef.current = res.viewer_token;
    refreshInRef.current = res.refresh_in || 600;
    setViewerToken(res.viewer_token);
    setUnlockError(null);
    setTrackedFile((f) => ({ ...(f || {}), file_url: res.file_url, steg_sequence: res.steg_sequence || "" }));
    setStage("entering");
    if (!early) geoPromise.then((g) => { if (g && Object.keys(g).length) db.viewer.event(token, { viewer_token: res.viewer_token, event_type: "location_update", geo: g }).catch(() => {}); });
    return res;
  }

  function onUnlockError(err) {
    const st = err?.data?.error?.status;
    if (st) return handleTerminal(st, err.message);
    if (err?.code === "consent_required") { try { sessionStorage.removeItem(consentKey(link?.id)); } catch { /* idem */ } setStage("consent"); return; }
    if (err?.code === "geo_locked") { setStatusMsg({ icon: Lock, title: tr("ACCÈS REFUSÉ"), text: err.message }); setStage("status"); return; }
    if (err?.code === "access_denied") {
      setUnlockError(err.message);
      setStage(link?.code_required ? gateRef.current : "request"); // sans code, seule l'adresse e-mail pouvait être en cause
      return;
    }
    setStage(gateRef.current);
    toast.error(err?.message || tr("Vérification impossible."));
  }

  // Renouvellement de la session tant que la page est ouverte
  const sessionActive = !!viewerToken && (stage === "view" || stage === "entering");
  useEffect(() => {
    if (!sessionActive) return undefined;
    let timer;
    let stopped = false;
    const schedule = () => {
      timer = setTimeout(async () => {
        try {
          const r = await db.viewer.refresh(token, { viewer_token: viewerTokenRef.current });
          if (stopped) return;
          viewerTokenRef.current = r.viewer_token;
          refreshInRef.current = r.refresh_in || refreshInRef.current;
          schedule();
        } catch (err) {
          if (stopped) return;
          if (err?.status === 0) { refreshInRef.current = 30; schedule(); } // réseau momentanément indisponible : nouvel essai
          else endSession(err);
        }
      }, refreshInRef.current * 1000);
    };
    schedule();
    return () => { stopped = true; clearTimeout(timer); };
  }, [sessionActive, token, endSession]);

  // Événement de traçabilité (horodaté et chaîné par le serveur)
  function logEvent(event_type) {
    const viewer_token = viewerTokenRef.current;
    if (!viewer_token) return;
    const send = (geo) => db.viewer.event(token, { viewer_token, event_type, geo });
    if (geoValueRef.current) send(geoValueRef.current); else currentGeo().then(send);
  }

  // Demande d'autorisation (la copie ne fait pas l'objet de demande)
  function triggerActionBlocked(type) {
    const cfg = link?.config || {};
    if (type === "copy") {
      logEvent("copy_attempt");
      toast.error(tr("Copie du contenu restreinte par le propriétaire"));
      return;
    }
    logEvent(`${type}_attempt`); // chaque tentative est signalée, même avec une demande en attente
    if (getPendingRequest(link.id, type) === "pending") { executeWithCode(type, true); return; }
    if (cfg.allow_request !== false) {
      setReqSent(false); setReqMsg("");
      setRequestModal({ type, label: ACTION_LABELS[type] ?? type });
    } else {
      const label = ACTION_LABELS[type] ?? type;
      toast.error(tr("{p0}{p1} interdit par le propriétaire", { p0: label.charAt(0).toUpperCase(), p1: label.slice(1) }));
    }
  }

  async function submitAccessRequest(e) {
    e.preventDefault();
    setReqBusy(true);
    try {
      await db.viewer.request(token, { viewer_token: viewerTokenRef.current, type: requestModal.type, message: reqMsg, email, first_name: readerFirstName, last_name: readerLastName, geo: await currentGeo() });
      setPendingRequest(link.id, requestModal.type, "pending");
      setReqSent(true);
    } catch (err) {
      if (String(err?.code || "").startsWith("session_")) { endSession(err); return; }
      toast.error(err?.message || tr("Impossible d'envoyer la demande."));
    }
    setReqBusy(false);
  }

  async function verifyAuthCode(e) {
    e.preventDefault();
    setAuthCodeError("");
    const inputCode = authCodeInput.trim().toUpperCase();
    if (!inputCode) { setAuthCodeError(tr("Veuillez saisir le code reçu.")); return; }
    setAuthCodeBusy(true);
    try {
      const { type, label } = authCodeModal;
      await db.viewer.authorize(token, { viewer_token: viewerTokenRef.current, action: type, code: inputCode, geo: await currentGeo() });
      clearPendingRequest(link.id, type);
      setAuthCodeModal(null); setAuthCodeInput("");
      if (type === "print") setPrintUnlocked(true);
      setApprovedAction({ type, label }); // le navigateur exige un geste explicite pour télécharger
    } catch (err) {
      if (String(err?.code || "").startsWith("session_")) { setAuthCodeBusy(false); endSession(err); return; }
      setAuthCodeError(err?.status === 429 ? err.message : tr("Code invalide, expiré ou déjà utilisé pour cette action. Vérifiez auprès du propriétaire."));
    }
    setAuthCodeBusy(false);
  }

  function executeWithCode(type, isPending = false) {
    setAuthCodeModal({ type, label: ACTION_LABELS[type] ?? type, isPending });
    setAuthCodeInput(""); setAuthCodeError("");
  }

  // Téléchargement ou impression (avec filigrane si le propriétaire l'a demandé)
  async function runFileAction(actionType) {
    const cfg = link.config || {};
    const fileUrl = trackedFile.file_url || "";
    const name = trackedFile.original_name || trackedFile.display_name || "";
    const type = (trackedFile.file_type || "").toLowerCase();
    const ext = (name.split(".").pop() || "").toLowerCase();
    const wmText = (cfg.watermark_text && String(cfg.watermark_text).trim()) || email || "CONFIDENTIEL REVONE";
    const stegSeq = trackedFile.steg_sequence || "";
    const wm = await loadWatermark();
    if (actionType === "download") {
      logEvent("download");
      if (cfg.watermark) await wm.downloadWithWatermark(fileUrl, name, type, ext, wmText, cfg.wm_config, stegSeq);
      else await wm.downloadFile(fileUrl, name);
    } else if (actionType === "print") {
      logEvent("print");
      setPrintUnlocked(true);
      if (cfg.watermark) await wm.printWithWatermark(fileUrl, name, type, ext, wmText, cfg.wm_config, stegSeq);
      else window.print();
    }
  }

  async function executeApprovedAction(actionType) {
    if (!link || !trackedFile) return;
    executingActionRef.current = true; // le bouclier n'intervient pas pendant l'action autorisée
    try {
      if (actionType === "screenshot") toast.success(tr("Capture autorisée : le bouclier est temporairement désactivé."));
      else await runFileAction(actionType);
    } catch (err) {
      console.error(tr("Action autorisée :"), err);
      toast.error(tr("L'action n'a pas abouti. Réessayez."));
    } finally {
      setTimeout(() => { executingActionRef.current = false; }, 2000);
    }
  }

  async function submitEmail(e) {
    e.preventDefault(); setBusy(true); setUnlockError(null);
    try {
      const { next } = await db.viewer.identify(token, { email, first_name: readerFirstName, last_name: readerLastName, geo: await currentGeo() });
      if (next === "code") setStage("code");
      else await unlock();
    } catch (err) {
      onUnlockError(err);
    }
    setBusy(false);
  }

  async function submitCode(e) {
    e.preventDefault(); setBusy(true);
    try { await unlock(); } catch (err) { onUnlockError(err); }
    setBusy(false);
  }

  async function submitRequest(e) {
    e.preventDefault(); setBusy(true);
    try {
      await db.viewer.request(token, { type: "access", email, first_name: readerFirstName, last_name: readerLastName, message: reqMsg, geo: await currentGeo() });
      setStage("requested");
    } catch (err) {
      toast.error(err?.message || tr("Impossible d'envoyer la demande."));
    }
    setBusy(false);
  }

  // ANTI-CAPTURE : uniquement sur tentative active
  const activateShield = useCallback((reason) => {
    shieldLockRef.current = true;
    armedRef.current = false;
    shieldCountRef.current += 1;
    instantCover(true, { reason, count: shieldCountRef.current });
  }, []);

  useEffect(() => {
    setCoverRelease(() => { shieldLockRef.current = false; armedRef.current = false; });
    return () => setCoverRelease(null);
  }, []);

  useEffect(() => () => instantCover(false, { force: true }), []);

  useViewerProtections({ stage, link, activateShield, logEvent, triggerActionBlocked, printUnlockedRef, shieldLockRef, armedRef });

  function toggleFullscreen() {
    if (!document.fullscreenElement) { containerRef.current?.requestFullscreen?.(); setIsFs(true); }
    else { document.exitFullscreen?.(); setIsFs(false); }
  }

  // Étapes d'authentification : chaque écran glisse avec la transition des onglets, sans à-coup
  const gate = (() => {
    if (stage === "loading") return (
      <Centered>
        <div className="rv-loader" aria-hidden><span /><span /><span /></div>
        <div className="mt-5 font-display text-[12px] uppercase tracking-[0.2em]" style={{ color: "var(--text-muted)" }} role="status">{tr("AUTHENTIFICATION DU LIEN")}</div>
      </Centered>
    );

    if (stage === "status" && statusMsg) {
      const Icon = statusMsg.icon || AlertTriangle;
      return (
        <Centered>
          <div className="rv-card p-8 max-w-md text-center" role="alert">
            <Icon size={28} style={{ color: "var(--crimson)", margin: "0 auto" }} aria-hidden />
            <h1 className="mt-3 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{statusMsg.title}</h1>
            <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{statusMsg.text}</p>
          </div>
        </Centered>
      );
    }

    if (stage === "consent") return (
      <Centered>
        <ConsentCard fileName={trackedFile?.display_name || "Document"} owner={!!link?.info?.owner_access} onAccept={acceptConsent} onRefuse={() => handleTerminal("refused")} />
      </Centered>
    );

    if (stage === "email") return (
      <Centered>
        <FormCard icon={<Mail size={28} style={{ color: "var(--gold)" }} aria-hidden />} label={tr("VÉRIFICATION D'IDENTITÉ")} title={link?.code_required ? tr("ÉTAPE 1 / 2 : VOTRE IDENTITÉ") : tr("VOTRE IDENTITÉ")} subtitle={tr("Saisissez vos informations pour accéder au document.")}>
          {unlockError && <div role="alert" className="mb-3 rv-callout rv-callout--crimson font-body text-[13px]">{unlockError}</div>}
          <form onSubmit={submitEmail} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label htmlFor="v-first" className="label-tech block mb-1">{tr("PRÉNOM *")}</label><input id="v-first" required value={readerFirstName} onChange={(e) => setReaderFirstName(e.target.value)} className="rv-input" autoComplete="given-name" maxLength={80} /></div>
              <div><label htmlFor="v-last" className="label-tech block mb-1">{tr("NOM *")}</label><input id="v-last" required value={readerLastName} onChange={(e) => setReaderLastName(e.target.value)} className="rv-input" autoComplete="family-name" maxLength={80} /></div>
            </div>
            <label htmlFor="v-email" className="label-tech block">{tr("E-MAIL *")}</label>
            <input id="v-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" placeholder={tr("vous@exemple.com")} autoComplete="email" maxLength={200} />
            <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? tr("VÉRIFICATION EN COURS") : tr("CONTINUER")}</span></button>
          </form>
        </FormCard>
      </Centered>
    );

    if (stage === "code") return (
      <Centered>
        <FormCard icon={<KeyRound size={28} style={{ color: "var(--gold)" }} aria-hidden />} label={tr("DOUBLE AUTHENTIFICATION")} title={link?.requires_email ? tr("ÉTAPE 2 / 2 : CODE D'ACCÈS") : tr("CODE D'ACCÈS")} subtitle={tr("Saisissez le code à usage unique communiqué par l'expéditeur.")}>
          {unlockError && (
            <div role="alert" className="mb-3 rv-callout rv-callout--crimson font-body text-[13px]">
              {unlockError}
              <button type="button" className="block mt-2 underline font-display text-[11px] uppercase tracking-[0.1em]" onClick={() => { setReqMsg(""); setStage("request"); }}>{tr("Demander l'accès au propriétaire")}</button>
            </div>
          )}
          <form onSubmit={submitCode} className="space-y-3">
            <label htmlFor="v-code" className="label-tech block">{tr("CODE D'ACCÈS")}</label>
            <input id="v-code" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="rv-input text-center" style={{ letterSpacing: "0.4em", fontSize: 18, fontWeight: 600, userSelect: "text", WebkitUserSelect: "text" }} placeholder={tr("XXXXXXXX")} maxLength={12} autoComplete="one-time-code" autoFocus />
            <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? tr("VÉRIFICATION EN COURS") : tr("ACCÉDER AU DOCUMENT")}</span></button>
            {link?.requires_email && <button type="button" className="btn-secondary w-full" onClick={() => { setUnlockError(null); setStage("email"); }}>{tr("MODIFIER MON IDENTITÉ")}</button>}
          </form>
        </FormCard>
      </Centered>
    );

    if (stage === "request") return (
      <Centered>
        <FormCard icon={<Send size={28} style={{ color: "var(--gold)" }} aria-hidden />} label={tr("ACCÈS NON AUTORISÉ")} title={tr("DEMANDER L'ACCÈS")} subtitle={tr("Votre demande est transmise au propriétaire du document, qui décidera de vous accorder un code personnel.")}>
          <form onSubmit={submitRequest} className="space-y-3">
            <div><label htmlFor="r-email" className="label-tech block mb-2">{tr("E-MAIL")}</label><input id="r-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" autoComplete="email" maxLength={200} /></div>
            <div><label htmlFor="r-motif" className="label-tech block mb-2">{tr("MOTIF")}</label><textarea id="r-motif" value={reqMsg} onChange={(e) => setReqMsg(e.target.value)} rows={3} className="rv-input" maxLength={1000} /></div>
            <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? tr("ENVOI EN COURS") : tr("ENVOYER LA DEMANDE")}</span></button>
            <button type="button" className="btn-secondary w-full" onClick={() => setStage(link?.code_required ? "code" : "email")}>{tr("RETOUR")}</button>
          </form>
        </FormCard>
      </Centered>
    );

    if (stage === "requested") return (
      <Centered>
        <FormCard icon={<CheckCircle2 size={28} style={{ color: "var(--emerald)" }} aria-hidden />} label={tr("DEMANDE TRANSMISE")} title={tr("EN ATTENTE D'APPROBATION")} subtitle={tr("Le propriétaire a été notifié. Vous recevrez un code d'accès personnel par e-mail.")}>
          <div />
        </FormCard>
      </Centered>
    );
    return null;
  })();
  if (gate) return <RouteSlide routeKey={stage} order={GATE_ORDER} content={gate} />;

  // Vue document sécurisée
  if ((stage !== "view" && stage !== "entering") || !trackedFile) return null;
  const entering = stage === "entering";
  if (entering && !trackedFile.file_url) return <EntrySequence key="entry" fileName={trackedFile.display_name} ready={false} onDone={() => setStage("view")} />;
  const cfg = link?.config || {};
  const fileUrl = trackedFile.file_url || "";
  const name = trackedFile.original_name || trackedFile.display_name || "";
  const type = (trackedFile.file_type || "").toLowerCase();
  const ext = (name.split(".").pop() || "").toLowerCase();

  const isImage = type.startsWith("image/") || ["png","jpg","jpeg","gif","webp","svg","bmp"].includes(ext);
  const isPdf   = type.includes("pdf") || ext === "pdf";
  const isVideo = type.startsWith("video/") || ["mp4","webm","ogg","mov"].includes(ext);
  const isAudio = type.startsWith("audio/") || ["mp3","wav","m4a","flac"].includes(ext);
  const isText  = type === "text/plain" || type.startsWith("text/") || ["txt","md","log","csv","json","xml","html","css","js","ts","py","java","c","cpp","sh"].includes(ext);
  const isDocx  = ["docx","doc"].includes(ext);
  const isSpreadsheet = ["xls","xlsx","ods"].includes(ext);
  const isPresentation = ["ppt","pptx","odp"].includes(ext);
  const isOffice = isDocx || isSpreadsheet || isPresentation;

  const wmText = (cfg.watermark_text && String(cfg.watermark_text).trim()) || email || "CONFIDENTIEL REVONE";
  const watermarkBg = cfg.watermark ? (() => {
    const safe = wmText.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='560' height='320'><g transform='rotate(-26 280 160)'><text x='50%' y='50%' fill='rgba(120,75,0,0.25)' font-family='ui-sans-serif,system-ui,sans-serif' font-size='22' font-weight='700' text-anchor='middle' letter-spacing='4'>${safe}</text></g></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  })() : undefined;

  const securePdfUrl = isPdf ? `${fileUrl}#toolbar=0&navpanes=0&scrollbar=1` : null;
  const restrictions = [cfg.block_download && tr("TÉLÉCHARGEMENT RESTREINT"), cfg.block_copy && "COPIE RESTREINTE", cfg.block_print && "IMPRESSION RESTREINTE", cfg.block_screenshot && tr("CAPTURE JOURNALISÉE"), cfg.watermark && "FILIGRANE"].filter(Boolean);

  const onDownload = async () => {
    if (cfg.block_download) return triggerActionBlocked("download");
    try { await runFileAction("download"); } catch { toast.error(tr("Le téléchargement n'a pas abouti. Réessayez.")); }
  };
  const onPrint = async () => {
    if (cfg.block_print) return triggerActionBlocked("print");
    try { await runFileAction("print"); } catch { toast.error(tr("L'impression n'a pas abouti. Réessayez.")); }
  };

  return (
    <>
    {entering && <EntrySequence key="entry" fileName={trackedFile.display_name} ready onDone={() => setStage("view")} />}
    <div ref={containerRef} className="h-screen flex flex-col"
      style={{ background: "var(--bg-base)", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
      <style>{`
        ${cfg.block_print && !printUnlocked ? `@media print { html,body,* { display:none!important; visibility:hidden!important; } body::after { content:${JSON.stringify(tr("IMPRESSION INTERDITE, PROTÉGÉ PAR REVONE"))}; display:block!important; visibility:visible!important; font-size:24px; text-align:center; padding:100px; } }` : ''}
        *{-webkit-touch-callout:none!important;}
        img,video,canvas{-webkit-user-drag:none!important;user-drag:none!important;pointer-events:none!important;}
        ::selection{background:transparent!important;}
        ::-moz-selection{background:transparent!important;}
        .no-select{user-select:none!important;-webkit-user-select:none!important;pointer-events:none!important;}
        ${cfg.block_copy ? `*:not(input):not(textarea){user-select:none!important;-webkit-user-select:none!important;-moz-user-select:none!important;-ms-user-select:none!important;}input,textarea{user-select:text!important;-webkit-user-select:text!important;-moz-user-select:text!important;}` : ''}
      `}</style>


      <header className="px-4 md:px-6 py-3 flex items-center justify-between gap-4 flex-wrap flex-shrink-0"
        style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--separator)" }}>
        <div className="flex items-center gap-3 min-w-0">
          <Shield size={16} style={{ color: "var(--gold)" }} aria-hidden />
          <div className="min-w-0">
            <div className="label-tech">{tr("LECTURE SÉCURISÉE")}</div>
            <h1 className="font-display text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{trackedFile.display_name}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2" role="toolbar" aria-label={tr("Outils de lecture")}>
          {(isImage || isPdf) && (
            <>
              <ToolBtn onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))} title={tr("Zoom arrière")}><ZoomOut size={14} /></ToolBtn>
              <span className="font-display text-[11px] tabular-nums" style={{ color: "var(--text-muted)", minWidth: 42, textAlign: "center" }} aria-live="polite">{Math.round(zoom * 100)} %</span>
              <ToolBtn onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))} title={tr("Zoom avant")}><ZoomIn size={14} /></ToolBtn>
              {isImage && <ToolBtn onClick={() => setRot((r) => (r + 90) % 360)} title={tr("Rotation")}><RotateCw size={14} /></ToolBtn>}
            </>
          )}
          <ToolBtn onClick={toggleFullscreen} title={isFs ? tr("Quitter le plein écran") : tr("Plein écran")}>{isFs ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</ToolBtn>
          <ToolBtn onClick={onDownload} title={cfg.block_download ? tr("Téléchargement protégé : demander l'autorisation") : tr("Télécharger")} isBlocked={cfg.block_download}><Download size={14} /></ToolBtn>
          <ToolBtn onClick={onPrint} title={cfg.block_print ? tr("Impression protégée : demander l'autorisation") : tr("Imprimer")} isBlocked={cfg.block_print}><Printer size={14} /></ToolBtn>
          <div className="hidden sm:flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.15em] ms-2 max-w-[220px] truncate" style={{ color: "var(--text-muted)" }}>
            <Eye size={12} aria-hidden /> {link?.info?.owner_access ? tr("VOTRE DOCUMENT") : wmText}
          </div>
        </div>
      </header>

      <div className="flex-1 relative" style={{ minHeight: 0, overflow: "hidden" }} onContextMenu={(e) => e.preventDefault()}>
        <div className="w-full h-full overflow-auto" style={{ background: "#f6f7f9", overscrollBehavior: "contain" }} onContextMenu={(e) => e.preventDefault()}>
          {isImage ? (
            <div className="w-full min-h-full flex items-center justify-center p-6" style={{ background: "#fff" }}>
              <img src={fileUrl} alt={trackedFile.display_name} draggable={false} className="no-select"
                onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
                style={{ maxWidth: zoom <= 1 ? "100%" : "none", maxHeight: zoom <= 1 ? "calc(100vh / var(--rv-zoom, 1) - 112px)" : "none", transform: `scale(${zoom}) rotate(${rot}deg)`, transformOrigin: "center", transition: "transform 0.2s ease" }} />
            </div>
          ) : isPdf ? (
            <div className="relative w-full" style={{ height: "calc(100vh / var(--rv-zoom, 1) - 112px)" }}>
              <iframe src={securePdfUrl} title={trackedFile.display_name} className="w-full" style={{ height: "100%", border: 0, display: "block" }} />
            </div>
          ) : isText ? (
            <TextViewer fileUrl={fileUrl} ext={ext} />
          ) : isOffice ? (
            <Suspense fallback={<div className="flex items-center justify-center" style={{ height: "calc(100vh / var(--rv-zoom, 1) - 112px)", background: "#fff" }}><Loader2 size={24} className="animate-spin" style={{ color: "var(--gold)" }} aria-label={tr("Chargement")} /></div>}>
              <OfficeViewer fileUrl={fileUrl} ext={ext} />
            </Suspense>
          ) : isVideo ? (
            <div className="w-full h-full flex items-center justify-center p-4" style={{ background: "#fff" }}>
              <video src={fileUrl} controls controlsList="nodownload noplaybackrate" disablePictureInPicture onContextMenu={(e) => e.preventDefault()}
                style={{ maxWidth: "100%", maxHeight: "calc(100vh / var(--rv-zoom, 1) - 140px)", pointerEvents: "auto" }} />
            </div>
          ) : isAudio ? (
            <div className="w-full h-full flex items-center justify-center p-8" style={{ background: "#fff" }}>
              <audio src={fileUrl} controls controlsList="nodownload" className="w-full max-w-2xl" />
            </div>
          ) : (
            <div className="w-full p-6 flex items-center justify-center" style={{ background: "#fff", minHeight: "calc(100vh / var(--rv-zoom, 1) - 150px)" }}>
              <div className="p-8 max-w-md text-center" style={{ background: "#F7F3EA", borderRadius: "var(--r-lg)" }}>
                <Shield size={32} style={{ color: "#C9A84C", margin: "0 auto 16px" }} aria-hidden />
                <div className="font-display text-[16px] mb-2" style={{ color: "#1A1A1A" }}>{tr("DOCUMENT SÉCURISÉ")}</div>
                <p className="font-body text-[13px]" style={{ color: "#5A5650" }}>{tr("Ce fichier (")}{ext.toUpperCase() || tr("format inconnu")}{tr(") ne peut pas être affiché dans le navigateur.")}{cfg.block_download ? tr(" Demandez l'autorisation de le télécharger.") : tr(" Utilisez le bouton de téléchargement.")}</p>
              </div>
            </div>
          )}
        </div>

        {cfg.watermark && watermarkBg && (
          <div className="pointer-events-none absolute inset-0 z-10" aria-hidden
            style={{ backgroundImage: watermarkBg, backgroundRepeat: "repeat", backgroundSize: "560px 320px", mixBlendMode: "multiply" }} />
        )}
        <div className="absolute inset-0 z-20" style={{ background: "transparent", pointerEvents: "none" }} aria-hidden />
      </div>

      {requestModal && (
        <RequestModal label={requestModal.label} sent={reqSent} busy={reqBusy} message={reqMsg} onMessage={setReqMsg} onSubmit={submitAccessRequest}
          onClose={() => setRequestModal(null)} onEnterCode={() => { const t = requestModal.type; setRequestModal(null); executeWithCode(t); }} />
      )}
      {authCodeModal && (
        <AuthCodeModal label={authCodeModal.label} pending={authCodeModal.isPending} value={authCodeInput} onChange={(v) => { setAuthCodeInput(v); setAuthCodeError(""); }}
          error={authCodeError} busy={authCodeBusy} onSubmit={verifyAuthCode} onClose={() => setAuthCodeModal(null)} />
      )}
      {approvedAction && (
        <ApprovedActionModal type={approvedAction.type} label={approvedAction.label} onRun={async () => { const t = approvedAction.type; setApprovedAction(null); await executeApprovedAction(t); }} />
      )}

      <footer className="px-4 md:px-6 py-2 flex items-center justify-between gap-3 font-display text-[10px] uppercase tracking-[0.15em] flex-shrink-0"
        style={{ background: "var(--bg-elevated)", borderTop: "1px solid var(--separator)", color: "var(--text-muted)" }}>
        <span className="flex items-center gap-2"><span className="animate-dot-pulse inline-block w-1.5 h-1.5 rounded-full" style={{ background: "var(--emerald)" }} aria-hidden />{tr("REVONE : PROTECTION ACTIVE")}</span>
        <span className="hidden sm:block truncate">{restrictions.join(", ")}</span>
      </footer>
    </div>
    </>
  );
}
