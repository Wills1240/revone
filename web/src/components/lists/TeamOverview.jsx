// Espace équipe : associés de chaque document (statut de l'invitation, permissions) et documents partagés avec vous.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Inbox, Mail, Send, Share2, UserCheck, Users, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { EmptyState } from "@/components/revone/PageState";
import StatTile from "./StatTile";
import { InvitationChip, PermissionList, PERMISSIONS, byInvitationState, collabName, invitationDetail, invitationState } from "./collaboration";
import { plural } from "./batch";
import { tr } from "@/i18n";

function Avatar({ name }) {
  return (
    <span className="flex items-center justify-center flex-shrink-0 font-display text-[14px]" aria-hidden
      style={{ width: 38, height: 38, borderRadius: 19, background: "var(--gold-subtle)", color: "var(--gold-dark)" }}>
      {(name || "?")[0].toUpperCase()}
    </span>
  );
}

function SectionTitle({ id, children, count }) {
  return (
    <div className="flex items-baseline justify-between gap-3 flex-wrap mb-3">
      <h2 id={id} className="label-tech" style={{ color: "var(--gold-dark)" }}>{children}</h2>
      {count != null && <span className="label-tech">{count}</span>}
    </div>
  );
}

export default function TeamOverview({ me, rows, fileName, onChanged }) {
  const [busy, setBusy] = useState(null);
  const owned = useMemo(() => rows.filter((r) => r.owner_id === me?.id), [rows, me?.id]);
  const shared = useMemo(() => rows.filter((r) => r.owner_id !== me?.id).sort(byInvitationState), [rows, me?.id]);

  const docs = useMemo(() => {
    const m = new Map();
    for (const c of owned) {
      if (!m.has(c.file_id)) m.set(c.file_id, { id: c.file_id, name: fileName(c.file_id, c), rows: [] });
      m.get(c.file_id).rows.push(c);
    }
    return [...m.values()].map((d) => ({ ...d, rows: d.rows.sort(byInvitationState) })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }, [owned, fileName]);

  const states = owned.map(invitationState);
  const activeCount = new Set(owned.filter((c) => c.status === "accepted").map((c) => (c.collaborator_email || "").toLowerCase())).size;
  const pendingCount = states.filter((s) => s.key === "pending").length;
  const expiredCount = states.filter((s) => s.key === "expired").length;
  const invitesToMe = shared.filter((c) => invitationState(c).key === "pending");
  const sharedActive = shared.filter((c) => c.status === "accepted").length;

  async function resend(c) {
    setBusy(c.id);
    try {
      const r = await db.collaborators.resend(c.id);
      if (r?.emailed) {
        toast.success(tr("Invitation renvoyée à {p0}.", { p0: c.collaborator_email }));
      } else {
        toast.warning(tr("Invitation renouvelée, mais l'e-mail n'a pas pu être envoyé."), {
          description: tr("Transmettez vous-même le lien d'invitation à l'associé."),
          action: r?.invite_url ? {
            label: tr("COPIER LE LIEN"),
            onClick: () => navigator.clipboard.writeText(r.invite_url).then(() => toast.success(tr("Lien d'invitation copié")), () => toast.error(tr("Copie impossible : le navigateur a refusé l'accès au presse-papiers."))),
          } : undefined,
        });
      }
      onChanged?.();
    } catch (err) {
      toast.error(err?.message || tr("Renvoi de l'invitation impossible."));
    } finally {
      setBusy(null);
    }
  }

  if (!rows.length) {
    return (
      <EmptyState icon={Users} title={tr("AUCUN ASSOCIÉ POUR L'INSTANT")}
        text={tr("Invitez un associé depuis la page Fichiers : il suivra le document avec vous, avec les permissions que vous choisissez (protéger, approuver les demandes, voir l'empreinte invisible).")}
        action={<Link to="/files" className="btn-primary inline-flex items-center gap-2"><UserPlus size={14} aria-hidden style={{ position: "relative", zIndex: 1 }} /><span>{tr("INVITER DEPUIS FICHIERS")}</span></Link>} />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <StatTile label={tr("ASSOCIÉS ACTIFS")} value={activeCount} icon={UserCheck} tone={activeCount ? "emerald" : undefined} />
        <StatTile label={tr("INVITATIONS EN ATTENTE")} value={pendingCount} icon={Mail} tone={pendingCount ? "gold" : undefined}
          hint={expiredCount ? tr("{p0}, à renvoyer", { p0: plural(expiredCount, tr("expirée"), tr("expirées")) }) : undefined} />
        <StatTile label={tr("DOCUMENTS PARTAGÉS")} value={docs.length} icon={FileText} />
        <StatTile label={tr("PARTAGÉS AVEC VOUS")} value={sharedActive} icon={Share2}
          hint={invitesToMe.length ? `${plural(invitesToMe.length, tr("invitation à traiter"), tr("invitations à traiter"))}` : undefined} />
      </div>

      {invitesToMe.length > 0 && (
        <div role="status" className="rv-card p-4 md:p-5 flex items-start gap-3 flex-wrap" style={{ boxShadow: "var(--shadow-card), inset 3px 0 0 var(--gold)" }}>
          <Inbox size={18} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0, marginTop: 2 }} />
          <div className="flex-1 min-w-0">
            <div className="font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)" }}>
              {invitesToMe.length > 1 ? tr("{p0} invitations vous attendent", { p0: invitesToMe.length }) : tr("Une invitation vous attend")}
            </div>
            <ul className="mt-2 space-y-2">
              {invitesToMe.map((c) => (
                <li key={c.id} className="flex items-center gap-3 flex-wrap">
                  <span className="font-body text-[13px] flex-1 min-w-0" style={{ color: "var(--text-secondary)" }}>
                    <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>{c.owner_name || c.owner_email || tr("Un propriétaire")}</strong>{" "}{tr("vous invite à suivre «")}{" "}{fileName(c.file_id, c)} ».
                  </span>
                  {c.invitation_token && (
                    <Link to={`/invite/${c.invitation_token}`} className="btn-secondary" style={{ padding: "7px 12px", fontSize: 11 }}>{tr("RÉPONDRE")}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <section className="rv-card p-4 md:p-5" aria-labelledby="team-perms">
        <SectionTitle id="team-perms">{tr("Ce que permet chaque permission")}</SectionTitle>
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PERMISSIONS.map((p) => (
            <li key={p.key} className="flex items-start gap-2.5">
              <span className="flex items-center justify-center flex-shrink-0" aria-hidden
                style={{ width: 28, height: 28, borderRadius: 14, background: "var(--gold-subtle)", color: "var(--gold-dark)" }}>
                <p.icon size={13} />
              </span>
              <div className="min-w-0">
                <div className="font-body text-[13px]" style={{ color: "var(--text-primary)", fontWeight: 600 }}>{p.label}</div>
                <div className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{p.desc}</div>
              </div>
            </li>
          ))}
        </ul>
        <p className="font-body text-[12px] mt-3" style={{ color: "var(--text-muted)" }}>{tr("Tout associé actif suit aussi le document dans la salle de contrôle, l'historique, les incidents, les rapports et le réseau.")}</p>
      </section>

      <section aria-labelledby="team-owned">
        <SectionTitle id="team-owned" count={plural(docs.length, "document")}>{tr("Vos documents et leurs associés")}</SectionTitle>
        {docs.length === 0 ? (
          <div className="rv-card p-5 font-body text-[13px] flex items-center gap-3 flex-wrap" style={{ color: "var(--text-secondary)" }}>
            <span className="flex-1 min-w-0">{tr("Vous n'avez encore invité personne sur vos propres documents.")}</span>
            <Link to="/files" className="btn-secondary" style={{ padding: "7px 12px", fontSize: 11 }}>{tr("INVITER UN ASSOCIÉ")}</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {docs.map((d) => {
              const active = d.rows.filter((c) => c.status === "accepted").length;
              const waiting = d.rows.filter((c) => ["pending", "expired"].includes(invitationState(c).key)).length;
              return (
                <article key={d.id} className="rv-card overflow-hidden" aria-label={tr("Associés du document {p0}", { p0: d.name })}>
                  <header className="px-4 md:px-5 py-3 flex items-center gap-3 flex-wrap" style={{ borderBottom: "1px solid var(--separator)", background: "var(--bg-surface)" }}>
                    <FileText size={15} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} />
                    <h3 className="font-body text-[14px] flex-1 min-w-0 truncate" style={{ color: "var(--text-primary)", fontWeight: 600 }} title={d.name}>{d.name}</h3>
                    <span className="label-tech">{plural(active, "actif", "actifs")}{waiting ? tr(", {p0} en attente", { p0: waiting }) : ""}</span>
                  </header>
                  <ul>
                    {d.rows.map((c, i) => {
                      const st = invitationState(c);
                      const canResend = st.key === "pending" || st.key === "expired";
                      const name = collabName(c);
                      return (
                        <li key={c.id} className="px-4 md:px-5 py-4" style={{ borderTop: i ? "1px solid var(--separator)" : "none" }}>
                          <div className="flex items-start gap-3 flex-wrap sm:flex-nowrap">
                            <Avatar name={name} />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-body text-[14px]" style={{ color: "var(--text-primary)", fontWeight: 500 }}>{name}</span>
                                <InvitationChip collab={c} />
                              </div>
                              {name !== c.collaborator_email && <div className="font-body text-[12px] truncate" style={{ color: "var(--text-secondary)" }}>{c.collaborator_email}</div>}
                              <div className="font-body text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>{invitationDetail(c)}</div>
                              <PermissionList permissions={c.permissions} className="mt-2.5" />
                            </div>
                            {canResend && (
                              <button type="button" onClick={() => resend(c)} disabled={busy !== null}
                                className="btn-secondary inline-flex items-center justify-center gap-2 w-full sm:w-auto flex-shrink-0"
                                style={{ padding: "7px 12px", fontSize: 11 }} aria-label={tr("Renvoyer l'invitation à {p0}", { p0: c.collaborator_email })}>
                                <Send size={13} aria-hidden /> {busy === c.id ? tr("ENVOI EN COURS") : tr("RENVOYER")}
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {shared.length > 0 && (
        <section aria-labelledby="team-shared">
          <SectionTitle id="team-shared" count={plural(shared.length, "document")}>{tr("Documents partagés avec vous")}</SectionTitle>
          <ul className="rv-card overflow-hidden">
            {shared.map((c, i) => (
              <li key={c.id} className="px-4 md:px-5 py-4" style={{ borderTop: i ? "1px solid var(--separator)" : "none" }}>
                <div className="flex items-start gap-3 flex-wrap sm:flex-nowrap">
                  <span className="rv-icon-tile" aria-hidden
                    style={{ width: 38, height: 38, background: "var(--bg-elevated)", color: "var(--gold-dark)" }}>
                    <FileText size={16} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-body text-[14px] truncate" style={{ color: "var(--text-primary)", fontWeight: 500 }}>{fileName(c.file_id, c)}</span>
                      <InvitationChip collab={c} />
                    </div>
                    <div className="font-body text-[12px] truncate" style={{ color: "var(--text-secondary)" }}>{tr("Partagé par")}{" "}{c.owner_name || tr("le propriétaire")}{c.owner_email && c.owner_email !== c.owner_name ? ` (${c.owner_email})` : ""}
                    </div>
                    <div className="font-body text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>{invitationDetail(c)}</div>
                    <div className="label-tech mt-2.5 mb-1.5">{tr("Vos permissions")}</div>
                    <PermissionList permissions={c.permissions} />
                  </div>
                  {invitationState(c).key === "pending" && c.invitation_token && (
                    <Link to={`/invite/${c.invitation_token}`} className="btn-secondary inline-flex items-center justify-center w-full sm:w-auto flex-shrink-0" style={{ padding: "7px 12px", fontSize: 11 }}>{tr("RÉPONDRE")}</Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
