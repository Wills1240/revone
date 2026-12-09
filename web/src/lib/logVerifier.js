/**
 * Vérification de l'intégrité de la chaîne de hash des TrackingEvents.
 *
 * Chaque événement contient:
 *   prev_hash        : hash de l'événement précédent (ou "GENESIS" pour le premier)
 *   event_hash       : SHA-256(prev_hash | chain_seq | event_type | link_id | server_timestamp)
 *   chain_seq        : numéro de séquence (1, 2, 3, etc.)
 *   server_timestamp : horodatage serveur (ISO 8601)
 *
 * La vérification détecte:
 *   - Événements modifiés a posteriori (hash recalculé différent du hash stocké)
 *   - Chaîne brisée (prev_hash différent de l'event_hash du précédent)
 *   - Séquence manquante (saut dans chain_seq)
 *   - Événements antérieurs au chaînage (pre-hardening, non vérifiables)
 *
 * Usage:
 *   const verification = await verifyEventChain(events);
 *   const report = formatVerificationReport(verification);
 */

async function sha256(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyEventChain(events) {
  const sorted = [...events].sort(
    (a, b) => (a.chain_seq || 0) - (b.chain_seq || 0)
  );

  const results = {
    total: sorted.length,
    verified: 0,
    tampered: 0,
    broken_chain: 0,
    missing_sequence: 0,
    pre_hardening: 0,
    integrity: true,
    details: [],
  };

  let expectedPrevHash = "GENESIS";
  let expectedSeq = 1;

  for (const event of sorted) {
    if (!event.event_hash || !event.chain_seq) {
      results.pre_hardening++;
      results.details.push({
        id: event.id,
        status: "pre-hardening",
        message: "Événement antérieur au système de chaînage (non vérifiable)",
      });
      continue;
    }

    const hashPayload = [
      event.prev_hash,
      event.chain_seq,
      event.event_type,
      event.link_id,
      event.server_timestamp,
    ].join("|");
    const computedHash = await sha256(hashPayload);

    if (computedHash !== event.event_hash) {
      results.tampered++;
      results.integrity = false;
      results.details.push({
        id: event.id,
        status: "tampered",
        chain_seq: event.chain_seq,
        message: "Hash recalculé différent du hash stocké : contenu potentiellement modifié",
      });
      expectedPrevHash = event.event_hash;
      expectedSeq = event.chain_seq + 1;
      continue;
    }

    if (event.prev_hash !== expectedPrevHash) {
      results.broken_chain++;
      results.integrity = false;
      results.details.push({
        id: event.id,
        status: "broken_chain",
        chain_seq: event.chain_seq,
        message: "prev_hash différent du hash attendu : chaîne brisée (événement manquant ou inséré)",
        expected_prev: expectedPrevHash,
        actual_prev: event.prev_hash,
      });
    }

    if (event.chain_seq !== expectedSeq) {
      results.missing_sequence++;
      results.details.push({
        id: event.id,
        status: "gap",
        chain_seq: event.chain_seq,
        message: `Séquence attendue: ${expectedSeq}, actuelle: ${event.chain_seq}`,
      });
    }

    results.verified++;
    expectedPrevHash = event.event_hash;
    expectedSeq = event.chain_seq + 1;
  }

  return results;
}

export function formatVerificationReport(verification) {
  const lines = [];
  lines.push("===============================================");
  lines.push("  RAPPORT D'INTÉGRITÉ DE LA CHAÎNE CRYPTOGRAPHIQUE");
  lines.push("===============================================");
  lines.push("");
  lines.push(`Total d'événements : ${verification.total}`);
  lines.push(`Vérifiés           : ${verification.verified}`);
  lines.push(`Intégrité          : ${verification.integrity ? "INTACTE" : "COMPROMISE"}`);
  lines.push(`Modifiés (tampered): ${verification.tampered}`);
  lines.push(`Chaîne brisée      : ${verification.broken_chain}`);
  lines.push(`Séquence manquante : ${verification.missing_sequence}`);
  lines.push(`Antérieurs chaînage: ${verification.pre_hardening}`);
  lines.push("");

  if (!verification.integrity && verification.details.length > 0) {
    lines.push("ANOMALIES DÉTECTÉES");
    for (const d of verification.details.filter(
      (x) => x.status !== "pre-hardening"
    )) {
      lines.push(`  [${d.status.toUpperCase()}] Seq ${d.chain_seq || "?"} : ${d.message}`);
    }
  }

  return lines.join("\n");
}