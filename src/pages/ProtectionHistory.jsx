import { useEffect, useRef, useState } from "react";
import { LOCALE } from "@/i18n";
import { Link } from "react-router-dom";
import {
  Ban, ChevronDown, Clock, Eye, EyeOff, FileText, Fingerprint, Globe, Lock, Mail, MapPin,
  Monitor, MonitorSmartphone, RotateCcw, Shield, ShieldCheck, Smartphone, Tablet, Trash2, User,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { placeLabel } from "@/components/dashboard/eventMeta";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import { useLiveRefresh } from "@/lib/realtime";
import { confirmAction } from "@/lib/confirmDialog";
import { formatDateTime } from "@/lib/format";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/revone/PageState";
import Collapse from "@/components/revone/Collapse";
import Dialog from "@/components/lists/Dialog";
import StatusChip from "@/components/lists/StatusChip";
import CopyButton from "@/components/lists/CopyButton";
import RefreshNotice from "@/components/lists/RefreshNotice";
import IntegrityPanel from "@/components/lists/IntegrityPanel";
import LinkSessionsDialog from "@/components/lists/LinkSessionsDialog";
import { useLoader } from "@/components/lists/useLoader";
import { usePresence } from "@/components/lists/usePresence";
import { runBatch, plural } from "@/components/lists/batch";
import { tr } from "@/i18n";

const SMALL_BTN = { padding: "7px 12px", fontSize: 11 };
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Code de sécurité aléatoire de 6 caractères (lettres et chiffres sans ambiguïté)
function genSecurityCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(6);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

// Suppression protégée : l'utilisateur recopie un code affiché, pour éviter toute suppression par mégarde.
function HistoryDeleteDialog({ open, onConfirm, onCancel, busy, title, warningText }) {
  const [secCode] = useState(genSecurityCode);
  const [input, setInput] = useState("");
  const [wrong, setWrong] = useState(false);
  const inputRef = useRef(null);
  const matches = input.length === 6 && input === secCode;

  function handleSubmit(e) {
    e.preventDefault();
    if (input !== secCode) {
      setWrong(true);
      setInput("");
      if (!reducedMotion()) {
        inputRef.current?.animate(
          [{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-4px)" }, { transform: "translateX(0)" }],
          { duration: 360, easing: "ease-out" },
        );
      }
      inputRef.current?.focus();
      return;
    }
    onConfirm();
  }

  return (
    <Dialog open={open} onClose={onCancel} busy={busy} tone="danger" eyebrow={tr("ZONE SÉCURISÉE")} title={title} size="sm" initialFocus="#history-delete-code"
      description={tr("Recopiez exactement le code ci-dessous pour confirmer la suppression.")}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="py-3 px-4 flex items-center justify-center gap-2" style={{ background: "var(--gold-subtle)", borderRadius: "var(--r-md)" }}>
          <span className="font-display text-[22px]" style={{ color: "var(--gold-dark)", letterSpacing: "0.35em" }} aria-label={tr("Code de confirmation : {p0}", { p0: secCode.split("").join(" ") })}>{secCode}</span>
          <CopyButton value={secCode} label={tr("Copier le code de confirmation")} successMessage={null} />
        </div>

        <div>
          <label htmlFor="history-delete-code" className="label-tech block mb-1.5">{tr("Recopiez le code")}</label>
          <input id="history-delete-code" ref={inputRef} value={input}
            onChange={(e) => { setWrong(false); setInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); }}
            className="rv-input text-center w-full" maxLength={6} autoComplete="off" spellCheck={false} placeholder={tr("6 caractères")}
            aria-invalid={wrong || undefined} aria-describedby={wrong ? "history-delete-error" : undefined}
            style={{ letterSpacing: "0.3em", fontSize: 18, fontWeight: 700, borderColor: matches ? "var(--emerald)" : wrong ? "var(--crimson)" : undefined }} />
          {wrong && <p id="history-delete-error" role="alert" className="font-body text-[12px] mt-1.5" style={{ color: "var(--crimson)" }}>{tr("Code incorrect : recopiez exactement les caractères affichés.")}</p>}
        </div>

        <p className="rv-callout rv-callout--crimson p-3 font-body text-[12px]">
          {warningText}
        </p>

        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary flex-1" style={{ padding: "10px 14px" }}>{tr("ANNULER")}</button>
          <button type="submit" disabled={busy || input.length < 6} className="btn-danger flex-1" style={{ padding: "10px 14px", opacity: busy || input.length < 6 ? 0.5 : 1 }}>
            {busy ? tr("SUPPRESSION EN COURS") : tr("SUPPRIMER")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DeviceIcon({ deviceType }) {
  if (deviceType === "mobile") return <Smartphone size={11} aria-hidden />;
  if (deviceType === "tablet") return <Tablet size={11} aria-hidden />;
  return <Monitor size={11} aria-hidden />;
}

// Empreinte masquée : douze points dessinés (aucun caractère de substitution lu à voix haute)
function MaskedPrint() {
  return (
    <span role="img" aria-label={tr("Empreinte masquée")} className="inline-flex items-center gap-[4px] align-middle py-1">
      {Array.from({ length: 12 }, (_, i) => <span key={i} style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--text-muted)" }} />)}
    </span>
  );
}

const chip = "inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em] px-2 py-1";

export default function ProtectionHistory() {
  const { allFileIds, sharedFileMap, loading: collabLoading, error: collabError, reload: reloadCollab } = useCollaboratorFiles();
  const fileKey = allFileIds.join(",");
  const { data, loading, error, staleError, load, setData } = useLoader(async () => {
    const ids = fileKey ? fileKey.split(",") : [];
    const fileSet = new Set(ids);
    const [links, files, events] = await Promise.all([
      ids.length ? db.entities.ProtectedLink.filter({ file_id: { $in: ids } }, { sort: "-created_date", limit: 500 }) : [],
      db.entities.TrackedFile.list("-created_date", 500),
      db.entities.TrackingEvent.filter({ event_type: "view" }, { sort: "-created_date", limit: 1000 }),
    ]);
    return {
      // Les accès personnels du propriétaire ne sont pas des protections partagées
      links: (Array.isArray(links) ? links : links?.items || []).filter((l) => l.kind !== "owner"),
      files: files.filter((f) => fileSet.has(f.id)),
      events: events.filter((e) => fileSet.has(e.file_id)),
    };
  }, { initial: { links: [], files: [], events: [] } });

  const [reveal, setReveal] = useState({});
  const [expanded, setExpanded] = useState({});
  const [integrity, setIntegrity] = useState({});
  const [sessionsFor, setSessionsFor] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // « all » ou un lien
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [revoking, setRevoking] = useState(null);
  const [sessionsShown, sessionsOpen] = usePresence(sessionsFor);
  const [deleteShown, deleteOpen] = usePresence(deleteTarget);

  // Premier chargement dès que les fichiers accessibles sont connus, puis à chaque changement de cette liste
  useEffect(() => { if (!collabLoading) load(true); }, [collabLoading, fileKey, load]);
  useLiveRefresh(load, ["ProtectedLink", "TrackingEvent"], { enabled: !collabLoading });

  const links = data?.links || [];
  const files = data?.files || [];
  const events = data?.events || [];
  const fileOf = (id) => files.find((f) => f.id === id);
  const viewsOf = (linkId) => events.filter((e) => e.link_id === linkId);
  const toggle = (setter, id) => setter((p) => ({ ...p, [id]: !p[id] }));
  const recipientOf = (link) => {
    const cfg = link.config || {};
    return cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ") || cfg.recipient_email || "";
  };
  const docName = (link) => fileOf(link.file_id)?.display_name || link.config?.display_name || tr("Document supprimé");

  async function toggleRevoke(link) {
    const revoke = !link.is_revoked;
    if (revoke) {
      const ok = await confirmAction({
        title: tr("RÉVOQUER LE LIEN"),
        message: tr("Le lien de « {p0} »{p1} sera révoqué.", { p0: docName(link), p1: recipientOf(link) ? tr(" envoyé à {p0}", { p0: recipientOf(link) }) : "" }),
        detail: tr("Le lecteur perd immédiatement l'accès au document. Vous pourrez réactiver le lien plus tard."),
        confirmLabel: tr("RÉVOQUER"),
        variant: "danger",
      });
      if (!ok) return;
    }
    setRevoking(link.id);
    try {
      const updated = await db.entities.ProtectedLink.update(link.id, {
        is_revoked: revoke,
        revocation_message: revoke ? tr("Ce lien a été révoqué par son propriétaire.") : "",
      });
      setData((d) => ({ ...d, links: d.links.map((l) => (l.id === link.id ? { ...l, ...updated } : l)) }));
      toast.success(revoke ? tr("Lien révoqué : le lecteur n'a plus accès au document.") : tr("Lien réactivé."));
    } catch (err) {
      toast.error(err?.message || tr("Action impossible."));
    } finally {
      setRevoking(null);
    }
  }

  async function handleDelete() {
    const list = deleteTarget === "all" ? links : deleteTarget ? [deleteTarget] : [];
    if (!list.length) return;
    setDeleteBusy(true);
    const { done, failed, error: err } = await runBatch(list, (l) => db.entities.ProtectedLink.delete(l.id));
    const ids = new Set(done.map((l) => l.id));
    setData((d) => ({ ...d, links: d.links.filter((l) => !ids.has(l.id)) }));
    setIntegrity((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !ids.has(k))));
    setDeleteBusy(false);
    setDeleteTarget(null);
    if (failed) toast.error(`${plural(failed, tr("suppression a échoué"), tr("suppressions ont échoué"))}.`, { description: err?.message });
    else toast.success(tr("{p0}. Le journal de traçabilité est conservé comme preuve.", { p0: done.length > 1 ? plural(done.length, tr("protection supprimée"), tr("protections supprimées")) : tr("Protection supprimée") }));
  }

  if (collabError && !links.length) {
    return (
      <div className="space-y-6">
        <PageTitle />
        <ErrorState error={collabError} title={tr("HISTORIQUE INDISPONIBLE")} onRetry={async () => { await reloadCollab(); load(); }} />
      </div>
    );
  }
  if (loading) return <PageSkeleton stats={0} rows={5} label={tr("Chargement de l'historique des protections")} />;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <PageTitle />
        {!error && links.length > 0 && (
          <button type="button" onClick={() => setDeleteTarget("all")} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
            <Trash2 size={13} aria-hidden />{" "}{tr("SUPPRIMER L'HISTORIQUE")}</button>
        )}
      </div>

      {error ? <ErrorState error={error} onRetry={() => load()} title={tr("HISTORIQUE INDISPONIBLE")} /> : (
        <>
          <RefreshNotice error={staleError} onRetry={() => load(true)} />
          {links.length === 0 ? (
            <EmptyState icon={Shield} title={tr("AUCUNE PROTECTION")}
              text={tr("Chaque lien protégé que vous créez apparaîtra ici, avec son destinataire, son empreinte invisible et le détail de ses consultations.")}
              action={<Link to="/files" className="btn-primary inline-flex items-center gap-2"><Shield size={14} aria-hidden style={{ position: "relative", zIndex: 1 }} /><span>{tr("PROTÉGER UN DOCUMENT")}</span></Link>} />
          ) : (
            <section className="rv-card" aria-labelledby="history-count">
              <div className="px-4 md:px-5 py-3" style={{ borderBottom: "1px solid var(--separator)" }}>
                <h2 id="history-count" className="label-tech">{plural(links.length, tr("protection enregistrée"), tr("protections enregistrées"))}</h2>
              </div>
              <ul>
                {links.map((link, i) => {
                  const cfg = link.config || {};
                  const recipientName = cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ");
                  const recipientEmail = cfg.recipient_email || "";
                  const rawPrint = Array.isArray(cfg.fingerprint_sequence) ? cfg.fingerprint_sequence.join("") : (fileOf(link.file_id)?.steg_sequence || "");
                  const collab = sharedFileMap?.[link.file_id];
                  const canViewPrint = !collab || collab.permissions?.can_view_combination !== false;
                  const shown = !!reveal[link.id];
                  const views = viewsOf(link.id);
                  const isExp = !!expanded[link.id];
                  const expired = link.expires_at && new Date(link.expires_at) < new Date();
                  const name = docName(link);
                  return (
                    <li key={link.id} className="p-4 md:p-5" style={{ borderTop: i ? "1px solid var(--separator)" : "none" }}>
                      <div className="flex items-start gap-3 md:gap-4">
                        <span className="rv-icon-tile hidden sm:flex mt-0.5" aria-hidden
                          style={{ width: 36, height: 36, background: "var(--gold-subtle)", color: "var(--gold-dark)" }}>
                          <Shield size={16} />
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start gap-3">
                            <h3 className="flex-1 min-w-0 flex items-center gap-2 font-body text-[14px]" style={{ color: "var(--text-primary)", fontWeight: 500 }}>
                              <FileText size={13} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} />
                              <span className="truncate" title={name}>{name}</span>
                            </h3>
                            <button type="button" onClick={() => setDeleteTarget(link)} className="rv-iconbtn rv-press flex-shrink-0 -mt-1" style={{ color: "var(--crimson)" }}
                              aria-label={tr("Supprimer la protection de « {p0} »{p1}", { p0: name, p1: recipientName ? tr(" pour {p0}", { p0: recipientName }) : "" })} title={tr("Supprimer cette protection")}>
                              <Trash2 size={15} aria-hidden />
                            </button>
                          </div>

                          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap mt-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                            {recipientName && <span className="inline-flex items-center gap-1.5"><User size={12} aria-hidden /> {recipientName}</span>}
                            {recipientEmail && <span className="inline-flex items-center gap-1.5 break-all"><Mail size={12} aria-hidden /> {recipientEmail}</span>}
                            <span className="inline-flex items-center gap-1.5"><Clock size={12} aria-hidden />{" "}{tr("Créé le")}{" "}{formatDateTime(link.created_date)}</span>
                          </div>

                          {rawPrint && (
                            <div className="mt-3 flex items-center gap-2 flex-wrap">
                              <span className="label-tech inline-flex items-center gap-1.5"><Fingerprint size={12} aria-hidden />{" "}{tr("Empreinte invisible")}</span>
                              {canViewPrint ? (
                                <>
                                  <code className="font-mono text-[13px] px-2 py-0.5 break-all" style={{ background: "var(--bg-surface)", borderRadius: "var(--r-xs)", color: "var(--text-primary)", letterSpacing: "0.15em" }}>
                                    {shown ? rawPrint : <MaskedPrint />}
                                  </code>
                                  <button type="button" onClick={() => toggle(setReveal, link.id)} aria-pressed={shown} className="rv-press inline-flex items-center justify-center w-8 h-8 rounded-rv-sm"
                                    style={{ color: "var(--gold-dark)", background: "var(--fill-input)" }}
                                    aria-label={shown ? tr("Masquer l'empreinte invisible") : tr("Afficher l'empreinte invisible")} title={shown ? tr("Masquer") : tr("Afficher")}>
                                    {shown ? <EyeOff size={13} aria-hidden /> : <Eye size={13} aria-hidden />}
                                  </button>
                                  <CopyButton value={rawPrint} label={tr("Copier l'empreinte invisible")} successMessage={tr("Empreinte invisible copiée")} />
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
                                  <Lock size={12} aria-hidden />{" "}{tr("Non visible : le propriétaire ne vous a pas accordé cette permission.")}</span>
                              )}
                            </div>
                          )}

                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            {link.is_revoked ? <StatusChip tone="crimson" icon={Ban}>{tr("RÉVOQUÉ")}</StatusChip>
                              : expired ? <StatusChip tone="amber" icon={Clock}>{tr("EXPIRÉ")}</StatusChip>
                                : <StatusChip tone="emerald" icon={ShieldCheck}>{tr("ACTIF")}</StatusChip>}
                            <span className="label-tech">{link.view_count || 0}{cfg.max_views > 0 ? ` / ${cfg.max_views}` : ""}{" "}{tr("consultation")}{(link.view_count || 0) > 1 ? tr("s") : ""}</span>
                            {link.expires_at && !expired && <span className="label-tech">{tr("Expire le")}{" "}{new Date(link.expires_at).toLocaleDateString(LOCALE)}</span>}
                            {expired && <span className="label-tech" style={{ color: "var(--amber)" }}>{tr("Expiré le")}{" "}{new Date(link.expires_at).toLocaleDateString(LOCALE)}</span>}
                          </div>

                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            <button type="button" onClick={() => setSessionsFor(link)} className="btn-secondary inline-flex items-center gap-2" style={SMALL_BTN}>
                              <MonitorSmartphone size={13} aria-hidden />{" "}{tr("SESSIONS DE LECTURE")}</button>
                            <button type="button" onClick={() => toggle(setIntegrity, link.id)} aria-expanded={!!integrity[link.id]} aria-controls={`integrity-${link.id}`}
                              className="btn-secondary inline-flex items-center gap-2" style={SMALL_BTN}>
                              <ShieldCheck size={13} aria-hidden />{" "}{tr("VÉRIFIER L'INTÉGRITÉ DU JOURNAL")}<ChevronDown size={13} aria-hidden className="rv-chevron" />
                            </button>
                            {link.is_revoked ? (
                              <button type="button" onClick={() => toggleRevoke(link)} disabled={revoking === link.id} className="btn-secondary inline-flex items-center gap-2" style={SMALL_BTN}>
                                <RotateCcw size={13} aria-hidden />{" "}{tr("RÉACTIVER")}</button>
                            ) : (
                              <button type="button" onClick={() => toggleRevoke(link)} disabled={revoking === link.id} className="btn-danger inline-flex items-center gap-2" style={SMALL_BTN}>
                                <Ban size={13} aria-hidden />{" "}{tr("RÉVOQUER")}</button>
                            )}
                          </div>

                          <Collapse open={!!integrity[link.id]} id={`integrity-${link.id}`}>
                            <IntegrityPanel linkId={link.id} onClose={() => toggle(setIntegrity, link.id)} />
                          </Collapse>

                          {views.length > 0 && (
                            <button type="button" onClick={() => toggle(setExpanded, link.id)} aria-expanded={isExp} aria-controls={`views-${link.id}`}
                              className="mt-3 inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.15em] px-3 py-1.5 transition-colors"
                              style={{ background: isExp ? "var(--gold-subtle)" : "var(--fill-input)", borderRadius: "var(--r-sm)", color: "var(--gold-dark)" }}>
                              <ChevronDown size={12} aria-hidden className="rv-chevron" />
                              {plural(views.length, "consultation", "consultations")} : {isExp ? tr("masquer le détail") : tr("voir le détail")}
                            </button>
                          )}

                          <Collapse open={isExp && views.length > 0} id={`views-${link.id}`}>
                            <ul className="mt-3 space-y-2" aria-label={tr("Consultations de « {p0} »", { p0: name })}>
                              {views.map((v) => {
                                const fp = v.device_fp || {};
                                return (
                                  <li key={v.id} className="rv-inset p-3">
                                    <div className="flex items-center gap-2 flex-wrap mb-2">
                                      <span className={chip} style={{ background: "var(--gold-subtle)", borderRadius: "var(--r-xs)", color: "var(--text-primary)" }}>
                                        <DeviceIcon deviceType={fp.deviceType || "desktop"} /> {fp.device || tr("Appareil inconnu")}
                                      </span>
                                      <span className={chip} style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xs)", color: "var(--text-secondary)" }}>
                                        <Globe size={11} aria-hidden /> {fp.browser || tr("Navigateur inconnu")}
                                      </span>
                                      {fp.brand && <span className={chip} style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xs)", color: "var(--gold-dark)" }}>{tr("Marque :")}{" "}{fp.brand}{fp.model ? ` ${fp.model}` : ""}</span>}
                                      {fp.os && <span className={chip} style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xs)", color: "var(--text-secondary)" }}>{tr("Système :")}{" "}{fp.os}</span>}
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      {(v.city || v.country) && (
                                        <span className={chip} style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xs)", color: "var(--text-secondary)" }}>
                                          <MapPin size={11} aria-hidden /> {placeLabel(v) || [v.city, v.country].filter(Boolean).join(", ")}
                                        </span>
                                      )}
                                      {v.ip_address && <span className="font-mono text-[11px] px-2 py-1" style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xs)", color: "var(--text-secondary)" }}>{tr("IP :")}{" "}{v.ip_address}</span>}
                                      <span className="md:ms-auto inline-flex items-center gap-1 label-tech w-full md:w-auto">
                                        <Clock size={11} aria-hidden /> {formatDateTime(v.created_date, { dateStyle: "medium", timeStyle: "medium" })}
                                      </span>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          </Collapse>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}

      {sessionsShown && (
        <LinkSessionsDialog key={sessionsShown.id} open={sessionsOpen} link={sessionsShown} documentName={docName(sessionsShown)} recipient={[recipientOf(sessionsShown), sessionsShown.config?.recipient_email].filter((x, k, a) => x && a.indexOf(x) === k).join(", ")}
          onClose={() => setSessionsFor(null)} />
      )}

      {deleteShown && (
        <HistoryDeleteDialog
          key={deleteShown === "all" ? "all" : deleteShown.id}
          open={deleteOpen}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          busy={deleteBusy}
          title={deleteShown === "all" ? tr("SUPPRIMER L'HISTORIQUE") : tr("SUPPRIMER LA PROTECTION")}
          warningText={deleteShown === "all"
            ? tr("{p0} avec leurs codes, leurs demandes et leurs sessions de lecture (les lecteurs sont déconnectés). Le journal de traçabilité est conservé comme preuve. Action irréversible.", { p0: plural(links.length, tr("lien protégé sera supprimé"), tr("liens protégés seront supprimés")) })
            : tr("Ce lien sera supprimé avec ses codes, ses demandes et ses sessions de lecture (le lecteur est déconnecté). Le journal de traçabilité est conservé comme preuve. Action irréversible.")}
        />
      )}
    </div>
  );
}

function PageTitle() {
  return (
    <div>
      <p className="label-tech mb-2">{tr("JOURNAL DES PROTECTIONS")}</p>
      <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{tr("HISTORIQUE DES PROTECTIONS")}</h1>
      <p className="font-body text-[13px] mt-1 max-w-2xl" style={{ color: "var(--text-secondary)" }}>{tr("Chaque protection est tracée ici avec son empreinte invisible, la géolocalisation et l'appareil de chaque lecture. Fermez à distance une session de lecture ou vérifiez qu'aucun événement du journal n'a été altéré.")}</p>
    </div>
  );
}
