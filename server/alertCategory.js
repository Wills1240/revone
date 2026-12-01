// Classification des alertes : « incident » (sécurité / fraude / tentative bloquée) ou « notification » (vie du compte).
// Doit rester identique à src/lib/alertTypes.js (côté interface).
export const INCIDENT_TYPES = new Set([
  'screenshot_attempt', 'copy_attempt', 'print_attempt', 'download_attempt', 'devtools_open',
  'code_invalid', 'unauthorized_attempt', 'geo_violation', 'access_denied_email', 'access_denied',
]);
export const NOTIFICATION_GROUPS = {
  request: ['access_request', 'access_approved', 'access_rejected'],
  collaboration: ['collaboration_invite', 'collaboration_received', 'collaboration_accepted', 'collaborator_protection'],
  authorization: ['download_authorized', 'print_authorized', 'screenshot_authorized'],
  activity: ['view'],
};
export function alertMeta(type, severity) {
  const t = String(type || '');
  if (INCIDENT_TYPES.has(t) || t.endsWith('_attempt') || severity === 'critical') return { category: 'incident', group: 'incident' };
  for (const [group, types] of Object.entries(NOTIFICATION_GROUPS)) if (types.includes(t)) return { category: 'notification', group };
  return { category: 'notification', group: 'system' };
}
