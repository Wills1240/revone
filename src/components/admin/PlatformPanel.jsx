import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { formatBytes, formatDateTime } from "@/lib/format";
import { ErrorState, Skeleton } from "@/components/revone/PageState";
import { confirmAction } from "@/lib/confirmDialog";
import { Server, HardDrive, Anchor, ShieldCheck, ShieldAlert, Archive, Loader2, RefreshCw, Radio, Mail, Clock, Database } from "lucide-react";

const fmtUptime = (s) => { const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60); return d ? `${d} j ${h} h` : h ? `${h} h ${m} min` : `${m} min`; };

// État de la plateforme, ancrage externe du journal et sauvegardes chiffrées.
export default function PlatformPanel() {
  const [status, setStatus] = useState(null);
  const [anchors, setAnchors] = useState(null);
  const [backups, setBackups] = useState(null);
  const [error, setError] = useState(null);
  const [verify, setVerify] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, a, b] = await Promise.all([db.admin.status(), db.admin.anchors(), db.admin.backups()]);
      setStatus(s); setAnchors(a); setBackups(b); setError(null);
    } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function anchorNow() {
    setBusy("anchor");
    try { const r = await db.admin.createAnchor(); toast.success(r.created ? `Ancrage n° ${r.anchor.id} créé et publié` : "Aucun nouvel événement à ancrer"); await load(); }
    catch (e) { toast.error(e.message); }
    setBusy(null);
  }
  async function verifyAnchors() {
    setBusy("verify");
    try { setVerify(await db.admin.verifyAnchors()); } catch (e) { toast.error(e.message); }
    setBusy(null);
  }
  async function backupNow() {
    const ok = await confirmAction({ title: "LANCER UNE SAUVEGARDE", message: "Une archive chiffrée complète (base, fichiers, secret applicatif) va être créée.", detail: "L'opération peut prendre plusieurs minutes si les fichiers sont volumineux.", confirmLabel: "SAUVEGARDER" });
    if (!ok) return;
    setBusy("backup");
    try { const r = await db.admin.runBackup(); toast.success(`Sauvegarde créée : ${r.file} (${formatBytes(r.size)})`); await load(); }
    catch (e) { toast.error(e.message); }
    setBusy(null);
  }

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!status) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-28 w-full" /><Skeleton className="h-48 w-full" /></div>;

  const diskLow = status.disk_free_bytes !== null && status.disk_free_bytes < status.disk_reserve_bytes * 2;
  const targets = anchors?.targets || {};
  const targetList = [targets.file && "fichier externe", targets.webhook && "webhook", targets.email && "e-mail"].filter(Boolean);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile icon={Server} label="VERSION" value={status.version} sub={`Schéma ${status.schema}, ${status.env === "production" ? "production" : "développement"}`} />
        <Tile icon={Clock} label="EN SERVICE DEPUIS" value={fmtUptime(status.uptime_s)} sub={`Node ${status.node}, ${status.memory_mb} Mo`} />
        <Tile icon={HardDrive} label="DISQUE LIBRE" value={status.disk_free_bytes === null ? "Inconnu" : formatBytes(status.disk_free_bytes)} sub={`Réserve : ${formatBytes(status.disk_reserve_bytes)}`} tone={diskLow ? "crimson" : undefined} />
        <Tile icon={Database} label="FICHIERS STOCKÉS" value={formatBytes(status.storage?.bytes || 0)} sub={`${status.storage?.files || 0} fichier(s), chiffrés`} />
        <Tile icon={Radio} label="TEMPS RÉEL" value={`${status.realtime?.connections || 0}`} sub={`connexion(s), ${status.realtime?.users || 0} utilisateur(s)`} />
        <Tile icon={Mail} label="E-MAILS" value={status.mailer === "smtp" ? "SMTP" : "CONSOLE"} sub={status.mailer === "smtp" ? "Envoi réel" : "Aucun envoi réel"} tone={status.mailer === "smtp" ? undefined : "amber"} />
        <Tile icon={ShieldCheck} label="MFA ADMIN" value={status.admin_mfa_required ? "OBLIGATOIRE" : "FACULTATIVE"} sub={status.admin_mfa_required ? "Production" : "Développement"} />
        <Tile icon={Archive} label="SAUVEGARDES" value={status.backup?.configured ? "ACTIVES" : "INACTIVES"} sub={status.backup?.configured ? (status.backup.schedule_hour_utc !== null ? `Chaque jour à ${status.backup.schedule_hour_utc} h UTC` : "Manuelles") : "BACKUP_KEY absent"} tone={status.backup?.configured ? undefined : "crimson"} />
      </div>

      <section className="rv-card">
        <Header icon={Anchor} title="ANCRAGE EXTERNE DU JOURNAL">
          <button className="btn-secondary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={verifyAnchors} disabled={!!busy}>
            {busy === "verify" ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <ShieldCheck size={13} aria-hidden />} VÉRIFIER
          </button>
          <button className="btn-primary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={anchorNow} disabled={!!busy}>
            <span className="inline-flex items-center gap-2">{busy === "anchor" ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Anchor size={13} aria-hidden />} ANCRER MAINTENANT</span>
          </button>
        </Header>
        <div className="p-5 space-y-4">
          <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            L'empreinte globale de toutes les chaînes de traçabilité est publiée hors du serveur. Toute modification ultérieure de la base devient détectable.
            {" "}Cibles configurées : <strong style={{ color: targetList.length ? "var(--text-primary)" : "var(--crimson)" }}>{targetList.length ? targetList.join(", ") : "aucune (ANCRAGE EN BASE UNIQUEMENT)"}</strong>.
          </p>
          {verify && (
            <div role="status" className="p-3 flex items-start gap-2" style={{ background: verify.ok ? "var(--emerald-bg)" : "var(--crimson-bg)", border: `1px solid ${verify.ok ? "var(--emerald)" : "var(--crimson)"}`, borderRadius: 3 }}>
              {verify.ok ? <ShieldCheck size={16} style={{ color: "var(--emerald)" }} aria-hidden /> : <ShieldAlert size={16} style={{ color: "var(--crimson)" }} aria-hidden />}
              <div className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
                {verify.ok ? `${verify.anchors} ancrage(s) cohérent(s) avec la base.` : `${verify.problems.length} anomalie(s) : ${verify.problems.slice(0, 3).map((p) => `ancrage ${p.anchor}, ${p.reason}`).join(" ; ")}`}
              </div>
            </div>
          )}
          {anchors?.anchors?.length ? (
            <div className="overflow-x-auto" data-no-swipe>
              <table className="w-full text-left">
                <thead><tr className="label-tech"><th className="py-2 pr-4">N°</th><th className="py-2 pr-4">DATE</th><th className="py-2 pr-4">EMPREINTE</th><th className="py-2 pr-4">LIENS</th><th className="py-2 pr-4">ÉVÉNEMENTS</th><th className="py-2">PUBLICATION</th></tr></thead>
                <tbody className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
                  {anchors.anchors.slice(0, 20).map((a) => (
                    <tr key={a.id} style={{ borderTop: "1px solid var(--rv-border)" }}>
                      <td className="py-2 pr-4 tabular-nums">{a.id}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(a.created_at)}</td>
                      <td className="py-2 pr-4"><code style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12 }}>{a.digest.slice(0, 16)}</code></td>
                      <td className="py-2 pr-4 tabular-nums">{a.links_count}</td>
                      <td className="py-2 pr-4 tabular-nums">{a.events_count}</td>
                      <td className="py-2 text-[12px]" style={{ color: "var(--text-secondary)" }}>{Object.entries(a.published || {}).map(([k, v]) => `${k} : ${v}`).join(", ") || "en base"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="font-body text-[13px]" style={{ color: "var(--text-muted)" }}>Aucun ancrage pour le moment.</p>}
        </div>
      </section>

      <section className="rv-card">
        <Header icon={Archive} title="SAUVEGARDES CHIFFRÉES">
          <button className="btn-secondary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={load} disabled={!!busy} aria-label="Actualiser la liste">
            <RefreshCw size={13} aria-hidden /> ACTUALISER
          </button>
          <button className="btn-primary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={backupNow} disabled={!!busy || !backups?.configured}>
            <span className="inline-flex items-center gap-2">{busy === "backup" ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Archive size={13} aria-hidden />} SAUVEGARDER</span>
          </button>
        </Header>
        <div className="p-5">
          {!backups?.configured ? (
            <p className="font-body text-[13px]" style={{ color: "var(--crimson)" }}>Sauvegardes désactivées : définissez BACKUP_KEY (32 caractères minimum, « npm run secret ») puis redémarrez le serveur.</p>
          ) : backups.backups.length ? (
            <ul className="space-y-2">
              {backups.backups.slice(0, 14).map((b) => (
                <li key={b.file} className="flex items-center justify-between gap-3 p-3 flex-wrap" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                  <code className="text-[12px] truncate" style={{ fontFamily: "ui-monospace, Consolas, monospace", color: "var(--text-primary)" }}>{b.file}</code>
                  <span className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{formatDateTime(b.created_at)}, {formatBytes(b.size)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="font-body text-[13px]" style={{ color: "var(--text-muted)" }}>Aucune sauvegarde pour le moment.</p>}
          <p className="font-body text-[12px] mt-4" style={{ color: "var(--text-muted)" }}>Restauration sur le serveur : « npm run restore -- archive.rvbk dossier-cible ». La restauration vérifie automatiquement chaque fichier et chaque journal.</p>
        </div>
      </section>
    </div>
  );
}

function Header({ icon: Icon, title, children }) {
  return (
    <div className="px-5 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ borderBottom: "1px solid var(--rv-border)" }}>
      <h2 className="label-tech flex items-center gap-2"><Icon size={14} style={{ color: "var(--gold-dark)" }} aria-hidden /> ◈ {title}</h2>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

function Tile({ icon: Icon, label, value, sub, tone }) {
  const color = tone === "crimson" ? "var(--crimson)" : tone === "amber" ? "var(--amber)" : "var(--text-primary)";
  return (
    <div className="rv-card p-4">
      <div className="flex items-center gap-2 mb-2"><Icon size={15} style={{ color: "var(--gold-dark)" }} aria-hidden /><span className="label-tech">{label}</span></div>
      <div className="font-display text-[18px] truncate" style={{ color }}>{value}</div>
      <div className="font-body text-[12px] mt-1 truncate" style={{ color: "var(--text-muted)" }}>{sub}</div>
    </div>
  );
}
