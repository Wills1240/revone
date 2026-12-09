import { LOCALE, LANG, tr } from "@/i18n";
// Formatage partagé (français) : tailles, dates, durées relatives.
export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  const fr = LANG === 'fr';
  if (n < 1024) return `${n} ${fr ? 'o' : 'B'}`;
  const units = fr ? ['Ko', 'Mo', 'Go', 'To'] : ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024; let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString(LOCALE, { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`;
}

export function formatDateTime(value, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(LOCALE, opts);
}

const RTF = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' }) : null;
export function relativeTime(value, now = Date.now()) {
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.round((t - now) / 1000);
  const abs = Math.abs(s);
  if (!RTF) return formatDateTime(value);
  if (abs < 45) return tr("à l'instant");
  if (abs < 3600) return RTF.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return RTF.format(Math.round(s / 3600), 'hour');
  if (abs < 7 * 86400) return RTF.format(Math.round(s / 86400), 'day');
  return formatDateTime(value, { dateStyle: 'medium' });
}

// Échappement HTML (rapports générés, contenus insérés dans du balisage)
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
