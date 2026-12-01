import { useEffect, useState } from "react";
import { Camera, Check, CheckCircle2, Clock, Download, FileText, Inbox, KeyRound, Mail, Printer, Trash2, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import { useLiveRefresh } from "@/lib/realtime";
import { confirmAction } from "@/lib/confirmDialog";
import { formatDateTime } from "@/lib/format";
import { TabBar, SlideSwitch } from "@/components/revone/SlideTabs";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/revone/PageState";
import Dialog from "@/components/lists/Dialog";
import StatusChip from "@/components/lists/StatusChip";
import CopyButton from "@/components/lists/CopyButton";
import RefreshNotice from "@/components/lists/RefreshNotice";
import { useLoader } from "@/components/lists/useLoader";
import { usePresence } from "@/components/lists/usePresence";
import { runBatch, plural } from "@/components/lists/batch";

const FILTERS = [
  { value: "pending", label: "EN ATTENTE", icon: Clock },
  { value: "approved", label: "APPROUVÉES", icon: CheckCircle2 },
  { value: "rejected", label: "REJETÉES", icon: XCircle },
  { value: "all", label: "TOUTES", icon: Inbox },
];
const ORDER = FILTERS.map((f) => f.value);
const STATUS = {
  pending: { tone: "gold", label: "EN ATTENTE", color: "var(--gold)" },
  approved: { tone: "emerald", label: "APPROUVÉE", color: "var(--emerald)" },
  rejected: { tone: "crimson", label: "REJETÉE", color: "var(--crimson)" },
};
const TYPES = {
  access: { label: "ACCÈS AU DOCUMENT", icon: KeyRound },
  download: { label: "TÉLÉCHARGEMENT", icon: Download },
  print: { label: "IMPRESSION", icon: Printer },
  screenshot: { label: "CAPTURE D'ÉCRAN", icon: Camera },
};
const typeOf = (r) => TYPES[r.request_type] || TYPES.access;
const who = (r) => r?.requester_name || r?.requester_email || "Demandeur";

// Demandes, puis nom du document visé par chaque lien (lecture groupée)
async function fetchRequests() {
  const requests = await db.entities.AccessRequest.list("-created_date", 200);
  const ids = [...new Set(requests.map((r) => r.link_id).filter(Boolean))];
  const links = ids.length ? await db.entities.ProtectedLink.filter({ id: { $in: ids } }, { limit: ids.length }) : [];
  const docs = {};
  for (const l of links) docs[l.id] = l.config?.display_name || l.config?.original_name || "";
  return { requests, docs };
}

// Code généré à l'approbation : affiché une seule fois, puis jamais plus (il est haché côté serveur)
function ApproveDialog({ open, request, code, emailed, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} eyebrow="◈ DEMANDE APPROUVÉE" title="CODE D'AUTORISATION" size="sm"
      footer={<button type="button" onClick={onClose} className="btn-primary w-full sm:w-auto"><span>TERMINER</span></button>}>
      <div className="p-4 text-center" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 4 }}>
        <div className="label-tech mb-2">Code généré, affiché une seule fois</div>
        <div className="font-display text-[24px] break-all" style={{ color: "var(--text-primary)", letterSpacing: "0.32em" }}>{code}</div>
        <div className="mt-3 flex justify-center">
          <CopyButton value={code} showLabel label="COPIER LE CODE" successMessage="Code copié" />
        </div>
      </div>

      <dl className="mt-4 p-3 space-y-1 font-body text-[13px]" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)", borderRadius: 4, color: "var(--text-secondary)" }}>
        <div><dt className="inline font-semibold" style={{ color: "var(--text-primary)" }}>Pour : </dt><dd className="inline">{who(request)}</dd></div>
        <div><dt className="inline font-semibold" style={{ color: "var(--text-primary)" }}>E-mail : </dt><dd className="inline break-all">{request?.requester_email}</dd></div>
        <div><dt className="inline font-semibold" style={{ color: "var(--text-primary)" }}>Objet : </dt><dd className="inline">{typeOf(request || {}).label.toLowerCase()}</dd></div>
        {request?.message && <div><dt className="inline font-semibold" style={{ color: "var(--text-primary)" }}>Motif : </dt><dd className="inline">{request.message}</dd></div>}
      </dl>

      <p className="font-body text-[13px] mt-4" style={{ color: "var(--text-secondary)" }}>
        {emailed
          ? <>Le code a été <strong>envoyé par e-mail</strong> au demandeur. </>
          : <>L'e-mail automatique n'a pas pu être livré : <strong>transmettez ce code au demandeur</strong>. </>}
        Il le saisira dans le lecteur sécurisé. Ce code est lié à cette demande et limité dans le temps ; il ne s'affiche qu'<strong>une seule fois</strong>.
      </p>
    </Dialog>
  );
}

export default function Requests() {
  const [filter, setFilter] = useState("pending");
  const [acting, setActing] = useState(null); // { id, kind } de la demande en cours de traitement
  const [approved, setApproved] = useState(null);
  const [approvedShown, approvedOpen] = usePresence(approved);
  const { me, collabLinkToFileMap, sharedFileMap, collaboratedLinkIds } = useCollaboratorFiles();
  const { data, loading, error, staleError, load, setData } = useLoader(fetchRequests, { initial: { requests: [], docs: {} } });
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, ["AccessRequest"]);

  const items = data?.requests || [];
  const docs = data?.docs || {};
  const setItems = (fn) => setData((d) => ({ ...d, requests: fn(d?.requests || []) }));

  // Demandes des liens possédés, suivis en tant qu'associé ou dont on est approbateur désigné
  const visible = me ? items.filter((r) => r.owner_id === me.id || collaboratedLinkIds.includes(r.link_id) || (r.authorized_approver_ids || []).includes(me.id)) : items;
  const countFor = (f) => (f === "all" ? visible.length : visible.filter((r) => r.status === f).length);
  const pendingCount = countFor("pending");

  function canApprove(r) {
    if (!me) return false;
    if (r.owner_id === me.id || (r.authorized_approver_ids || []).includes(me.id)) return true;
    const fileId = collabLinkToFileMap?.[r.link_id];
    return !!(fileId && sharedFileMap?.[fileId]?.permissions?.can_approve_requests);
  }

  // Approbation : le serveur génère le code (haché en base), journalise et l'envoie au demandeur par e-mail
  async function approve(r) {
    setActing({ id: r.id, kind: "approve" });
    try {
      const { code, emailed } = await db.requests.approve(r.id);
      setItems((p) => p.map((x) => (x.id === r.id ? { ...x, status: "approved", responded_at: new Date().toISOString() } : x)));
      setApproved({ request: r, code, emailed });
      load(true);
    } catch (err) {
      toast.error(err?.message || "Approbation impossible.");
      load(true);
    } finally {
      setActing(null);
    }
  }

  async function reject(r) {
    const ok = await confirmAction({
      title: "REJETER LA DEMANDE",
      message: `La demande de ${who(r)} (${typeOf(r).label.toLowerCase()}) sera rejetée.`,
      detail: "Aucun code ne sera émis. Le demandeur pourra formuler une nouvelle demande depuis le lecteur sécurisé.",
      confirmLabel: "REJETER",
      variant: "danger",
    });
    if (!ok) return;
    setActing({ id: r.id, kind: "reject" });
    try {
      await db.requests.reject(r.id);
      setItems((p) => p.map((x) => (x.id === r.id ? { ...x, status: "rejected", responded_at: new Date().toISOString() } : x)));
      toast.success("Demande rejetée.");
    } catch (err) {
      toast.error(err?.message || "Rejet impossible.");
    } finally {
      setActing(null);
      load(true);
    }
  }

  async function remove(list, single) {
    if (!list.length) return;
    const pending = list.filter((r) => r.status === "pending").length;
    const ok = await confirmAction({
      title: single ? "SUPPRIMER LA DEMANDE" : "SUPPRIMER TOUTES LES DEMANDES",
      message: single
        ? `La demande de ${who(list[0])} sera supprimée de la liste.`
        : `${plural(list.length, "demande sera supprimée", "demandes seront supprimées")}, tous statuts confondus.`,
      detail: `Action irréversible.${pending ? ` ${plural(pending, "demande encore en attente ne pourra", "demandes encore en attente ne pourront")} plus être traitée${pending > 1 ? "s" : ""}.` : ""}`,
      confirmLabel: "SUPPRIMER",
      variant: "danger",
    });
    if (!ok) return;
    setActing({ id: single ? list[0].id : "all", kind: "delete" });
    const { done, failed, error: err } = await runBatch(list, (r) => db.entities.AccessRequest.delete(r.id));
    const ids = new Set(done.map((r) => r.id));
    setItems((p) => p.filter((r) => !ids.has(r.id)));
    setActing(null);
    if (failed) toast.error(`${plural(failed, "suppression a échoué", "suppressions ont échoué")}.`, { description: err?.message });
    else toast.success(single ? "◈ Demande supprimée" : `◈ ${plural(done.length, "demande supprimée", "demandes supprimées")}`);
  }

  if (loading) return <PageSkeleton stats={0} rows={6} label="Chargement des demandes d'accès" />;

  const tabs = FILTERS.map((f) => ({ ...f, label: `${f.label} (${countFor(f.value)})` }));

  function renderList(f) {
    const list = visible.filter((r) => (f === "all" ? true : r.status === f));
    if (!list.length) {
      const text = {
        pending: "Aucune demande en attente. Les demandes d'accès, de téléchargement ou d'impression envoyées depuis le lecteur sécurisé apparaîtront ici en temps réel.",
        approved: "Aucune demande approuvée pour le moment.",
        rejected: "Aucune demande rejetée.",
        all: "Personne n'a encore sollicité d'accès ou d'autorisation sur vos documents protégés.",
      }[f];
      return (
        <EmptyState icon={f === "pending" ? CheckCircle2 : Inbox} title={f === "pending" ? "RIEN À TRAITER" : "AUCUNE DEMANDE"} text={text}
          action={f !== "all" && visible.length > 0 ? <button type="button" onClick={() => setFilter("all")} className="btn-secondary">VOIR TOUTES LES DEMANDES</button> : null} />
      );
    }
    return (
      <div role="tabpanel" aria-label={FILTERS.find((x) => x.value === f)?.label}>
        <ul className="rv-card overflow-hidden">
          {list.map((r) => (
            <RequestRow key={r.id} r={r} doc={docs[r.link_id]} canApprove={r.status === "pending" && canApprove(r)} acting={acting}
              onApprove={approve} onReject={reject} onDelete={(x) => remove([x], true)} />
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">◈ FLUX DE DEMANDES D'ACCÈS</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>DEMANDES D'ACCÈS</h1>
          <p className="font-body text-[13px] mt-1 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
            Approuvez une demande pour émettre un code à usage limité, envoyé au demandeur ; rejetez-la pour refuser l'accès.
          </p>
        </div>
        {!error && (
          <div className="flex items-center gap-3 flex-wrap">
            <StatusChip tone={pendingCount ? "gold" : "muted"} icon={Clock}>{pendingCount} EN ATTENTE</StatusChip>
            {visible.length > 0 && (
              <button type="button" onClick={() => remove(visible, false)} disabled={acting !== null} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <Trash2 size={13} aria-hidden /> TOUT SUPPRIMER
              </button>
            )}
          </div>
        )}
      </div>

      {error ? <ErrorState error={error} onRetry={() => load()} title="DEMANDES INDISPONIBLES" /> : (
        <>
          <RefreshNotice error={staleError} onRetry={() => load(true)} />
          <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
            <TabBar label="Filtrer les demandes" items={tabs} value={filter} onChange={setFilter} />
          </div>
          <SlideSwitch value={filter} order={ORDER} render={renderList} />
        </>
      )}

      {approvedShown && <ApproveDialog open={approvedOpen} request={approvedShown.request} code={approvedShown.code} emailed={approvedShown.emailed} onClose={() => setApproved(null)} />}
    </div>
  );
}

function RequestRow({ r, doc, canApprove, acting, onApprove, onReject, onDelete }) {
  const st = STATUS[r.status] || STATUS.pending;
  const type = typeOf(r);
  const busy = acting !== null;
  const mine = acting?.id === r.id;
  return (
    <li className="p-4 md:p-5" style={{ borderBottom: "1px solid var(--rv-border)", borderLeft: `3px solid ${st.color}` }}>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <Mail size={14} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} />
            <span className="font-display text-[14px] break-all" style={{ color: "var(--text-primary)" }}>{r.requester_email}</span>
            {r.requester_name && r.requester_name !== r.requester_email && <span className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{r.requester_name}</span>}
          </div>
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <StatusChip tone={st.tone}>{st.label}</StatusChip>
            <StatusChip tone="muted" icon={type.icon}>{type.label}</StatusChip>
            {doc && (
              <span className="inline-flex items-center gap-1.5 font-body text-[12px] min-w-0" style={{ color: "var(--text-secondary)" }}>
                <FileText size={12} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} /> <span className="truncate">{doc}</span>
              </span>
            )}
          </div>
          {r.message && <p className="font-body text-[13px] mb-2 italic break-words" style={{ color: "var(--text-secondary)" }}>« {r.message} »</p>}
          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap label-tech">
            <span className="inline-flex items-center gap-1"><Clock size={11} aria-hidden /> Reçue le {formatDateTime(r.created_date)}</span>
            {r.status === "approved" && <span className="inline-flex items-center gap-1" style={{ color: "var(--emerald)" }}><KeyRound size={11} aria-hidden /> Code émis{r.responded_at ? ` le ${formatDateTime(r.responded_at)}` : ""}</span>}
            {r.status === "rejected" && r.responded_at && <span className="inline-flex items-center gap-1"><X size={11} aria-hidden /> Rejetée le {formatDateTime(r.responded_at)}</span>}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canApprove && (
            <>
              <button type="button" onClick={() => onApprove(r)} disabled={busy} className="btn-primary inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <Check size={13} aria-hidden style={{ position: "relative", zIndex: 1 }} /><span>{mine && acting.kind === "approve" ? "APPROBATION EN COURS" : "APPROUVER"}</span>
              </button>
              <button type="button" onClick={() => onReject(r)} disabled={busy} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <X size={13} aria-hidden /> {mine && acting.kind === "reject" ? "REJET EN COURS" : "REJETER"}
              </button>
            </>
          )}
          <button type="button" onClick={() => onDelete(r)} disabled={busy} className="rv-iconbtn rv-press" style={{ color: "var(--crimson)" }}
            aria-label={`Supprimer la demande de ${who(r)}`} title="Supprimer la demande">
            <Trash2 size={15} aria-hidden />
          </button>
        </div>
      </div>
    </li>
  );
}
