import { db } from '@/api/client';

import { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "react-router-dom";

import {
  Shield, Lock, AlertTriangle, Eye, Loader2, KeyRound, Mail, Send,
  CheckCircle2, Maximize2, Minimize2, ZoomIn, ZoomOut, RotateCw,
  Download, Printer, X
} from "lucide-react";
import { toast } from "sonner";
import { downloadWithWatermark, printWithWatermark, downloadFile } from "@/lib/watermark";

// ─── Détection enrichie de l'appareil ────────────────────────────────────────
function getEnrichedDeviceInfo(ua) {
  // Marque + Modèle + OS
  let brand = "Inconnu";
  let model = "";
  let os = "";
  let deviceType = "desktop"; // desktop | mobile | tablet

  // --- iOS : iPhone, iPad ---
  if (/iPhone/.test(ua)) {
    brand = "Apple"; model = "iPhone";
    const osMatch = ua.match(/OS (\d+_\d+(?:_\d+)?)/);
    os = osMatch ? `iOS ${osMatch[1].replace(/_/g, ".")}` : "iOS";
    deviceType = "mobile";
  } else if (/iPad/.test(ua)) {
    brand = "Apple"; model = "iPad";
    const osMatch = ua.match(/OS (\d+_\d+(?:_\d+)?)/);
    os = osMatch ? `iPadOS ${osMatch[1].replace(/_/g, ".")}` : "iPadOS";
    deviceType = "tablet";
  }
  // --- Android : extraire marque + modèle depuis le UA ---
  else if (/Android/.test(ua)) {
    const androidMatch = ua.match(/Android ([^;]+);\s*([^)]+)/);
    os = androidMatch ? `Android ${androidMatch[1].trim()}` : "Android";
    if (androidMatch) {
      const rawModel = androidMatch[2].trim();
      // Identifier la marque courante
      const brands = [
        { pattern: /samsung/i, name: "Samsung" },
        { pattern: /huawei/i, name: "Huawei" },
        { pattern: /xiaomi|redmi|poco/i, name: "Xiaomi" },
        { pattern: /oppo/i, name: "OPPO" },
        { pattern: /vivo/i, name: "Vivo" },
        { pattern: /realme/i, name: "Realme" },
        { pattern: /oneplus/i, name: "OnePlus" },
        { pattern: /motorola|moto /i, name: "Motorola" },
        { pattern: /nokia/i, name: "Nokia" },
        { pattern: /lg/i, name: "LG" },
        { pattern: /sony/i, name: "Sony" },
        { pattern: /htc/i, name: "HTC" },
        { pattern: /zte/i, name: "ZTE" },
        { pattern: /alcatel/i, name: "Alcatel" },
        { pattern: /wiko/i, name: "Wiko" },
        { pattern: /infinix/i, name: "Infinix" },
        { pattern: /tecno/i, name: "Tecno" },
        { pattern: /itel/i, name: "Itel" },
      ];
      const found = brands.find((b) => b.pattern.test(rawModel));
      brand = found ? found.name : "Android";
      model = rawModel;
    }
    const isTablet = /tablet|tab/i.test(ua) || (!/mobile/i.test(ua) && /android/i.test(ua));
    deviceType = isTablet ? "tablet" : "mobile";
  }
  // --- Windows PC ---
  else if (/Windows/.test(ua)) {
    const ntMatch = ua.match(/Windows NT ([\d.]+)/);
    const ntMap = { "10.0": "11/10", "6.3": "8.1", "6.2": "8", "6.1": "7", "6.0": "Vista", "5.1": "XP" };
    os = ntMatch ? `Windows ${ntMap[ntMatch[1]] || ntMatch[1]}` : "Windows";
    // Détecter marques PC courantes
    const pcBrands = [
      { pattern: /dell/i, name: "Dell" },
      { pattern: /hp|hewlett/i, name: "HP" },
      { pattern: /lenovo|thinkpad/i, name: "Lenovo" },
      { pattern: /asus/i, name: "ASUS" },
      { pattern: /acer/i, name: "Acer" },
      { pattern: /msi/i, name: "MSI" },
      { pattern: /toshiba/i, name: "Toshiba" },
      { pattern: /sony vaio/i, name: "Sony VAIO" },
      { pattern: /surface/i, name: "Microsoft Surface" },
    ];
    const pcFound = pcBrands.find((b) => b.pattern.test(ua));
    brand = pcFound ? pcFound.name : "PC Windows";
    deviceType = "desktop";
  }
  // --- macOS ---
  else if (/Mac OS X/.test(ua)) {
    brand = "Apple";
    const macMatch = ua.match(/Mac OS X ([\d_]+)/);
    os = macMatch ? `macOS ${macMatch[1].replace(/_/g, ".")}` : "macOS";
    // Distinguer MacBook, iMac depuis le UA (impossible nativement, on met Mac)
    model = /MacBook/i.test(ua) ? "MacBook" : /iMac/i.test(ua) ? "iMac" : "Mac";
    deviceType = "desktop";
  }
  // --- Linux ---
  else if (/Linux/.test(ua)) {
    brand = "Linux";
    os = /Ubuntu/i.test(ua) ? "Ubuntu Linux" : /Fedora/i.test(ua) ? "Fedora Linux" : /Debian/i.test(ua) ? "Debian Linux" : "Linux";
    deviceType = "desktop";
  }
  // --- ChromeOS ---
  else if (/CrOS/.test(ua)) {
    brand = "Chromebook"; os = "ChromeOS"; deviceType = "desktop";
  }

  const label = model ? `${brand} ${model} — ${os}` : `${brand} — ${os}`;
  return { brand, model, os, deviceType, label };
}

function getBrowserInfo(ua) {
  if (/Edg\//.test(ua)) return `Edge ${(ua.match(/Edg\/([\d.]+)/) || [])[1] || ""}`;
  if (/OPR\//.test(ua)) return `Opera ${(ua.match(/OPR\/([\d.]+)/) || [])[1] || ""}`;
  if (/Chrome\//.test(ua) && !/Chromium/.test(ua)) return `Chrome ${(ua.match(/Chrome\/([\d.]+)/) || [])[1] || ""}`;
  if (/Firefox\//.test(ua)) return `Firefox ${(ua.match(/Firefox\/([\d.]+)/) || [])[1] || ""}`;
  if (/Safari\//.test(ua) && !/Chrome/.test(ua)) return `Safari ${(ua.match(/Version\/([\d.]+)/) || [])[1] || ""}`;
  if (/Chromium\//.test(ua)) return `Chromium ${(ua.match(/Chromium\/([\d.]+)/) || [])[1] || ""}`;
  return "Navigateur inconnu";
}

// ─── Gestion locale des demandes en attente (persiste après fermeture) ──────
function getPendingRequest(linkId, type) {
  try { return localStorage.getItem(`rv_req_${linkId}_${type}`); } catch { return null; }
}
function setPendingRequest(linkId, type, status) {
  try { localStorage.setItem(`rv_req_${linkId}_${type}`, status); } catch {}
}
function clearPendingRequest(linkId, type) {
  try { localStorage.removeItem(`rv_req_${linkId}_${type}`); } catch {}
}

// (Watermark functions moved to @/lib/watermark.js)

export default function SecureViewer() {
  const { token } = useParams();
  const [stage, setStage] = useState("loading");
  const [link, setLink] = useState(null);
  const [trackedFile, setTrackedFile] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);
  const [email, setEmail] = useState("");
  const [readerFirstName, setReaderFirstName] = useState("");
  const [readerLastName, setReaderLastName] = useState("");
  const [code, setCode] = useState("");
  const [reqMsg, setReqMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [isFs, setIsFs] = useState(false);
  const shieldCountRef = useRef(0);
  const containerRef = useRef(null);

  // Modal de demande d'autorisation
  const [requestModal, setRequestModal] = useState(null); // { type: "screenshot"|"download"|"print", label: string }
  const [reqSent, setReqSent] = useState(false);
  const [reqBusy, setReqBusy] = useState(false);

  // Modal de saisie du code d'autorisation (après approbation)
  const [authCodeModal, setAuthCodeModal] = useState(null); // { type, label, pendingAction }
  const [authCodeInput, setAuthCodeInput] = useState("");
  const [authCodeError, setAuthCodeError] = useState("");
  const [authCodeBusy, setAuthCodeBusy] = useState(false);

  // Garde en mémoire les codes approuvés utilisés (pour éviter double usage)
  const usedCodesRef = useRef(new Set());

  // Action approuvée prête à exécuter (bouton de confirmation requis pour le geste utilisateur)
  const [approvedAction, setApprovedAction] = useState(null);

  // Ref pour désactiver le bouclier anti-capture pendant l'exécution d'une action approuvée
  const executingActionRef = useRef(false);

  // État pour déverrouiller l'impression après code validé
  const [printUnlocked, setPrintUnlocked] = useState(false);
  const printUnlockedRef = useRef(false);
  useEffect(() => { printUnlockedRef.current = printUnlocked; }, [printUnlocked]);

  const [viewerToken, setViewerToken] = useState(null);
  const geoRef = useRef(null);
  const geoValueRef = useRef(null); // dernière localisation résolue (lecture immédiate, sans attendre)
  const shieldLockRef = useRef(false);
  const armedRef = useRef(false);

  // Localisation : 1) position GPS du navigateur (avec autorisation) → ville réelle par géocodage inverse ;
  // 2) à défaut, estimation par adresse IP (approximative : souvent la ville du fournisseur d'accès).
  function getGeoHint() {
    if (!geoRef.current) geoRef.current = (async () => {
      const fromIp = async () => {
        try {
          const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 3500);
          const g = await (await fetch("https://ipapi.co/json/", { signal: ctrl.signal })).json(); clearTimeout(t);
          return { source: "ip", ip_address: g.ip, country: g.country_name, country_code: g.country_code, city: g.city, region: g.region };
        } catch { return {}; }
      };
      if (!("geolocation" in navigator)) return fromIp();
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
          return { ...base, ip_address: ip.ip_address, country: ip.country, country_code: ip.country_code, city: "" }; // coordonnées exactes, ville inconnue
        }
      } catch { return fromIp(); } // refus de l'utilisateur ou indisponible
    })();
    geoRef.current.then((g) => { geoValueRef.current = g; });
    return geoRef.current;
  }
  // Demande l'autorisation dès l'arrivée sur la page, pour que le résultat soit prêt à la validation
  useEffect(() => { getGeoHint(); }, []);

  useEffect(() => {
    (async () => {
      try {
        const info = await db.viewer.info(token);
        const cfg = info.config || {};
        setLink({ id: info.link_id, config: cfg, code_required: info.requires_code, requires_email: info.requires_email });
        setTrackedFile({
          id: info.link_id, file_url: null, file_type: info.file.file_type,
          display_name: info.file.display_name, original_name: info.file.original_name, steg_sequence: "",
        });
        if (!info.requires_email && !info.requires_code) await unlock({ link_id: info.link_id });
        else setStage(info.requires_email ? "email" : "code");
      } catch (err) {
        const st = err?.data?.error?.status;
        if (st) handleTerminal(st, err.message); else handleTerminal("error", err?.message);
      }
    })();
  }, [token]);

  function handleTerminal(status, msg = null) {
    const map = {
      not_found:     { icon: AlertTriangle, title: "LIEN INVALIDE", text: "Ce lien n'existe pas ou a été supprimé." },
      revoked:       { icon: Lock, title: "LIEN RÉVOQUÉ", text: msg || "Ce lien a été révoqué par son propriétaire." },
      expired:       { icon: Lock, title: "LIEN EXPIRÉ", text: "La période de validité est dépassée." },
      limit_reached: { icon: Lock, title: "LIMITE ATTEINTE", text: "Nombre maximum de consultations atteint." },
    };
    setStatusMsg(map[status] || { icon: AlertTriangle, title: "ERREUR", text: msg || "Action impossible." });
    setStage("status");
  }

  // Déverrouillage côté serveur : vérifie e-mail + code, incrémente le compteur, journalise la consultation
  async function unlock(extra = {}) {
    const ua = navigator.userAgent || "";
    const enriched = getEnrichedDeviceInfo(ua);
    const geo = await getGeoHint();
    const res = await db.viewer.unlock(token, {
      email: email.trim().toLowerCase(), first_name: readerFirstName, last_name: readerLastName, code: code.trim(), geo,
      device_fp: { userAgent: ua, device: enriched.label, brand: enriched.brand, model: enriched.model, os: enriched.os, deviceType: enriched.deviceType, browser: getBrowserInfo(ua) },
    });
    setViewerToken(res.viewer_token);
    setTrackedFile((f) => ({ ...(f || {}), file_url: res.file_url, steg_sequence: res.steg_sequence || "" }));
    setStage("view");
    return res;
  }

  // Événement de traçabilité (horodaté et chaîné par le serveur)
  async function logEvent(event_type) {
    if (!viewerToken) return;
    db.viewer.event(token, { viewer_token: viewerToken, event_type, geo: geoValueRef.current || {} }); // envoi immédiat
  }

  // ─── Demande d'autorisation ──────────────────────────────────────────────────
  // "copy" ne demande PAS d'autorisation — on la retire du flux
  function triggerActionBlocked(type) {
    const cfg = link?.config || {};

    if (type === "copy") {
      logEvent("copy_attempt");
      toast.error("◈ Copie du contenu restreinte par le propriétaire");
      return;
    }

    // Vérifier s'il existe déjà une demande en attente pour ce type d'action
    const existingStatus = getPendingRequest(link.id, type);
    if (existingStatus === "pending") {
      executeWithCode(type, true);
      return;
    }

    logEvent(`${type}_attempt`);

    const canRequest = cfg.allow_request !== false;
    if (canRequest) {
      setReqSent(false);
      setReqMsg("");
      setRequestModal({
        type,
        label: { download: "téléchargement", print: "impression", screenshot: "capture d'écran" }[type] ?? type,
      });
    } else {
      const labels = { download: "Téléchargement", print: "Impression", screenshot: "Capture d'écran" };
      toast.error(`◈ ${labels[type] ?? type} interdit — aucune demande autorisée par le propriétaire`);
    }
  }

  // ─── Soumission de la demande d'autorisation ─────────────────────────────────
  async function submitAccessRequest(e) {
    e.preventDefault();
    setReqBusy(true);
    try {
      await db.viewer.request(token, {
        viewer_token: viewerToken, type: requestModal.type, message: reqMsg,
        email, first_name: readerFirstName, last_name: readerLastName,
      });
      setPendingRequest(link.id, requestModal.type, "pending");
      setReqSent(true);
    } catch (err) {
      toast.error(err?.message || "Impossible d'envoyer la demande.");
    }
    setReqBusy(false);
  }

  // ─── Vérification du code d'autorisation pour une action ─────────────────────
  async function verifyAuthCode(e) {
    e.preventDefault();
    setAuthCodeError("");
    const inputCode = authCodeInput.trim().toUpperCase();
    if (!inputCode) { setAuthCodeError("Veuillez saisir le code reçu."); return; }
    setAuthCodeBusy(true);
    try {
      const { type, label } = authCodeModal;
      // Le serveur vérifie le code (lié à l'action demandée, à usage unique) et le consomme
      await db.viewer.authorize(token, { viewer_token: viewerToken, action: type, code: inputCode, geo: geoValueRef.current || await getGeoHint() });
      clearPendingRequest(link.id, type);
      setAuthCodeModal(null);
      setAuthCodeInput("");
      if (type === "print") setPrintUnlocked(true);
      // Le navigateur exige un geste utilisateur explicite pour déclencher le téléchargement
      setApprovedAction({ type, label });
    } catch (err) {
      setAuthCodeError(err?.status === 429 ? err.message : "Code invalide, expiré ou déjà utilisé pour cette action. Vérifiez auprès du propriétaire.");
    }
    setAuthCodeBusy(false);
  }

  // ─── Lancer une action avec vérification de code si nécessaire ───────────────
  function executeWithCode(type, isPending = false) {
    setAuthCodeModal({
      type,
      label: { download: "téléchargement", print: "impression", screenshot: "capture d'écran" }[type] ?? type,
      isPending,
    });
    setAuthCodeInput("");
    setAuthCodeError("");
  }

  // ─── Exécuter l'action autorisée après validation du code ───────────────────
  async function executeApprovedAction(actionType) {
    if (!link || !trackedFile) return;
    const cfg = link.config || {};
    const fileUrl = trackedFile.file_url || "";
    const name = trackedFile.original_name || trackedFile.display_name || "";
    const type = (trackedFile.file_type || "").toLowerCase();
    const ext = (name.split(".").pop() || "").toLowerCase();
    const isImage = type.startsWith("image/") || ["png","jpg","jpeg","gif","webp","svg","bmp"].includes(ext);
    const isPdf = type.includes("pdf") || ext === "pdf";
    const isOffice = ["docx","doc","xls","xlsx","ods","ppt","pptx","odp"].includes(ext);
    const wmText = (cfg.watermark_text && String(cfg.watermark_text).trim()) || email || "CONFIDENTIEL · REVONE";
    const stegSeq = trackedFile.steg_sequence || "";

    // Désactiver le bouclier anti-capture pendant l'action approuvée
    executingActionRef.current = true;

    try {
      if (actionType === "download") {
        logEvent("download", false);
        if (cfg.watermark) {
          await downloadWithWatermark(fileUrl, name, type, ext, wmText, cfg.wm_config, stegSeq);
        } else {
          await downloadFile(fileUrl, name);
        }
      } else if (actionType === "print") {
        logEvent("print", false);
        setPrintUnlocked(true);
        if (cfg.watermark) {
          await printWithWatermark(fileUrl, name, type, ext, wmText, cfg.wm_config, stegSeq);
        } else {
          window.print();
        }
      } else if (actionType === "screenshot") {
        toast.success("◈ Capture autorisée — le bouclier est temporairement désactivé.");
      }
    } catch (err) {
      console.error("executeApprovedAction error:", err);
      toast.error("◈ Erreur lors de l'action — réessayez");
    } finally {
      setTimeout(() => { executingActionRef.current = false; }, 2000);
    }
  }

  async function submitEmail(e) {
    e.preventDefault(); setBusy(true);
    try {
      const { next } = await db.viewer.identify(token, { email, first_name: readerFirstName, last_name: readerLastName, geo: await getGeoHint() });
      if (next === "request") setStage("request");
      else if (next === "code") setStage("code");
      else await unlock();
    } catch (err) {
      const st = err?.data?.error?.status;
      if (st) handleTerminal(st, err.message); else toast.error(err?.message || "Vérification impossible.");
    }
    setBusy(false);
  }

  async function submitCode(e) {
    e.preventDefault(); setBusy(true);
    try {
      await unlock();
    } catch (err) {
      const st = err?.data?.error?.status;
      if (st) handleTerminal(st, err.message);
      else if (err?.code === "geo_locked") setStatusMsg({ icon: Lock, title: "ACCÈS REFUSÉ", text: err.message }), setStage("status");
      else toast.error(err?.code === "invalid_code" ? "◈ Code incorrect, expiré ou déjà utilisé — vérifiez auprès de l'expéditeur." : (err?.message || "Vérification impossible."));
    }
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

  // ─── ANTI-CAPTURE — uniquement sur tentative active ────────────────────────
  const activateShield = useCallback((reason) => {
    shieldLockRef.current = true;
    armedRef.current = false;
    shieldCountRef.current += 1;
    instantCover(true, { reason, count: shieldCountRef.current });
  }, []);

  useEffect(() => {
    coverRelease = () => { shieldLockRef.current = false; armedRef.current = false; };
    return () => { coverRelease = null; };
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

  // ─── Rendus d'authentification ────────────────────────────────────────────
  if (stage === "loading") return (
    <Centered>
      <Loader2 className="animate-spin" size={28} style={{ color: "var(--gold)" }} />
      <div className="mt-4 font-display text-[12px] uppercase tracking-[0.2em]" style={{ color: "var(--text-muted)" }}>◈ AUTHENTIFICATION DU LIEN…</div>
    </Centered>
  );

  if (stage === "status" && statusMsg) {
    const Icon = statusMsg.icon;
    return (
      <Centered>
        <div className="rv-card p-8 max-w-md text-center">
          <Icon size={28} style={{ color: "var(--crimson)", margin: "0 auto" }} />
          <h1 className="mt-3 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{statusMsg.title}</h1>
          <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{statusMsg.text}</p>
        </div>
      </Centered>
    );
  }

  if (stage === "email") return (
    <Centered>
      <FormCard icon={<Mail size={28} style={{ color: "var(--gold)" }} />} label="◈ VÉRIFICATION D'IDENTITÉ" title="ÉTAPE 1 / 2 — VOTRE IDENTITÉ" subtitle="Saisissez vos informations pour accéder au document.">
        <form onSubmit={submitEmail} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label-tech block mb-1">PRÉNOM *</label><input required value={readerFirstName} onChange={(e) => setReaderFirstName(e.target.value)} className="rv-input" placeholder="Prénom" /></div>
            <div><label className="label-tech block mb-1">NOM *</label><input required value={readerLastName} onChange={(e) => setReaderLastName(e.target.value)} className="rv-input" placeholder="Nom" /></div>
          </div>
          <label className="label-tech block">EMAIL *</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" placeholder="vous@exemple.com" />
          <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "VÉRIFICATION…" : "CONTINUER ◈"}</span></button>
        </form>
      </FormCard>
    </Centered>
  );

  if (stage === "code") return (
    <Centered>
      <FormCard icon={<KeyRound size={28} style={{ color: "var(--gold)" }} />} label="◈ DOUBLE AUTHENTIFICATION" title="ÉTAPE 2 / 2 — CODE D'ACCÈS" subtitle="Saisissez le code à usage unique communiqué par l'expéditeur.">
        {statusMsg && <div className="mb-3 p-3 font-display text-[11px] uppercase tracking-[0.1em]" style={{ background: "var(--crimson-bg)", color: "var(--crimson)", borderRadius: 4 }}>◈ {statusMsg.title} — {statusMsg.text}</div>}
        <form onSubmit={submitCode} className="space-y-3">
          <label className="label-tech block">CODE D'ACCÈS</label>
          <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="rv-input text-center" style={{ letterSpacing: "0.4em", fontSize: 18, fontWeight: 600, userSelect: "text", WebkitUserSelect: "text" }} placeholder="XXXXXXXX" maxLength={12} autoComplete="one-time-code" />
          <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "VÉRIFICATION…" : "ACCÉDER AU DOCUMENT ◈"}</span></button>
        </form>
      </FormCard>
    </Centered>
  );

  if (stage === "request") return (
    <Centered>
      <FormCard icon={<Send size={28} style={{ color: "var(--gold)" }} />} label="◈ ACCÈS NON AUTORISÉ" title="DEMANDER L'ACCÈS" subtitle="Cet email n'est pas autorisé. Envoyez une demande au propriétaire.">
        <form onSubmit={submitRequest} className="space-y-3">
          <div><label className="label-tech block mb-2">EMAIL</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" /></div>
          <div><label className="label-tech block mb-2">MOTIF</label><textarea value={reqMsg} onChange={(e) => setReqMsg(e.target.value)} rows={3} className="rv-input" /></div>
          <button type="submit" disabled={busy} className="btn-primary w-full"><span>{busy ? "ENVOI…" : "ENVOYER LA DEMANDE ◈"}</span></button>
        </form>
      </FormCard>
    </Centered>
  );

  if (stage === "requested") return (
    <Centered>
      <FormCard icon={<CheckCircle2 size={28} style={{ color: "var(--emerald)" }} />} label="◈ DEMANDE TRANSMISE" title="EN ATTENTE D'APPROBATION" subtitle="Le propriétaire a été notifié. Vous recevrez un code d'accès personnel.">
        <div />
      </FormCard>
    </Centered>
  );

  // ─── Vue document sécurisée ───────────────────────────────────────────────
  if (stage !== "view" || !trackedFile) return null;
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
  const stegSeq = trackedFile.steg_sequence || "";
  const watermarkBg = cfg.watermark ? (() => {
    const safe = wmText.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='560' height='320'><g transform='rotate(-26 280 160)'><text x='50%' y='50%' fill='rgba(120,75,0,0.25)' font-family='ui-sans-serif,system-ui,sans-serif' font-size='22' font-weight='700' text-anchor='middle' letter-spacing='4'>${safe}</text></g></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  })() : undefined;

  const securePdfUrl = isPdf ? `${fileUrl}#toolbar=0&navpanes=0&scrollbar=1` : null;

  return (
    <div ref={containerRef} className="h-screen flex flex-col"
      style={{ background: "var(--bg-base)", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
      <style>{`
        ${cfg.block_print && !printUnlocked ? `@media print { html,body,* { display:none!important; visibility:hidden!important; } body::after { content:"◈ IMPRESSION INTERDITE — PROTÉGÉ PAR REVONE"; display:block!important; visibility:visible!important; font-size:24px; text-align:center; padding:100px; } }` : ''}
        *{-webkit-touch-callout:none!important;}
        img,video,canvas{-webkit-user-drag:none!important;user-drag:none!important;pointer-events:none!important;}
        ::selection{background:transparent!important;}
        ::-moz-selection{background:transparent!important;}
        .no-select{user-select:none!important;-webkit-user-select:none!important;pointer-events:none!important;}
        ${cfg.block_copy ? `*:not(input):not(textarea){user-select:none!important;-webkit-user-select:none!important;-moz-user-select:none!important;-ms-user-select:none!important;}input,textarea{user-select:text!important;-webkit-user-select:text!important;-moz-user-select:text!important;}` : ''}
      `}</style>

      {/* Header */}
      <header className="px-6 py-3 flex items-center justify-between gap-4 flex-wrap flex-shrink-0"
        style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--rv-border)" }}>
        <div className="flex items-center gap-3 min-w-0">
          <Shield size={16} style={{ color: "var(--gold)" }} />
          <div className="min-w-0">
            <div className="label-tech">◈ LECTURE SÉCURISÉE</div>
            <div className="font-display text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{trackedFile.display_name}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(isImage || isPdf) && (
            <>
              <ToolBtn onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))} title="Zoom -"><ZoomOut size={14} /></ToolBtn>
              <span className="font-display text-[11px] tabular-nums" style={{ color: "var(--text-muted)", minWidth: 42, textAlign: "center" }}>{Math.round(zoom * 100)}%</span>
              <ToolBtn onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))} title="Zoom +"><ZoomIn size={14} /></ToolBtn>
              {isImage && <ToolBtn onClick={() => setRot((r) => (r + 90) % 360)} title="Rotation"><RotateCw size={14} /></ToolBtn>}
            </>
          )}
          <ToolBtn onClick={toggleFullscreen} title="Plein écran">{isFs ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</ToolBtn>

          {/* Téléchargement */}
          <ToolBtn
            onClick={async () => {
              if (cfg.block_download) {
                triggerActionBlocked("download");
              } else {
                try {
                  logEvent("download", false);
                  if (cfg.watermark) {
                    await downloadWithWatermark(fileUrl, name, type, ext, wmText, cfg.wm_config, stegSeq);
                  } else {
                    await downloadFile(fileUrl, name);
                  }
                } catch {
                  toast.error("◈ Erreur lors du téléchargement — réessayez");
                }
              }
            }}
            title={cfg.block_download ? "Protégé — demande d'autorisation" : "Télécharger"}
            isBlocked={cfg.block_download}><Download size={14} /></ToolBtn>

          {/* Impression */}
          <ToolBtn
            onClick={async () => {
              if (cfg.block_print) {
                triggerActionBlocked("print");
              } else {
                try {
                  logEvent("print", false);
                  setPrintUnlocked(true);
                  if (cfg.watermark) {
                    await printWithWatermark(fileUrl, name, type, ext, wmText, cfg.wm_config, stegSeq);
                  } else {
                    window.print();
                  }
                } catch {
                  toast.error("◈ Erreur lors de l'impression — réessayez");
                }
              }
            }}
            title={cfg.block_print ? "Protégé — demande d'autorisation" : "Imprimer"}
            isBlocked={cfg.block_print}><Printer size={14} /></ToolBtn>

          <div className="flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.15em] ml-2" style={{ color: "var(--text-muted)" }}>
            <Eye size={12} /> {wmText}
          </div>
        </div>
      </header>

      {/* Zone de lecture */}
      <div className="flex-1 relative" style={{ minHeight: 0, overflow: "hidden" }}
        onContextMenu={(e) => e.preventDefault()}>
        <div className="w-full h-full overflow-auto" style={{ background: "#f6f7f9", overscrollBehavior: "contain" }}
          onContextMenu={(e) => e.preventDefault()}>
          {isImage ? (
            <div className="w-full min-h-full flex items-center justify-center p-6" style={{ background: "#fff" }}>
              <img src={fileUrl} alt={trackedFile.display_name} draggable={false}
                className="no-select"
                onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
                style={{ maxWidth: zoom <= 1 ? "100%" : "none", maxHeight: zoom <= 1 ? "calc(100vh - 112px)" : "none", transform: `scale(${zoom}) rotate(${rot}deg)`, transformOrigin: "center", transition: "transform 0.2s ease" }} />
            </div>
          ) : isPdf ? (
            <div className="relative w-full" style={{ height: "calc(100vh - 112px)" }}>
              <iframe src={securePdfUrl} title={trackedFile.display_name} className="w-full"
                style={{ height: "100%", border: 0, display: "block" }} />
            </div>
          ) : isText ? (
            <TextViewer fileUrl={fileUrl} ext={ext} />
          ) : isOffice ? (
            <OfficeViewer fileUrl={fileUrl} ext={ext} />
          ) : isVideo ? (
            <div className="w-full h-full flex items-center justify-center p-4" style={{ background: "#fff" }}>
              <video src={fileUrl} controls controlsList="nodownload noplaybackrate" disablePictureInPicture
                onContextMenu={(e) => e.preventDefault()}
                style={{ maxWidth: "100%", maxHeight: "calc(100vh - 140px)", pointerEvents: "auto" }} />
            </div>
          ) : isAudio ? (
            <div className="w-full h-full flex items-center justify-center p-8" style={{ background: "#fff" }}>
              <audio src={fileUrl} controls controlsList="nodownload" className="w-full max-w-2xl" />
            </div>
          ) : (
            <div className="w-full p-6 flex items-center justify-center" style={{ background: "#fff", minHeight: "calc(100vh - 150px)" }}>
              <div className="rv-card p-8 max-w-md text-center">
                <Shield size={32} style={{ color: "var(--gold)", margin: "0 auto 16px" }} />
                <div className="font-display text-[16px] mb-2" style={{ color: "var(--text-primary)" }}>DOCUMENT SÉCURISÉ</div>
                <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Ce fichier ({ext.toUpperCase()}) est protégé par REVONE.</p>
              </div>
            </div>
          )}
        </div>

        {/* Watermark */}
        {cfg.watermark && watermarkBg && (
          <div className="pointer-events-none absolute inset-0 z-10" aria-hidden
            style={{ backgroundImage: watermarkBg, backgroundRepeat: "repeat", backgroundSize: "560px 320px", mixBlendMode: "multiply" }} />
        )}

        <div className="absolute inset-0 z-20" style={{ background: "transparent", pointerEvents: "none" }} />
      </div>

      {/* ── BOUCLIER ANTI-CAPTURE — uniquement sur tentative ───────────────── */}
      {/* ── MODAL DEMANDE D'AUTORISATION (capture / téléchargement / impression) ── */}
      {requestModal && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center p-6"
          style={{ background: "rgba(0,0,0,0.65)" }}>
          <div className="rv-card p-6 max-w-md w-full" style={{ background: "var(--bg-elevated)" }}>
            {!reqSent ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ ACTION PROTÉGÉE</div>
                    <h2 className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)" }}>DEMANDE D'AUTORISATION</h2>
                  </div>
                  <button onClick={() => setRequestModal(null)} style={{ color: "var(--text-muted)" }}><X size={18} /></button>
                </div>
                <div className="p-3 mb-4" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)", borderRadius: 4 }}>
                  <p className="font-body text-[13px]" style={{ color: "var(--crimson)" }}>
                    Le <strong>{requestModal.label}</strong> est bloqué par le propriétaire de ce document.
                  </p>
                </div>
                <p className="font-body text-[13px] mb-4" style={{ color: "var(--text-secondary)" }}>
                  Envoyez une demande. Le propriétaire vous transmettra un <strong>code d'autorisation</strong> à usage unique que vous saisirez ici.
                </p>
                <form onSubmit={submitAccessRequest} className="space-y-3">
                  <div>
                    <label className="label-tech block mb-2">MOTIF DE LA DEMANDE (optionnel)</label>
                    <textarea value={reqMsg} onChange={(e) => setReqMsg(e.target.value)} rows={3} className="rv-input"
                      placeholder="Ex : J'ai besoin d'archiver ce document pour..." />
                  </div>
                  <button type="submit" disabled={reqBusy} className="btn-primary w-full">
                    <span>{reqBusy ? "ENVOI…" : "◈ ENVOYER LA DEMANDE"}</span>
                  </button>
                  <button type="button" onClick={() => setRequestModal(null)} className="btn-secondary w-full">ANNULER</button>
                </form>
              </>
            ) : (
              <div className="text-center py-4">
                <CheckCircle2 size={40} style={{ color: "var(--emerald)", margin: "0 auto 16px" }} />
                <div className="font-display text-[16px]" style={{ color: "var(--text-primary)" }}>DEMANDE TRANSMISE</div>
                <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  Le propriétaire vous enverra un <strong>code d'autorisation</strong>. Une fois reçu, cliquez sur le bouton ci-dessous pour le saisir.
                </p>
                <button
                  onClick={() => {
                    setRequestModal(null);
                    executeWithCode(requestModal.type);
                  }}
                  className="btn-primary mt-5 w-full"><span>◈ SAISIR MON CODE D'AUTORISATION</span></button>
                <button onClick={() => setRequestModal(null)} className="btn-secondary mt-2 w-full"><span>FERMER</span></button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL SAISIE DU CODE D'AUTORISATION ──────────────────────────────── */}
      {authCodeModal && (
        <div className="fixed inset-0 z-[9997] flex items-center justify-center p-6"
          style={{ background: "rgba(0,0,0,0.75)" }}>
          <div className="rv-card p-6 max-w-sm w-full" style={{ background: "var(--bg-elevated)" }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ AUTORISATION REQUISE</div>
                <h2 className="font-display text-[15px] mt-1" style={{ color: "var(--text-primary)" }}>CODE D'AUTORISATION</h2>
              </div>
              <button onClick={() => setAuthCodeModal(null)} style={{ color: "var(--text-muted)" }}><X size={18} /></button>
            </div>
            <p className="font-body text-[13px] mb-4" style={{ color: "var(--text-secondary)" }}>
              Saisissez le code d'autorisation reçu du propriétaire pour effectuer : <strong>{authCodeModal.label}</strong>.
            </p>
            {authCodeModal.isPending && (
              <div className="mb-3 p-2 font-display text-[11px] uppercase tracking-[0.1em]"
                style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", borderRadius: 4, border: "1px solid var(--border-strong)" }}>
                ◈ Votre demande est en attente d'approbation
              </div>
            )}
            <form onSubmit={verifyAuthCode} className="space-y-3">
              <input
                required
                value={authCodeInput}
                onChange={(e) => { setAuthCodeInput(e.target.value.toUpperCase()); setAuthCodeError(""); }}
                className="rv-input text-center w-full"
                style={{ letterSpacing: "0.4em", fontSize: 18, fontWeight: 700, userSelect: "text", WebkitUserSelect: "text" }}
                placeholder="XXXXXXXX"
                maxLength={12}
                autoComplete="one-time-code"
                autoFocus
              />
              {authCodeError && (
                <div className="p-2 font-display text-[11px] uppercase tracking-[0.1em]"
                  style={{ background: "var(--crimson-bg)", color: "var(--crimson)", borderRadius: 4 }}>
                  ◈ {authCodeError}
                </div>
              )}
              <button type="submit" disabled={authCodeBusy} className="btn-primary w-full">
                <span>{authCodeBusy ? "VÉRIFICATION…" : "◈ VALIDER ET CONTINUER"}</span>
              </button>
              <button type="button" onClick={() => setAuthCodeModal(null)} className="btn-secondary w-full">ANNULER</button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL ACTION APPROUVÉE — geste utilisateur requis pour téléchargement ── */}
      {approvedAction && (
        <div className="fixed inset-0 z-[9996] flex items-center justify-center p-6"
          style={{ background: "rgba(0,0,0,0.75)" }}>
          <div className="rv-card p-6 max-w-sm w-full" style={{ background: "var(--bg-elevated)" }}>
            <div className="text-center mb-5">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full mb-3"
                style={{ background: "var(--emerald-bg)", border: "2px solid var(--emerald)" }}>
                <CheckCircle2 size={24} style={{ color: "var(--emerald)" }} />
              </div>
              <div className="label-tech" style={{ color: "var(--emerald)" }}>◈ CODE VALIDÉ</div>
              <h2 className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)" }}>ACTION AUTORISÉE</h2>
              <p className="font-body text-[13px] mt-2" style={{ color: "var(--text-secondary)" }}>
                Cliquez pour effectuer : <strong>{approvedAction.label}</strong>
              </p>
            </div>
            <button
              onClick={async () => {
                const t = approvedAction.type;
                setApprovedAction(null);
                await executeApprovedAction(t);
              }}
              className="btn-primary w-full"
            >
              <span>◈ {approvedAction.type === "download" ? "TÉLÉCHARGER" : approvedAction.type === "print" ? "IMPRIMER" : "CAPTURER"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="px-6 py-2 flex items-center justify-between font-display text-[10px] uppercase tracking-[0.15em] flex-shrink-0"
        style={{ background: "var(--bg-elevated)", borderTop: "1px solid var(--rv-border)", color: "var(--text-muted)" }}>
        <span>◈ REVONE — PROTECTION ACTIVE</span>
        <span>{[cfg.block_download && "DL RESTREINT", cfg.block_copy && "COPIE RESTREINTE", cfg.block_print && "IMPRESSION RESTREINTE", cfg.block_screenshot && "CAPTURE JOURNALISÉE", cfg.watermark && "WATERMARK"].filter(Boolean).join(" · ")}</span>
      </footer>
    </div>
  );
}

import OfficeViewer from "@/components/revone/OfficeViewer";

// Écran de protection posé de façon SYNCHRONE dans le DOM (sans attendre le rendu React) : le document est masqué
// avant même que la capture ne soit prise. Même design que l'écran « CONTENU MASQUÉ » de la plateforme.
const COVER_MESSAGES = {
  screenshot: "Tentative de capture d'écran détectée",
  copy: "Tentative de copie détectée",
  devtools: "Inspection du code détectée",
  print: "Impression bloquée par le propriétaire",
  armed: "Capture d'écran impossible : ce document est protégé",
  focus: "Capture d'écran impossible : ce document est protégé. Revenez sur cette fenêtre pour poursuivre la lecture.",
};
const NOTIFIED_REASONS = ["screenshot", "copy", "devtools", "print"];
const SHIELD_SVG = '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--gold)"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>';
let coverLocked = false;
let coverRelease = null;
function instantCover(on, { reason = "focus", count = 0, force = false } = {}) {
  let el = document.getElementById("rv-instant-cover");
  if (!el) {
    el = document.createElement("div");
    el.id = "rv-instant-cover";
    el.setAttribute("role", "alert");
    el.className = "flex-col items-center justify-center";
    el.style.cssText = "position:fixed;inset:0;z-index:99998;background:#000;color:#fff;display:none;text-align:center;padding:24px";
    document.body.appendChild(el);
  }
  if (!on) {
    if (coverLocked && !force) return; // une alerte de sécurité reste affichée jusqu'au clic sur « Retourner »
    coverLocked = false; el.style.display = "none"; return;
  }
  const strong = NOTIFIED_REASONS.includes(reason);
  if (coverLocked && !strong) return; // ne jamais remplacer une alerte par un simple message de protection
  if (strong) coverLocked = true;
  const key = `${reason}:${count}`;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.innerHTML = `${SHIELD_SVG}
      <div class="font-display" style="margin-top:24px;font-size:18px;text-transform:uppercase;letter-spacing:.3em">◈ CONTENU MASQUÉ</div>
      <div class="font-body" style="margin-top:12px;font-size:13px;max-width:24rem;color:#999">${COVER_MESSAGES[reason] || COVER_MESSAGES.focus}</div>
      ${strong ? `<div class="font-display" style="margin-top:8px;font-size:11px;text-transform:uppercase;letter-spacing:.15em;color:var(--gold-dim)">PROPRIÉTAIRE NOTIFIÉ · ${count} TENTATIVE${count > 1 ? "S" : ""}</div>
      <button type="button" id="rv-cover-back" class="font-display" style="margin-top:40px;padding:12px 32px;font-size:12px;text-transform:uppercase;letter-spacing:.2em;color:var(--gold);border:1px solid var(--gold);border-radius:3px;background:transparent;cursor:pointer">◈ RETOURNER AU DOCUMENT</button>` : ""}`;
    el.querySelector("#rv-cover-back")?.addEventListener("click", () => { coverRelease?.(); instantCover(false, { force: true }); });
  }
  el.style.pointerEvents = strong ? "auto" : "none";
  el.style.display = "flex";
}

function TextViewer({ fileUrl, ext }) {
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(fileUrl)
      .then((r) => r.text())
      .then((t) => { setContent(t); setLoading(false); })
      .catch(() => { setContent("Impossible de charger le contenu du fichier."); setLoading(false); });
  }, [fileUrl]);

  if (loading) return (
    <div className="flex items-center justify-center" style={{ height: "calc(100vh - 112px)", background: "#fff" }}>
      <Loader2 size={24} className="animate-spin" style={{ color: "var(--gold)" }} />
    </div>
  );

  const isDark = ["json","xml","html","css","js","ts","py","java","c","cpp","sh"].includes(ext);

  return (
    <div className="w-full overflow-auto" style={{ height: "calc(100vh - 112px)", background: isDark ? "#1a1a1a" : "#fff" }}>
      <pre className="p-6 whitespace-pre-wrap font-mono text-[13px] leading-relaxed"
        style={{ color: isDark ? "#e8e8e8" : "var(--text-primary)", userSelect: "none", WebkitUserSelect: "none" }}>
        {content}
      </pre>
    </div>
  );
}

function ToolBtn({ children, onClick, title, isBlocked }) {
  return (
    <button onClick={onClick} title={title}
      className="inline-flex items-center justify-center w-8 h-8 rounded transition-colors"
      style={{ background: "var(--bg-base)", border: `1px solid ${isBlocked ? "var(--crimson)" : "var(--rv-border)"}`, color: isBlocked ? "var(--crimson)" : "var(--text-primary)" }}>
      {children}
    </button>
  );
}

function Centered({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg-base)" }}>
      <div className="flex flex-col items-center w-full">{children}</div>
    </div>
  );
}

function FormCard({ icon, label, title, subtitle, children }) {
  return (
    <div className="rv-card p-8 max-w-md w-full">
      <div className="text-center mb-6">
        <div className="flex justify-center">{icon}</div>
        <div className="mt-3 label-tech">{label}</div>
        <h1 className="mt-2 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{title}</h1>
        <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{subtitle}</p>
      </div>
      {children}
    </div>
  );
}