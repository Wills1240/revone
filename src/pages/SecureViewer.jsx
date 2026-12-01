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
import TextViewer from "@/components/viewer/TextViewer";
import {
  Centered, FormCard, ToolBtn, ConsentCard, EntrySequence, RequestModal, AuthCodeModal, ApprovedActionModal,
} from "@/components/viewer/ViewerScreens";

// Visionneuses lourdes chargées seulement si le document en a besoin
const OfficeViewer = lazy(() => import("@/components/revone/OfficeViewer"));
const loadWatermark = () => import("@/lib/watermark");

const ACTION_LABELS = { download: "téléchargement", print: "impression", screenshot: "capture d'écran" };

// ─── Demandes en attente (conservées après fermeture de la page) ─────────────
const pendingKey = (linkId, type) => `rv_req_${linkId}_${type}`;
function getPendingRequest(linkId, type) { try { return localStorage.getItem(pendingKey(linkId, type)); } catch { return null; } }
function setPendingRequest(linkId, type, status) { try { localStorage.setItem(pendingKey(linkId, type), status); } catch { /* stockage indisponible */ } }
function clearPendingRequest(linkId, type) { try { localStorage.removeItem(pendingKey(linkId, type)); } catch { /* idem */ } }

// Consentement donné dans cet onglet (jamais au-delà de la session du navigateur)
const consentKey = (linkId) => `rv_consent_${linkId}`;
function storedConsent(linkId, version) {
  try { const c = JSON.parse(sessionStorage.getItem(consentKey(linkId)) || "null"); return c && c.version === version ? c : null; } catch { return null; }
}

const SESSION_END = {
  session_revoked: { title: "SESSION FERMÉE", text: "Le propriétaire du document a fermé votre session de lecture." },
  session_expired: { title: "SESSION EXPIRÉE", text: "Votre session de lecture a expiré. Rechargez la page pour vous identifier à nouveau." },
  session_network_mismatch: { title: "SESSION INTERROMPUE", text: "Votre connexion réseau a changé. Pour votre sécurité, rechargez la page et identifiez-vous à nouveau." },
  session_device_mismatch: { title: "SESSION INTERROMPUE", text: "Cette session de lecture est liée à un autre navigateur." },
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
    if (!geoRef.current) geoRef.current = (async () => {
      const fromIp = async () => {
        try {
          const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 3500);
          const g = await (await fetch("https://ipapi.co/json/", { signal: ctrl.signal })).json(); clearTimeout(t);
          return { source: "ip", ip_address: g.ip, country: g.country_name, country_code: g.country_code, city: g.city, region: g.region };
        } catch { return {}; }
      };
      if (!gps || !("geolocation" in navigator)) return fromIp();
      try {
        const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }));
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        const base = { source: "gps", lat, lng, accuracy };
        try {
          const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
          const r = await (await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=fr`, { signal: ctrl.signal })).json(); clearTimeout(t);
          const ip = await fromIp();
          return { ...base, ip_address: ip.ip_address, city: r.city || r.locality || r.principalSubdivision || "", region: r.principalSubdivision || "", country: r.countryName || ip.country, country_code: r.countryCode || ip.country_code };
        } catch {
          const ip = await fromIp();
          return { ...base, ip_address: ip.ip_address, country: ip.country, country_code: ip.country_code, city: "" };
        }
      } catch { return fromIp(); } // refus du lecteur ou position indisponible
    })();
    geoRef.current.then((g) => { geoValueRef.current = g; });
    return geoRef.current;
  }

  const handleTerminal = useCallback((status, msg = null) => {
    const map = {
      not_found:     { icon: AlertTriangle, title: "LIEN INVALIDE", text: "Ce lien n'existe pas ou a été supprimé." },
      revoked:       { icon: Lock, title: "LIEN RÉVOQUÉ", text: msg || "Ce lien a été révoqué par son propriétaire." },
      expired:       { icon: Clock, title: "LIEN EXPIRÉ", text: "La période de validité est dépassée." },
      limit_reached: { icon: Lock, title: "LIMITE ATTEINTE", text: "Nombre maximum de consultations atteint." },
      refused:       { icon: Ban, title: "OUVERTURE ANNULÉE", text: "Ce document ne peut pas être consulté sans journalisation. Vous pouvez fermer cette page." },
    };
    setStatusMsg(map[status] || { icon: AlertTriangle, title: "ACTION IMPOSSIBLE", text: msg || "Réessayez dans un instant." });
    setStage("status");
  }, []);

  // Fin de session pendant la lecture (fermée par le propriétaire, expirée, lien révoqué…)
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
        const info = await db.viewer.info(token);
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
    const consent = consentOverride || storedConsent(link?.id, consentVersion) || {};
    const version = consent.version || consentVersion;
    const geo = await getGeoHint(consent.gps !== false);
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
    return res;
  }

  function onUnlockError(err) {
    const st = err?.data?.error?.status;
    if (st) return handleTerminal(st, err.message);
    if (err?.code === "consent_required") { try { sessionStorage.removeItem(consentKey(link?.id)); } catch { /* idem */ } setStage("consent"); return; }
    if (err?.code === "geo_locked") { setStatusMsg({ icon: Lock, title: "ACCÈS REFUSÉ", text: err.message }); setStage("status"); return; }
    if (err?.code === "access_denied") {
      setUnlockError(err.message);
      if (!link?.code_required) setStage("request"); // sans code, seule l'adresse e-mail pouvait être en cause
      return;
    }
    toast.error(err?.message || "Vérification impossible.");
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
    if (!viewerTokenRef.current) return;
    db.viewer.event(token, { viewer_token: viewerTokenRef.current, event_type, geo: geoValueRef.current || {} });
  }

  // ─── Demande d'autorisation (la copie ne fait pas l'objet de demande) ─────────
  function triggerActionBlocked(type) {
    const cfg = link?.config || {};
    if (type === "copy") {
      logEvent("copy_attempt");
      toast.error("◈ Copie du contenu restreinte par le propriétaire");
      return;
    }
    if (getPendingRequest(link.id, type) === "pending") { executeWithCode(type, true); return; }
    logEvent(`${type}_attempt`);
    if (cfg.allow_request !== false) {
      setReqSent(false); setReqMsg("");
      setRequestModal({ type, label: ACTION_LABELS[type] ?? type });
    } else {
      const label = ACTION_LABELS[type] ?? type;
      toast.error(`◈ ${label.charAt(0).toUpperCase()}${label.slice(1)} interdit par le propriétaire`);
    }
  }

  async function submitAccessRequest(e) {
    e.preventDefault();
    setReqBusy(true);
    try {
      await db.viewer.request(token, { viewer_token: viewerTokenRef.current, type: requestModal.type, message: reqMsg, email, first_name: readerFirstName, last_name: readerLastName });
      setPendingRequest(link.id, requestModal.type, "pending");
      setReqSent(true);
    } catch (err) {
      if (String(err?.code || "").startsWith("session_")) { endSession(err); return; }
      toast.error(err?.message || "Impossible d'envoyer la demande.");
    }
    setReqBusy(false);
  }

  async function verifyAuthCode(e) {
    e.preventDefault();
    setAuthCodeError("");
    const inputCode = authCodeInput.trim().toUpperCase();
    if (!inputCode) { setAuthCodeError("Veuillez saisir le code reçu."); return; }
    setAuthCodeBusy(true);
    try {
      const { type, label } = authCodeModal;
      await db.viewer.authorize(token, { viewer_token: viewerTokenRef.current, action: type, code: inputCode, geo: geoValueRef.current || {} });
      clearPendingRequest(link.id, type);
      setAuthCodeModal(null); setAuthCodeInput("");
      if (type === "print") setPrintUnlocked(true);
      setApprovedAction({ type, label }); // le navigateur exige un geste explicite pour télécharger
    } catch (err) {
      if (String(err?.code || "").startsWith("session_")) { setAuthCodeBusy(false); endSession(err); return; }
      setAuthCodeError(err?.status === 429 ? err.message : "Code invalide, expiré ou déjà utilisé pour cette action. Vérifiez auprès du propriétaire.");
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
    const wmText = (cfg.watermark_text && String(cfg.watermark_text).trim()) || email || "CONFIDENTIEL · REVONE";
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
      if (actionType === "screenshot") toast.success("◈ Capture autorisée : le bouclier est temporairement désactivé.");
      else await runFileAction(actionType);
    } catch (err) {
      console.error("Action autorisée :", err);
      toast.error("◈ L'action n'a pas abouti. Réessayez.");
    } finally {
      setTimeout(() => { executingActionRef.current = false; }, 2000);
    }
  }

  async function submitEmail(e) {
    e.preventDefault(); setBusy(true); setUnlockError(null);
    try {
      const { next } = await db.viewer.identify(token, { email, first_name: readerFirstName, last_name: readerLastName, geo: geoValueRef.current || {} });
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
      await db.viewer.request(token, { type: "access", email, first_name: readerFirstName, last_name: readerLastName, message: reqMsg });
      setStage("requested");
    } catch (err) {
      toast.error(err?.message || "Impossible d'envoyer la demande.");
    }
    setBusy(false);
  }

  // ─── ANTI-CAPTURE : uniquement sur tentative active ────────────────────────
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

  useEffect(() => {
    if (stage !== "view" || !link?.config) return;
    const cfg = link.config;
    const wipeClipboard = () => { try { navigator.clipboard?.writeText("").catch(() => {}); } catch {} };
    let comboArmedAt = 0;
    let lastShot = 0;
    let armTimer = null;
    // Masquage immédiat + signalement immédiat. Seul le doublon d'un MÊME geste (touche enfoncée puis relâchée,
    // ~0,8 s) est ignoré ; deux captures distinctes sont toujours signalées toutes les deux.
    const flagScreenshot = () => {
      wipeClipboard();
      activateShield("screenshot");
      const now = Date.now();
      if (now - lastShot < 800) return;
      lastShot = now;
      logEvent("screenshot_attempt");
    };
    // Précaution (sans signalement) : Win/Cmd + Maj/Alt enfoncés → le document est masqué tout de suite, avant la 3ᵉ touche.
    // Relâché automatiquement si aucune capture ne suit.
    const armPreventive = (suspect = true) => {
      if (suspect) comboArmedAt = Date.now();
      armedRef.current = true;
      instantCover(true, { reason: "armed" });
      clearTimeout(armTimer);
      armTimer = setTimeout(() => {
        comboArmedAt = 0;
        if (armedRef.current && !shieldLockRef.current) { armedRef.current = false; if (document.hasFocus() && !document.hidden) instantCover(false); }
      }, 1500);
    };

    const onKey = (e) => {
      const k = (e.key || "").toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;

      // ── Impression ──
      if (cfg.block_print && ctrl && k === "p") {
        e.preventDefault(); e.stopPropagation();
        triggerActionBlocked("print");
        return;
      }

      // ── Copie / Couper / Tout sélectionner (sauf dans les champs de saisie) ──
      if (cfg.block_copy && ctrl && (k === "c" || k === "x" || k === "a") && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault(); e.stopPropagation();
        wipeClipboard();
        triggerActionBlocked("copy");
        return;
      }

      // ── Téléchargement / Source ──
      if (cfg.block_download && ctrl && (k === "s" || k === "u")) {
        e.preventDefault(); e.stopPropagation();
        triggerActionBlocked("download");
        return;
      }

      // ── DevTools ──
      if (cfg.block_devtools !== false && (k === "f12" || (ctrl && shift && (k === "i" || k === "j" || k === "c")))) {
        e.preventDefault(); e.stopPropagation();
        activateShield("devtools");
        logEvent("devtools_open");
        return;
      }

      // ── Capture d'écran : uniquement des combinaisons de touches RÉELLEMENT dédiées à la capture ──
      if (cfg.block_screenshot) {
        const key = e.key || "";
        const metaDown = e.metaKey;
        const shiftDown = e.shiftKey;
        const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
        const isWin = /Win/i.test(navigator.userAgent);
        const confirmed =
          k === "printscreen" || key === "PrintScreen" ||                          // PrtSc, Alt+PrtSc, Win+PrtSc, Ctrl+PrtSc…
          (e.metaKey && shiftDown && ["s", "3", "4", "5"].includes(k)) ||          // Win+Shift+S (Outil Capture) · Cmd+Shift+3/4/5 (macOS)
          (isWin && e.metaKey && k === "g") ||                                     // Barre de jeu Xbox (capture / enregistrement)
          (isWin && e.metaKey && e.altKey && (k === "r" || k === "printscreen")) ||// Enregistrement / capture de la barre de jeu
          (e.ctrlKey && shiftDown && k === "s" && /Firefox|Edg\//i.test(navigator.userAgent)) || // capture de page : Firefox, Edge
          (e.ctrlKey && shiftDown && k === "5" && /OPR\//i.test(navigator.userAgent)) ||      // « Snapshot » d'Opera
          (e.metaKey && e.ctrlKey && shiftDown && ["3", "4", "5"].includes(k)) ||            // macOS : capture vers le presse-papiers
          (e.shiftKey && !e.metaKey && k === "printscreen") || (e.ctrlKey && e.shiftKey && k === "printscreen") || // Greenshot, ShareX, Lightshot, Spectacle…
          (e.metaKey && e.shiftKey && k === "printscreen");
        if (confirmed) {
          e.preventDefault(); e.stopPropagation();
          flagScreenshot();
          return;
        }
        // Win+Maj / Cmd+Maj enfoncés ensemble : le système peut avaler la 3ᵉ touche (S, 3, 4, 5).
        // On arme la détection : elle ne se déclenche que si la fenêtre perd le focus juste après (l'outil de capture s'ouvre).
        if ((isWin || isMac) && metaDown && (shiftDown || e.altKey)) armPreventive(true);
        else if ((isWin || isMac) && (key === "Meta" || key === "OS")) armPreventive(false); // touche Windows/Cmd seule : masquage silencieux
      }
    };

    const onKeyUp = (e) => {
      const key = e.key || "";
      // PrintScreen n'est souvent livré qu'au relâchement (Windows)
      if (cfg.block_screenshot && (key === "PrintScreen" || e.code === "PrintScreen")) flagScreenshot();
    };

    const onCopy = (e) => {
      if (cfg.block_copy && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault(); e.stopPropagation();
        wipeClipboard();
        triggerActionBlocked("copy");
      }
    };

    const onSelectStart = (e) => {
      if (cfg.block_copy && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault();
      }
    };

    const onCtx = (e) => {
      // Autoriser le clic droit (coller) dans les champs de saisie
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (cfg.block_copy || cfg.block_download || cfg.block_screenshot) {
        e.preventDefault(); e.stopPropagation();
      }
    };

    const onDrag = (e) => {
      if (cfg.block_download || cfg.block_copy) {
        e.preventDefault(); e.stopPropagation();
      }
    };

    // ── Perte de focus / changement de fenêtre ─────────────────────────────
    // Changer de fenêtre ou d'onglet puis revenir est un geste normal : ce n'est PAS une capture d'écran.
    // On ne signale que si Win/Cmd+Maj venait d'être enfoncé (ouverture de l'outil de capture système).
    const afterFocusLoss = () => {
      if (executingActionRef.current) return;
      if (cfg.block_screenshot && comboArmedAt && Date.now() - comboArmedAt < 1500) {
        comboArmedAt = 0;
        flagScreenshot();
      }
    };
    // Protection permanente : tant que la fenêtre n'a pas le focus (autre application, outil de capture,
    // Alt+Tab…), le document est masqué sans aucune alerte ; il réapparaît dès le retour. Un outil de capture
    // ouvert depuis son propre bouton prend forcément le focus : il ne voit alors que du noir.
    // document.hasFocus() reste vrai quand le focus est dans le PDF/iframe : pas de faux masquage.
    let unfocused = false;
    const checkFocus = () => {
      const lost = document.hidden || !document.hasFocus();
      if (lost && !unfocused) { unfocused = true; instantCover(true, { reason: "focus" }); }
      else if (!lost && unfocused) { unfocused = false; if (!shieldLockRef.current && !armedRef.current) instantCover(false); }
    };
    const onBlur = () => { afterFocusLoss(); setTimeout(checkFocus, 0); };
    const onFocus = () => checkFocus();
    const onVisibilityChange = () => { if (document.hidden) afterFocusLoss(); checkFocus(); };
    const focusTimer = setInterval(checkFocus, 120); // filet de sécurité si un événement blur est manqué
    window.addEventListener("focus", onFocus);

    // Impression par le menu du navigateur (sans Ctrl+P) : signalée aussi
    const onBeforePrint = () => { if (cfg.block_print && !printUnlockedRef.current) { shieldLockRef.current = true; instantCover(true, { reason: "print", count: ++shieldCountRef.current }); logEvent("print_attempt"); } };
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("copy", onCopy, true);
    window.addEventListener("cut", onCopy, true);
    window.addEventListener("selectstart", onSelectStart, true);
    window.addEventListener("contextmenu", onCtx, true);
    window.addEventListener("dragstart", onDrag, true);
    window.addEventListener("drop", onDrag, true);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(focusTimer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeprint", onBeforePrint);
      clearTimeout(armTimer);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("copy", onCopy, true);
      window.removeEventListener("cut", onCopy, true);
      window.removeEventListener("selectstart", onSelectStart, true);
      window.removeEventListener("contextmenu", onCtx, true);
      window.removeEventListener("dragstart", onDrag, true);
      window.removeEventListener("drop", onDrag, true);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [stage, link, activateShield]);

  function toggleFullscreen() {
    if (!document.fullscreenElement) { containerRef.current?.requestFullscreen?.(); setIsFs(true); }
    else { document.exitFullscreen?.(); setIsFs(false); }
  }

  // ─── Étapes d'authentification ─────────────────────────────────────────────
  if (stage === "loading") return (
    <Centered>
      <div className="rv-loader" aria-hidden><span /><span /><span /></div>
      <div className="mt-5 font-display text-[12px] uppercase tracking-[0.2em]" style={{ color: "var(--text-muted)" }} role="status">◈ AUTHENTIFICATION DU LIEN…</div>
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
      <ConsentCard fileName={trackedFile?.display_name || "Document"} onAccept={acceptConsent} onRefuse={() => handleTerminal("refused")} />
    </Centered>
  );

  if (stage === "email") return (
    <Centered>
      <FormCard icon={<Mail size={28} style={{ color: "var(--gold)" }} aria-hidden />} label="◈ VÉRIFICATION D'IDENTITÉ" title={link?.code_required ? "ÉTAPE 1 / 2 : VOTRE IDENTITÉ" : "VOTRE IDENTITÉ"} subtitle="Saisissez vos informations pour accéder au document.">
        {unlockError && <div role="alert" className="mb-3 p-3 font-body text-[13px]" style={{ background: "var(--crimson-bg)", color: "var(--crimson)", borderRadius: 4 }}>{unlockError}</div>}
        <form onSubmit={submitEmail} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="v-first" className="label-tech block mb-1">PRÉNOM *</label><input id="v-first" required value={readerFirstName} onChange={(e) => setReaderFirstName(e.target.value)} className="rv-input" autoComplete="given-name" maxLength={80} /></div>
            <div><label htmlFor="v-last" className="label-tech block mb-1">NOM *</label><input id="v-last" required value={readerLastName} onChange={(e) => setReaderLastName(e.target.value)} className="rv-input" autoComplete="family-name" maxLength={80} /></div>
          </div>
          <label htmlFor="v-email" className="label-tech block">E-MAIL *</label>
          <input id="v-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" placeholder="vous@exemple.com" autoComplete="email" maxLength={200} />
          <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "VÉRIFICATION…" : "CONTINUER ◈"}</span></button>
        </form>
      </FormCard>
    </Centered>
  );

  if (stage === "code") return (
    <Centered>
      <FormCard icon={<KeyRound size={28} style={{ color: "var(--gold)" }} aria-hidden />} label="◈ DOUBLE AUTHENTIFICATION" title={link?.requires_email ? "ÉTAPE 2 / 2 : CODE D'ACCÈS" : "CODE D'ACCÈS"} subtitle="Saisissez le code à usage unique communiqué par l'expéditeur.">
        {unlockError && (
          <div role="alert" className="mb-3 p-3 font-body text-[13px]" style={{ background: "var(--crimson-bg)", color: "var(--crimson)", borderRadius: 4 }}>
            {unlockError}
            <button type="button" className="block mt-2 underline font-display text-[11px] uppercase tracking-[0.1em]" onClick={() => { setReqMsg(""); setStage("request"); }}>Demander l'accès au propriétaire</button>
          </div>
        )}
        <form onSubmit={submitCode} className="space-y-3">
          <label htmlFor="v-code" className="label-tech block">CODE D'ACCÈS</label>
          <input id="v-code" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="rv-input text-center" style={{ letterSpacing: "0.4em", fontSize: 18, fontWeight: 600, userSelect: "text", WebkitUserSelect: "text" }} placeholder="XXXXXXXX" maxLength={12} autoComplete="one-time-code" autoFocus />
          <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "VÉRIFICATION…" : "ACCÉDER AU DOCUMENT ◈"}</span></button>
          {link?.requires_email && <button type="button" className="btn-secondary w-full" onClick={() => { setUnlockError(null); setStage("email"); }}>MODIFIER MON IDENTITÉ</button>}
        </form>
      </FormCard>
    </Centered>
  );

  if (stage === "request") return (
    <Centered>
      <FormCard icon={<Send size={28} style={{ color: "var(--gold)" }} aria-hidden />} label="◈ ACCÈS NON AUTORISÉ" title="DEMANDER L'ACCÈS" subtitle="Votre demande est transmise au propriétaire du document, qui décidera de vous accorder un code personnel.">
        <form onSubmit={submitRequest} className="space-y-3">
          <div><label htmlFor="r-email" className="label-tech block mb-2">E-MAIL</label><input id="r-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" autoComplete="email" maxLength={200} /></div>
          <div><label htmlFor="r-motif" className="label-tech block mb-2">MOTIF</label><textarea id="r-motif" value={reqMsg} onChange={(e) => setReqMsg(e.target.value)} rows={3} className="rv-input" maxLength={1000} /></div>
          <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "ENVOI…" : "ENVOYER LA DEMANDE ◈"}</span></button>
          <button type="button" className="btn-secondary w-full" onClick={() => setStage(link?.code_required ? "code" : "email")}>RETOUR</button>
        </form>
      </FormCard>
    </Centered>
  );

  if (stage === "requested") return (
    <Centered>
      <FormCard icon={<CheckCircle2 size={28} style={{ color: "var(--emerald)" }} aria-hidden />} label="◈ DEMANDE TRANSMISE" title="EN ATTENTE D'APPROBATION" subtitle="Le propriétaire a été notifié. Vous recevrez un code d'accès personnel par e-mail.">
        <div />
      </FormCard>
    </Centered>
  );

  // ─── Vue document sécurisée ───────────────────────────────────────────────
  if ((stage !== "view" && stage !== "entering") || !trackedFile) return null;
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

  const wmText = (cfg.watermark_text && String(cfg.watermark_text).trim()) || email || "CONFIDENTIEL · REVONE";
  const watermarkBg = cfg.watermark ? (() => {
    const safe = wmText.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='560' height='320'><g transform='rotate(-26 280 160)'><text x='50%' y='50%' fill='rgba(120,75,0,0.25)' font-family='ui-sans-serif,system-ui,sans-serif' font-size='22' font-weight='700' text-anchor='middle' letter-spacing='4'>${safe}</text></g></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  })() : undefined;

  const securePdfUrl = isPdf ? `${fileUrl}#toolbar=0&navpanes=0&scrollbar=1` : null;
  const restrictions = [cfg.block_download && "TÉLÉCHARGEMENT RESTREINT", cfg.block_copy && "COPIE RESTREINTE", cfg.block_print && "IMPRESSION RESTREINTE", cfg.block_screenshot && "CAPTURE JOURNALISÉE", cfg.watermark && "FILIGRANE"].filter(Boolean);

  const onDownload = async () => {
    if (cfg.block_download) return triggerActionBlocked("download");
    try { await runFileAction("download"); } catch { toast.error("◈ Le téléchargement n'a pas abouti. Réessayez."); }
  };
  const onPrint = async () => {
    if (cfg.block_print) return triggerActionBlocked("print");
    try { await runFileAction("print"); } catch { toast.error("◈ L'impression n'a pas abouti. Réessayez."); }
  };

  return (
    <div ref={containerRef} className="h-screen flex flex-col"
      style={{ background: "var(--bg-base)", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
      <style>{`
        ${cfg.block_print && !printUnlocked ? `@media print { html,body,* { display:none!important; visibility:hidden!important; } body::after { content:"IMPRESSION INTERDITE, PROTÉGÉ PAR REVONE"; display:block!important; visibility:visible!important; font-size:24px; text-align:center; padding:100px; } }` : ''}
        *{-webkit-touch-callout:none!important;}
        img,video,canvas{-webkit-user-drag:none!important;user-drag:none!important;pointer-events:none!important;}
        ::selection{background:transparent!important;}
        ::-moz-selection{background:transparent!important;}
        .no-select{user-select:none!important;-webkit-user-select:none!important;pointer-events:none!important;}
        ${cfg.block_copy ? `*:not(input):not(textarea){user-select:none!important;-webkit-user-select:none!important;-moz-user-select:none!important;-ms-user-select:none!important;}input,textarea{user-select:text!important;-webkit-user-select:text!important;-moz-user-select:text!important;}` : ''}
      `}</style>

      {stage === "entering" && <EntrySequence fileName={trackedFile.display_name} onDone={() => setStage("view")} />}

      <header className="px-4 md:px-6 py-3 flex items-center justify-between gap-4 flex-wrap flex-shrink-0"
        style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--rv-border)" }}>
        <div className="flex items-center gap-3 min-w-0">
          <Shield size={16} style={{ color: "var(--gold)" }} aria-hidden />
          <div className="min-w-0">
            <div className="label-tech">◈ LECTURE SÉCURISÉE</div>
            <h1 className="font-display text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{trackedFile.display_name}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2" role="toolbar" aria-label="Outils de lecture">
          {(isImage || isPdf) && (
            <>
              <ToolBtn onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))} title="Zoom arrière"><ZoomOut size={14} /></ToolBtn>
              <span className="font-display text-[11px] tabular-nums" style={{ color: "var(--text-muted)", minWidth: 42, textAlign: "center" }} aria-live="polite">{Math.round(zoom * 100)} %</span>
              <ToolBtn onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))} title="Zoom avant"><ZoomIn size={14} /></ToolBtn>
              {isImage && <ToolBtn onClick={() => setRot((r) => (r + 90) % 360)} title="Rotation"><RotateCw size={14} /></ToolBtn>}
            </>
          )}
          <ToolBtn onClick={toggleFullscreen} title={isFs ? "Quitter le plein écran" : "Plein écran"}>{isFs ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</ToolBtn>
          <ToolBtn onClick={onDownload} title={cfg.block_download ? "Téléchargement protégé : demander l'autorisation" : "Télécharger"} isBlocked={cfg.block_download}><Download size={14} /></ToolBtn>
          <ToolBtn onClick={onPrint} title={cfg.block_print ? "Impression protégée : demander l'autorisation" : "Imprimer"} isBlocked={cfg.block_print}><Printer size={14} /></ToolBtn>
          <div className="hidden sm:flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.15em] ml-2 max-w-[220px] truncate" style={{ color: "var(--text-muted)" }}>
            <Eye size={12} aria-hidden /> {wmText}
          </div>
        </div>
      </header>

      <div className="flex-1 relative" style={{ minHeight: 0, overflow: "hidden" }} onContextMenu={(e) => e.preventDefault()}>
        <div className="w-full h-full overflow-auto" style={{ background: "#f6f7f9", overscrollBehavior: "contain" }} onContextMenu={(e) => e.preventDefault()}>
          {isImage ? (
            <div className="w-full min-h-full flex items-center justify-center p-6" style={{ background: "#fff" }}>
              <img src={fileUrl} alt={trackedFile.display_name} draggable={false} className="no-select"
                onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
                style={{ maxWidth: zoom <= 1 ? "100%" : "none", maxHeight: zoom <= 1 ? "calc(100vh - 112px)" : "none", transform: `scale(${zoom}) rotate(${rot}deg)`, transformOrigin: "center", transition: "transform 0.2s ease" }} />
            </div>
          ) : isPdf ? (
            <div className="relative w-full" style={{ height: "calc(100vh - 112px)" }}>
              <iframe src={securePdfUrl} title={trackedFile.display_name} className="w-full" style={{ height: "100%", border: 0, display: "block" }} />
            </div>
          ) : isText ? (
            <TextViewer fileUrl={fileUrl} ext={ext} />
          ) : isOffice ? (
            <Suspense fallback={<div className="flex items-center justify-center" style={{ height: "calc(100vh - 112px)", background: "#fff" }}><Loader2 size={24} className="animate-spin" style={{ color: "var(--gold)" }} aria-label="Chargement" /></div>}>
              <OfficeViewer fileUrl={fileUrl} ext={ext} />
            </Suspense>
          ) : isVideo ? (
            <div className="w-full h-full flex items-center justify-center p-4" style={{ background: "#fff" }}>
              <video src={fileUrl} controls controlsList="nodownload noplaybackrate" disablePictureInPicture onContextMenu={(e) => e.preventDefault()}
                style={{ maxWidth: "100%", maxHeight: "calc(100vh - 140px)", pointerEvents: "auto" }} />
            </div>
          ) : isAudio ? (
            <div className="w-full h-full flex items-center justify-center p-8" style={{ background: "#fff" }}>
              <audio src={fileUrl} controls controlsList="nodownload" className="w-full max-w-2xl" />
            </div>
          ) : (
            <div className="w-full p-6 flex items-center justify-center" style={{ background: "#fff", minHeight: "calc(100vh - 150px)" }}>
              <div className="p-8 max-w-md text-center" style={{ border: "1px solid #E6DCC3", borderRadius: 4 }}>
                <Shield size={32} style={{ color: "#C9A84C", margin: "0 auto 16px" }} aria-hidden />
                <div className="font-display text-[16px] mb-2" style={{ color: "#1A1A1A" }}>DOCUMENT SÉCURISÉ</div>
                <p className="font-body text-[13px]" style={{ color: "#5A5650" }}>Ce fichier ({ext.toUpperCase() || "format inconnu"}) ne peut pas être affiché dans le navigateur.{cfg.block_download ? " Demandez l'autorisation de le télécharger." : " Utilisez le bouton de téléchargement."}</p>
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
        style={{ background: "var(--bg-elevated)", borderTop: "1px solid var(--rv-border)", color: "var(--text-muted)" }}>
        <span className="flex items-center gap-2"><span className="animate-dot-pulse inline-block w-1.5 h-1.5 rounded-full" style={{ background: "var(--emerald)" }} aria-hidden />REVONE : PROTECTION ACTIVE</span>
        <span className="hidden sm:block truncate">{restrictions.join(" · ")}</span>
      </footer>
    </div>
  );
}
