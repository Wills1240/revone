// Rapport de traçabilité certifié (PDF) : document, empreinte du contenu, intégrité de chaque chaîne de journal
// (vérifiée par le serveur), ancrage externe et journal complet des événements. Généré dans le navigateur.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const GOLD = rgb(0.788, 0.659, 0.298);
const INK = rgb(0.102, 0.102, 0.102);
const MUTED = rgb(0.42, 0.4, 0.37);
const LINE = rgb(0.87, 0.85, 0.8);
const PANEL = rgb(0.957, 0.945, 0.918);
const RED = rgb(0.69, 0.2, 0.14);
const GREEN = rgb(0.1, 0.41, 0.23);
const A4 = [595.28, 841.89];
const M = 48;

export const EVENT_LABELS = {
  view: "Consultation", code_invalid: "Code incorrect", unauthorized_attempt: "Personne non reconnue", geo_violation: "Pays non autorisé",
  print_attempt: "Tentative d'impression", copy_attempt: "Tentative de copie", download_attempt: "Tentative de téléchargement",
  screenshot_attempt: "Tentative de capture", context_menu_attempt: "Clic droit bloqué", drag_attempt: "Glisser-déposer bloqué", access_denied: "Ouverture refusée",
  devtools_open: "Outils développeur", download: "Téléchargement autorisé", print: "Impression autorisée",
  screenshot: "Capture autorisée", download_authorized: "Autorisation : téléchargement", print_authorized: "Autorisation : impression",
  screenshot_authorized: "Autorisation : capture",
};

// Les polices standard du PDF ne couvrent que le jeu WinAnsi : les autres caractères sont remplacés.
const WIN_EXTRA = new Set([..."\u20ac\u201a\u0192\u201e\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u02dc\u2122\u0161\u203a\u0153\u017e\u0178"]);
const plain = (s) => String(s ?? "").replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/\u2022/g, "*");
const safe = (s) => [...plain(s)].map((ch) => {
  const c = ch.codePointAt(0);
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_EXTRA.has(ch) ? ch : c === 0x0a ? " " : "";
}).join("");
const fmtDate = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? "" : `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 19)} UTC`; };
const short = (h, n = 16) => (h ? String(h).slice(0, n) : "");

export async function buildTraceReport({ file, links, events, verifications, author, appVersion }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(safe(`REVONE, rapport de traçabilité : ${file.display_name}`));
  pdf.setAuthor(safe(author || "REVONE"));
  pdf.setCreator("REVONE"); pdf.setProducer("REVONE");
  pdf.setSubject("Rapport de traçabilité certifié");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);
  const pages = [];
  let page; let y;

  const text = (t, x, yy, { f = font, size = 9.5, color = INK, maxWidth } = {}) => {
    let s = safe(t);
    if (maxWidth) while (s.length > 3 && f.widthOfTextAtSize(s, size) > maxWidth) s = `${s.replace(/\.\.\.$/, "").slice(0, -1)}...`;
    page.drawText(s, { x, y: yy, size, font: f, color });
  };
  const wrap = (t, f, size, width) => {
    const words = safe(t).split(/\s+/); const lines = []; let cur = "";
    for (const w of words) { const nxt = cur ? `${cur} ${w}` : w; if (f.widthOfTextAtSize(nxt, size) > width && cur) { lines.push(cur); cur = w; } else cur = nxt; }
    if (cur) lines.push(cur);
    return lines;
  };
  const diamond = (cx, cy, r, color) => page.drawSvgPath(`M 0 ${-r} L ${r} 0 L 0 ${r} L ${-r} 0 Z`, { x: cx, y: cy, color });
  const newPage = () => {
    page = pdf.addPage(A4); pages.push(page);
    // Bandeau
    page.drawRectangle({ x: 0, y: A4[1] - 56, width: A4[0], height: 56, color: INK });
    page.drawRectangle({ x: 0, y: A4[1] - 58, width: A4[0], height: 2, color: GOLD });
    diamond(M + 7, A4[1] - 28, 7, GOLD); diamond(M + 7, A4[1] - 28, 3.2, INK);
    text("REVONE", M + 22, A4[1] - 32, { f: bold, size: 13, color: rgb(0.97, 0.97, 0.96) });
    text("RAPPORT DE TRAÇABILITÉ CERTIFIÉ", A4[0] - M - bold.widthOfTextAtSize("RAPPORT DE TRAÇABILITÉ CERTIFIÉ", 8.5), A4[1] - 31, { f: bold, size: 8.5, color: GOLD });
    y = A4[1] - 92;
  };
  const ensure = (h) => { if (y - h < 70) newPage(); };
  const heading = (t) => {
    ensure(40);
    diamond(M + 4, y + 3.5, 4, GOLD);
    text(t.toUpperCase(), M + 14, y, { f: bold, size: 10.5 });
    y -= 8; page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.6, color: LINE }); y -= 16;
  };
  const kv = (k, v, { color = INK, f = font } = {}) => {
    const size = f === mono ? 8.5 : 9.5; // une empreinte SHA-256 complète tient sur une ligne en 8,5 pt
    const lines = wrap(v || "Non renseigné", f, size, A4[0] - 2 * M - 150);
    ensure(14 * lines.length + 2);
    text(k, M, y, { size: 8.5, color: MUTED });
    lines.forEach((l, i) => text(l, M + 150, y - i * 13, { f, color, size }));
    y -= 13 * lines.length + 3;
  };

  newPage();
  // Titre
  text("Rapport de traçabilité", M, y, { f: bold, size: 20 }); y -= 24;
  wrap(file.display_name, font, 13, A4[0] - 2 * M).forEach((l) => { text(l, M, y, { size: 13, color: MUTED }); y -= 17; });
  y -= 8;

  const totalViews = events.filter((e) => e.event_type === "view").length;
  const blocked = events.filter((e) => e.action_blocked).length;
  const allOk = verifications.every((v) => v?.ok);
  // Synthèse en encadré
  const boxH = 64;
  page.drawRectangle({ x: M, y: y - boxH, width: A4[0] - 2 * M, height: boxH, color: PANEL, borderColor: LINE, borderWidth: 0.6 });
  page.drawRectangle({ x: M, y: y - boxH, width: 3, height: boxH, color: allOk ? GOLD : RED });
  const cols = [[String(links.length), "LIENS PROTÉGÉS"], [String(totalViews), "CONSULTATIONS"], [String(blocked), "ACTIONS BLOQUÉES"], [allOk ? "INTÈGRE" : "ALTÉRÉ", "JOURNAL"]];
  const cw = (A4[0] - 2 * M) / 4;
  cols.forEach(([v, l], i) => {
    text(v, M + 16 + i * cw, y - 30, { f: bold, size: 16, color: i === 3 ? (allOk ? GREEN : RED) : INK });
    text(l, M + 16 + i * cw, y - 46, { size: 7.5, color: MUTED });
  });
  y -= boxH + 24;

  heading("Document");
  kv("Nom", file.display_name);
  kv("Nom d'origine", file.original_name);
  kv("Taille", file.size_bytes ? `${Number(file.size_bytes).toLocaleString("fr-FR")} octets` : "");
  kv("Empreinte SHA-256", file.content_sha256 || "Non disponible (document importé avant la version 1.1)", { f: file.content_sha256 ? mono : font });
  kv("Ajouté le", fmtDate(file.created_date));
  y -= 6;
  heading("Émission du rapport");
  kv("Généré le", fmtDate(new Date()));
  kv("Par", author);
  kv("Application", `REVONE ${appVersion || ""}`.trim());
  kv("Méthode", "Chaque événement est horodaté par le serveur et chaîné par empreinte SHA-256 (version 2 : date, IP, lieu, appareil, session et consentement inclus). La vérification ci-dessous a été recalculée par le serveur au moment de l'émission.");
  y -= 6;

  links.forEach((link, idx) => {
    const v = verifications[idx] || {};
    const linkEvents = events.filter((e) => e.link_id === link.id).sort((a, b) => (a.chain_seq || 0) - (b.chain_seq || 0));
    heading(`Lien protégé ${idx + 1} sur ${links.length}`);
    kv("Destinataire", link.config?.recipient_email || "Tout détenteur du lien et du code");
    kv("Créé le", fmtDate(link.created_date));
    kv("Statut", link.is_revoked ? "Révoqué" : link.expires_at && new Date(link.expires_at) < new Date() ? "Expiré" : "Actif");
    kv("Expiration", link.expires_at ? fmtDate(link.expires_at) : "Aucune");
    kv("Consultations", `${link.view_count || 0}${link.config?.max_views ? ` sur ${link.config.max_views} autorisées` : ""}`);
    const rules = [link.config?.block_download && "téléchargement", link.config?.block_print && "impression", link.config?.block_copy && "copie", link.config?.block_screenshot && "capture"].filter(Boolean);
    kv("Restrictions", rules.length ? `${rules.join(", ")} restreints${link.config?.watermark ? ", filigrane nominatif" : ""}` : "Aucune");
    kv("Intégrité du journal", v.ok ? `Intègre : ${v.count} événement(s) vérifié(s)` : `ALTÉRÉ à l'événement ${v.broken_at} : ${v.reason || "raison inconnue"}`, { color: v.ok ? GREEN : RED, f: bold });
    if (v.head) kv("Empreinte de tête", v.head, { f: mono });
    kv("Ancrage externe", v.anchored ? `Ancrage n° ${v.anchored.anchor_id} du ${fmtDate(v.anchored.anchored_at)}, empreinte ${short(v.anchored.digest, 24)}` : "Pas encore ancré (ancrage périodique)");
    y -= 4;
    // Tableau des événements
    const head = ["N°", "DATE (UTC)", "ÉVÉNEMENT", "LECTEUR / IP", "LIEU"];
    const xs = [M, M + 26, M + 128, M + 262, M + 392];
    const widths = [24, 100, 130, 126, A4[0] - M - (M + 392)];
    const drawHead = () => {
      ensure(30);
      page.drawRectangle({ x: M, y: y - 5, width: A4[0] - 2 * M, height: 17, color: INK });
      head.forEach((h, i) => text(h, xs[i] + 4, y, { f: bold, size: 7, color: GOLD }));
      y -= 18;
    };
    if (!linkEvents.length) { kv("Événements", "Aucun événement enregistré."); return; }
    drawHead();
    linkEvents.forEach((e, i) => {
      if (y < 90) { newPage(); drawHead(); }
      if (i % 2 === 0) page.drawRectangle({ x: M, y: y - 4, width: A4[0] - 2 * M, height: 14, color: PANEL });
      const who = [e.ip_address].filter(Boolean).join(" ");
      const parts = [e.neighborhood, e.commune, e.city, e.country].filter(Boolean);
      const place = parts.filter((p, k) => parts.findIndex((q) => String(q).toLowerCase() === String(p).toLowerCase()) === k).join(", ") + (e.geo_source === "gps" ? (e.geo_accuracy_m ? ` (GPS, ${Math.round(e.geo_accuracy_m)} m)` : " (GPS)") : e.geo_source === "ip" ? " (IP)" : "");
      const color = e.action_blocked ? RED : INK;
      text(String(e.chain_seq ?? i + 1), xs[0] + 4, y, { size: 7.5, color: MUTED });
      text(fmtDate(e.server_timestamp || e.created_date).replace(" UTC", ""), xs[1] + 4, y, { size: 7.5, maxWidth: widths[1] - 6 });
      text(`${EVENT_LABELS[e.event_type] || e.event_type}${e.action_blocked ? " (bloqué)" : ""}`, xs[2] + 4, y, { size: 7.5, color, maxWidth: widths[2] - 6 });
      text(who, xs[3] + 4, y, { size: 7.5, maxWidth: widths[3] - 6 });
      text(place, xs[4] + 4, y, { size: 7.5, maxWidth: widths[4] - 6 });
      y -= 14;
    });
    y -= 10;
  });

  // Pied de page numéroté
  pages.forEach((p, i) => {
    page = p;
    p.drawLine({ start: { x: M, y: 46 }, end: { x: A4[0] - M, y: 46 }, thickness: 0.6, color: LINE });
    text("REVONE, rapport de traçabilité certifié. Revone est une startup du portefeuille de Colium Studio.", M, 32, { size: 7, color: MUTED });
    const n = `${i + 1} / ${pages.length}`;
    text(n, A4[0] - M - font.widthOfTextAtSize(n, 7.5), 32, { size: 7.5, color: MUTED });
  });
  return pdf.save();
}
