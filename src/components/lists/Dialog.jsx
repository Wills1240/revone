// Adaptateur vers la fenêtre modale commune (components/revone/Modal) pour les fenêtres des pages de listes.
// Modal fournit le portail, l'en-tête, le bouton fermer, le fond, Échap, le piège à focus, le verrouillage du
// défilement et le repli animé. Cet adaptateur ajoute :
//  - le mode autonome : sans « open », la fenêtre joue elle-même son repli puis appelle onClose (parent qui la
//    démonte aussitôt, comme Files.jsx pour CollaboratorDetails) ;
//  - la priorité aux confirmations : quand confirmAction est ouverte par-dessus, Échap ne ferme qu'elle.
import { useCallback, useRef, useState } from "react";
import Modal from "@/components/revone/Modal";
import { CLOSE_MS } from "./usePresence";

const confirmOnTop = () => document.querySelectorAll('[aria-modal="true"]').length > 1;

export default function Dialog({ open, onClose, title, eyebrow, description, tone = "default", size = "md", busy = false, footer, initialFocus, children }) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const controlled = open !== undefined;

  const handleClose = useCallback(() => {
    if (confirmOnTop()) return;
    if (controlled) { onCloseRef.current?.(); return; }
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => onCloseRef.current?.(), CLOSE_MS);
  }, [controlled]);

  return (
    <Modal open={(controlled ? open : true) && !closing} onClose={handleClose} title={title} eyebrow={eyebrow} description={description}
      tone={tone === "danger" ? "danger" : "default"} size={size} busy={busy} footer={footer} initialFocus={initialFocus}>
      {children}
    </Modal>
  );
}
