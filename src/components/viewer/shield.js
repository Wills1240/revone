import { tr } from "@/i18n";
// Écran de protection posé de façon SYNCHRONE dans le DOM (sans attendre le rendu React) : le document est masqué
// avant même qu'une capture ne soit prise. L'apparition est instantanée ; seul le contenu de l'écran est animé.
const COVER_MESSAGES = {
  screenshot: tr("Tentative de capture d'écran détectée"),
  copy: tr("Tentative de copie détectée"),
  devtools: tr("Inspection du code détectée"),
  print: tr("Impression bloquée par le propriétaire"),
  armed: tr("Capture d'écran impossible : ce document est protégé"),
  focus: tr("Capture d'écran impossible : ce document est protégé. Revenez sur cette fenêtre pour poursuivre la lecture."),
};
const NOTIFIED_REASONS = ["screenshot", "copy", "devtools", "print"];
const SYMBOL = '<svg width="64" height="64" viewBox="0 0 100 100" aria-hidden="true"><path fill="#C9A84C" fill-rule="evenodd" d="M50 7L93 50L50 93L7 50ZM50 19L81 50L50 81L19 50ZM50 31L69 50L50 69L31 50Z"/></svg>';
const STYLE_ID = "rv-cover-style";
const STYLE = `
#rv-instant-cover{position:fixed;inset:0;z-index:99998;background:#050505;color:#EDEBE6;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px}
#rv-instant-cover .rv-c-sym{animation:rvCoverPulse 2.4s ease-in-out infinite}
#rv-instant-cover .rv-c-in{animation:rvCoverIn .45s cubic-bezier(.22,1,.36,1) both}
#rv-instant-cover .rv-c-line{width:120px;height:1px;margin:22px auto 0;background:linear-gradient(90deg,transparent,#C9A84C,transparent)}
#rv-instant-cover button:focus-visible{outline:2px solid #C9A84C;outline-offset:3px}
@keyframes rvCoverPulse{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(1.06);opacity:1}}
@keyframes rvCoverIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#rv-instant-cover .rv-c-sym,#rv-instant-cover .rv-c-in{animation:none}}`;

let coverLocked = false;
let coverRelease = null;
export function setCoverRelease(fn) { coverRelease = fn; }

export function instantCover(on, { reason = "focus", count = 0, force = false } = {}) {
  let el = document.getElementById("rv-instant-cover");
  if (!el) {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement("style"); st.id = STYLE_ID; st.textContent = STYLE; document.head.appendChild(st);
    }
    el = document.createElement("div");
    el.id = "rv-instant-cover";
    el.setAttribute("role", "alert");
    el.setAttribute("aria-live", "assertive");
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
    const message = COVER_MESSAGES[reason] || COVER_MESSAGES.focus;
    el.innerHTML = `<div class="rv-c-sym">${SYMBOL}</div>
      <div class="rv-c-in" style="margin-top:26px;font-family:var(--font-display);font-size:18px;text-transform:uppercase;letter-spacing:.3em">CONTENU MASQUÉ</div>
      <div class="rv-c-line"></div>
      <div class="rv-c-in" style="margin-top:18px;font-family:var(--font-body);font-size:14px;max-width:26rem;color:#B9B5AD;animation-delay:.06s">${message}</div>
      ${strong ? `<div class="rv-c-in" style="margin-top:10px;font-family:var(--font-display);font-size:11px;text-transform:uppercase;letter-spacing:.15em;color:#C9A84C;animation-delay:.12s">PROPRIÉTAIRE NOTIFIÉ, ${count} TENTATIVE${count > 1 ? "S" : ""}</div>
      <button type="button" id="rv-cover-back" class="rv-c-in" style="margin-top:40px;padding:12px 32px;font-family:var(--font-display);font-size:12px;text-transform:uppercase;letter-spacing:.2em;color:#C9A84C;border:0;border-radius:10px;background:rgba(201,168,76,0.14);cursor:pointer;animation-delay:.18s">RETOURNER AU DOCUMENT</button>` : ""}`;
    el.querySelector("#rv-cover-back")?.addEventListener("click", () => { coverRelease?.(); instantCover(false, { force: true }); });
  }
  el.style.pointerEvents = strong ? "auto" : "none";
  el.style.display = "flex";
  if (strong) setTimeout(() => el.querySelector("#rv-cover-back")?.focus(), 50);
}
