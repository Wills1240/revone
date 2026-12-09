// Journal applicatif structuré : JSON sur une ligne en production (exploitable par tout collecteur),
// lisible en développement. Les champs sensibles sont masqués avant écriture.
import { config } from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[config.logLevel] ?? LEVELS.info;
const SENSITIVE = /pass|secret|token|authorization|cookie|code_hash|otp|grant|api_key|apikey/i;

function redact(value, depth = 0) {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Error) return { name: value.name, message: value.message, code: value.code, stack: config.isProd ? undefined : value.stack };
  if (depth > 4) return '[...]';
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) out[k] = SENSITIVE.test(k) ? '[masqué]' : redact(v, depth + 1);
  return out;
}

function write(level, msg, fields) {
  if (LEVELS[level] < threshold) return;
  const safe = fields ? redact(fields) : undefined;
  const stream = LEVELS[level] >= LEVELS.warn ? process.stderr : process.stdout;
  if (config.isProd) {
    stream.write(`${JSON.stringify({ ts: new Date().toISOString(), level, msg, ...safe })}\n`);
    return;
  }
  const time = new Date().toISOString().slice(11, 19);
  const extra = safe ? Object.entries(safe).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ') : '';
  stream.write(`${time} ${level.toUpperCase().padEnd(5)} ${msg}${extra ? `  ${extra}` : ''}\n`);
}

export const log = {
  debug: (msg, fields) => write('debug', msg, fields),
  info: (msg, fields) => write('info', msg, fields),
  warn: (msg, fields) => write('warn', msg, fields),
  error: (msg, fields) => write('error', msg, fields),
};
