// Protections du lecteur : masquage immédiat et signalement des captures, impressions, copies, glisser-déposer,
// perte de focus et changements d'onglet. Actif uniquement pendant la lecture d'un document.
import { useEffect } from "react";
import { instantCover } from "@/components/viewer/shield";
import { tr } from "@/i18n";

export function useViewerProtections({ stage, link, activateShield, logEvent, triggerActionBlocked, printUnlockedRef, shieldLockRef, armedRef }) {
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
    // Précaution (sans signalement) : Win/Cmd + Maj/Alt enfoncés, le document est masqué tout de suite, avant la 3ᵉ touche.
    // Relâché automatiquement si aucune capture ne suit.
    const armPreventive = (suspect = true) => {
      if (suspect) comboArmedAt = Date.now();
      armedRef.current = true;
      instantCover(true, { reason: tr("armed") });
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

      // Impression
      if (cfg.block_print && ctrl && k === "p") {
        e.preventDefault(); e.stopPropagation();
        triggerActionBlocked("print");
        return;
      }

      // Copie / Couper / Tout sélectionner (sauf dans les champs de saisie)
      if (cfg.block_copy && ctrl && (k === "c" || k === "x" || k === "a") && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault(); e.stopPropagation();
        wipeClipboard();
        triggerActionBlocked("copy");
        return;
      }

      // Téléchargement / Source
      if (cfg.block_download && ctrl && (k === "s" || k === "u")) {
        e.preventDefault(); e.stopPropagation();
        triggerActionBlocked("download");
        return;
      }

      // DevTools
      if (cfg.block_devtools !== false && (k === "f12" || (ctrl && shift && (k === "i" || k === "j" || k === "c")))) {
        e.preventDefault(); e.stopPropagation();
        activateShield("devtools");
        logEvent("devtools_open");
        return;
      }

      // Capture d'écran : uniquement des combinaisons de touches RÉELLEMENT dédiées à la capture
      if (cfg.block_screenshot) {
        const key = e.key || "";
        const metaDown = e.metaKey;
        const shiftDown = e.shiftKey;
        const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
        const isWin = /Win/i.test(navigator.userAgent);
        const confirmed =
          k === "printscreen" || key === "PrintScreen" ||                          // PrtSc, Alt+PrtSc, Win+PrtSc, Ctrl+PrtSc, etc.
          (e.metaKey && shiftDown && ["s", "3", "4", "5"].includes(k)) ||          // Win+Shift+S (Outil Capture), Cmd+Shift+3/4/5 (macOS)
          (isWin && e.metaKey && k === "g") ||                                     // Barre de jeu Xbox (capture / enregistrement)
          (isWin && e.metaKey && e.altKey && (k === "r" || k === "printscreen")) ||// Enregistrement / capture de la barre de jeu
          (e.ctrlKey && shiftDown && k === "s" && /Firefox|Edg\//i.test(navigator.userAgent)) || // capture de page : Firefox, Edge
          (e.ctrlKey && shiftDown && k === "5" && /OPR\//i.test(navigator.userAgent)) ||      // « Snapshot » d'Opera
          (e.metaKey && e.ctrlKey && shiftDown && ["3", "4", "5"].includes(k)) ||            // macOS : capture vers le presse-papiers
          (e.shiftKey && !e.metaKey && k === "printscreen") || (e.ctrlKey && e.shiftKey && k === "printscreen") || // Greenshot, ShareX, Lightshot, Spectacle, etc.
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
        logEvent("context_menu_attempt");
      }
    };

    const onDrag = (e) => {
      if (cfg.block_download || cfg.block_copy) {
        e.preventDefault(); e.stopPropagation();
        logEvent("drag_attempt");
      }
    };

    // Perte de focus / changement de fenêtre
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
    // Alt+Tab, etc.), le document est masqué sans aucune alerte ; il réapparaît dès le retour. Un outil de capture
    // ouvert depuis son propre bouton prend forcément le focus : il ne voit alors que du noir.
    // document.hasFocus() reste vrai quand le focus est dans le PDF/iframe : pas de faux masquage.
    let unfocused = false;
    const checkFocus = () => {
      const lost = document.hidden || !document.hasFocus();
      if (lost && !unfocused) { unfocused = true; instantCover(true, { reason: tr("focus") }); }
      else if (!lost && unfocused) { unfocused = false; if (!shieldLockRef.current && !armedRef.current) instantCover(false); }
    };
    const onBlur = () => { afterFocusLoss(); setTimeout(checkFocus, 0); };
    const onFocus = () => checkFocus();
    const onVisibilityChange = () => { if (document.hidden) afterFocusLoss(); checkFocus(); };
    const focusTimer = setInterval(checkFocus, 120); // filet de sécurité si un événement blur est manqué
    window.addEventListener("focus", onFocus);

    // Impression par le menu du navigateur (sans Ctrl+P) : signalée aussi
    const onBeforePrint = () => { if (cfg.block_print && !printUnlockedRef.current) { shieldLockRef.current = true; instantCover(true, { reason: tr("print"), count: ++shieldCountRef.current }); logEvent("print_attempt"); } };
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
    // Les fonctions de signalement changent à chaque rendu : l'abonnement ne doit se refaire que si la lecture change
  }, [stage, link, activateShield]);
}
