import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { formatBytes, formatDateTime } from "@/lib/format";
import { ErrorState, Skeleton } from "@/components/revone/PageState";
import { confirmAction } from "@/lib/confirmDialog";
import { Server, HardDrive, Anchor, ShieldCheck, ShieldAlert, Archive, Loader2, RefreshCw, Radio, Mail, Clock, Database } from "lucide-react";
import { tr } from "@/i18n";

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
    try { const r = await db.admin.createAnchor(); toast.success(r.created ? tr("Ancrage n° {p0} créé et publié", { p0: r.anchor.id }) : tr("Aucun nouvel événement à ancrer")); await load(); }
    catch (e) { toast.error(e.message); }
    setBusy(null);
  }
  async function verifyAnchors() {
    setBusy("verify");
    try { setVerify(await db.admin.verifyAnchors()); } catch (e) { toast.error(e.message); }
    setBusy(null);
  }
  async function backupNow() {
    const ok = await confirmAction({ title: tr("LANCER UNE SAUVEGARDE"), message: tr("Une archive chiffrée complète (base, fichiers, secret applicatif) va être créée."), detail: tr("L'opération peut prendre plusieurs minutes si les fichiers sont volumineux."), confirmLabel: tr("SAUVEGARDER") });
    if (!ok) return;
    setBusy("backup");
    try { const r = await db.admin.runBackup(); toast.success(tr("Sauvegarde créée : {p0} ({p1})", { p0: r.file, p1: formatBytes(r.size) })); await load(); }
    catch (e) { toast.error(e.message); }
    setBusy(null);
  }

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!status) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-28 w-full" /><Skeleton className="h-48 w-full" /></div>;

  const diskLow = status.disk_free_bytes !== null && status.disk_free_bytes < status.disk_reserve_bytes * 2;
  const targets = anchors?.targets || {};
  const targetList = [targets.file && tr("fichier externe"), targets.webhook && "webhook", targets.email && "e-mail"].filter(Boolean);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile icon={Server} label={tr("VERSION")} value={status.version} sub={tr("Schéma {p0}, {p1}", { p0: status.schema, p1: status.env === "production" ? "production" : tr("développement") })} />
        <Tile icon={Clock} label={tr("EN SERVICE DEPUIS")} value={fmtUptime(status.uptime_s)} sub={tr("Node {p0}, {p1} Mo", { p0: status.node, p1: status.memory_mb })} />
        <Tile icon={HardDrive} label={tr("DISQUE LIBRE")} value={status.disk_free_bytes === null ? "Inconnu" : formatBytes(status.disk_free_bytes)} sub={tr("Réserve : {p0}", { p0: formatBytes(status.disk_reserve_bytes) })} tone={diskLow ? "crimson" : undefined} />
        <Tile icon={Database} label={tr("FICHIERS STOCKÉS")} value={formatBytes(status.storage?.bytes || 0)} sub={tr("{p0} fichier(s), chiffrés", { p0: status.storage?.files || 0 })} />
        <Tile icon={Radio} label={tr("TEMPS RÉEL")} value={`${status.realtime?.connections || 0}`} sub={tr("connexion(s), {p0} utilisateur(s)", { p0: status.realtime?.users || 0 })} />
        <Tile icon={Mail} label={tr("E-MAILS")} value={status.mailer === "smtp" ? "SMTP" : "CONSOLE"} sub={status.mailer === "smtp" ? tr("Envoi réel") : tr("Aucun envoi réel")} tone={status.mailer === "smtp" ? undefined : "amber"} />
        <Tile icon={ShieldCheck} label={tr("MFA ADMIN")} value={status.admin_mfa_required ? "OBLIGATOIRE" : "FACULTATIVE"} sub={status.admin_mfa_required ? tr("Production") : tr("Développement")} />
        <Tile icon={Archive} label={tr("SAUVEGARDES")} value={status.backup?.configured ? "ACTIVES" : "INACTIVES"} sub={status.backup?.configured ? (status.backup.schedule_hour_utc !== null ? tr("Chaque jour à {p0} h UTC", { p0: status.backup.schedule_hour_utc }) : tr("Manuelles")) : tr("BACKUP_KEY absent")} tone={status.backup?.configured ? undefined : "crimson"} />
      </div>

      <section className="rv-card">
        <Header icon={Anchor} title={tr("ANCRAGE EXTERNE DU JOURNAL")}>
          <button className="btn-secondary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={verifyAnchors} disabled={!!busy}>
            {busy === "verify" ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <ShieldCheck size={13} aria-hidden />}{" "}{tr("VÉRIFIER")}</button>
          <button className="btn-primary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={anchorNow} disabled={!!busy}>
            <span className="inline-flex items-center gap-2">{busy === "anchor" ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Anchor size={13} aria-hidden />}{" "}{tr("ANCRER MAINTENANT")}</span>
          </button>
        </Header>
        <div className="p-5 space-y-4">
          <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("L'empreinte globale de toutes les chaînes de traçabilité est publiée hors du serveur. Toute modification ultérieure de la base devient détectable.")}{" "}{tr("Cibles configurées :")}{" "}<strong style={{ color: targetList.length ? "var(--text-primary)" : "var(--crimson)" }}>{targetList.length ? targetList.join(", ") : tr("aucune (ANCRAGE EN BASE UNIQUEMENT)")}</strong>.
          </p>
          {verify && (
            <div role="status" className="p-3 flex items-start gap-2" style={{ background: verify.ok ? "var(--emerald-bg)" : "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>
              {verify.ok ? <ShieldCheck size={16} style={{ color: "var(--emerald)" }} aria-hidden /> : <ShieldAlert size={16} style={{ color: "var(--crimson)" }} aria-hidden />}
              <div className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
                {verify.ok ? tr("{p0} ancrage(s) cohérent(s) avec la base.", { p0: verify.anchors }) : tr("{p0} anomalie(s) : {p1}", { p0: verify.problems.length, p1: verify.problems.slice(0, 3).map((p) => `ancrage ${p.anchor}, ${p.reason}`).join(" ; ") })}
              </div>
            </div>
          )}
          {anchors?.anchors?.length ? (
            <div className="overflow-x-auto rounded-rv-md" data-no-swipe>
              <table className="rv-table text-start">
                <thead><tr className="label-tech"><th className="py-2 px-3">{tr("N°")}</th><th className="py-2 pe-4">{tr("DATE")}</th><th className="py-2 pe-4">{tr("EMPREINTE")}</th><th className="py-2 pe-4">{tr("LIENS")}</th><th className="py-2 pe-4">{tr("ÉVÉNEMENTS")}</th><th className="py-2 pe-3">{tr("PUBLICATION")}</th></tr></thead>
                <tbody className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
                  {anchors.anchors.slice(0, 20).map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 px-3 tabular-nums">{a.id}</td>
                      <td className="py-2 pe-4 whitespace-nowrap">{formatDateTime(a.created_at)}</td>
                      <td className="py-2 pe-4"><code style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12 }}>{a.digest.slice(0, 16)}</code></td>
                      <td className="py-2 pe-4 tabular-nums">{a.links_count}</td>
                      <td className="py-2 pe-4 tabular-nums">{a.events_count}</td>
                      <td className="py-2 pe-3 text-[12px]" style={{ color: "var(--text-secondary)" }}>{Object.entries(a.published || {}).map(([k, v]) => `${k} : ${v}`).join(", ") || tr("en base")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="font-body text-[13px]" style={{ color: "var(--text-muted)" }}>{tr("Aucun ancrage pour le moment.")}</p>}
        </div>
      </section>

      <section className="rv-card">
        <Header icon={Archive} title={tr("SAUVEGARDES CHIFFRÉES")}>
          <button className="btn-secondary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={load} disabled={!!busy} aria-label={tr("Actualiser la liste")}>
            <RefreshCw size={13} aria-hidden />{" "}{tr("ACTUALISER")}</button>
          <button className="btn-primary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} onClick={backupNow} disabled={!!busy || !backups?.configured}>
            <span className="inline-flex items-center gap-2">{busy === "backup" ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Archive size={13} aria-hidden />}{" "}{tr("SAUVEGARDER")}</span>
          </button>
        </Header>
        <div className="p-5">
          {!backups?.configured ? (
            <p className="font-body text-[13px]" style={{ color: "var(--crimson)" }}>{tr("Sauvegardes désactivées : définissez BACKUP_KEY (32 caractères minimum, « npm run secret ») puis redémarrez le serveur.")}</p>
          ) : backups.backups.length ? (
            <ul className="space-y-2">
              {backups.backups.slice(0, 14).map((b) => (
                <li key={b.file} className="flex items-center justify-between gap-3 p-3 flex-wrap" style={{ background: "var(--bg-surface)", borderRadius: "var(--r-md)" }}>
                  <code className="text-[12px] truncate" style={{ fontFamily: "ui-monospace, Consolas, monospace", color: "var(--text-primary)" }}>{b.file}</code>
                  <span className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{formatDateTime(b.created_at)}, {formatBytes(b.size)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="font-body text-[13px]" style={{ color: "var(--text-muted)" }}>{tr("Aucune sauvegarde pour le moment.")}</p>}
          <p className="font-body text-[12px] mt-4" style={{ color: "var(--text-muted)" }}>{tr("Restauration sur le serveur : « npm run restore -- archive.rvbk dossier-cible ». La restauration vérifie automatiquement chaque fichier et chaque journal.")}</p>
        </div>
      </section>
    </div>
  );
}

function Header({ icon: Icon, title, children }) {
  return (
    <div className="px-5 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ borderBottom: "1px solid var(--separator)" }}>
      <h2 className="label-tech flex items-center gap-2"><Icon size={14} style={{ color: "var(--gold-dark)" }} aria-hidden /> {title}</h2>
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
