import { PageBand, EmptyState } from "@/components/shared/brand";
import {
  SHARE_RECIPIENT_TERM,
  SHARE_RECIPIENT_TERM_CAPITALISED,
  SHARE_RECIPIENT_TERM_PLURAL,
  SHARE_RECIPIENT_TERM_PLURAL_CAPITALISED,
} from "@/lib/terms";
import { statusLabel, statusPillClass } from "@/lib/status-labels";
import { EMAIL_FALLBACK_NOTICE } from "@/lib/invitation-email";
import { ModalShell } from "@/components/shared/modal-shell";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useConfirm } from "@/components/shared/use-confirm";
import {
  Share2,
  Key,
  Ban,
  Copy,
  Clock,
  Eye,
  Plus,
  Info,
  X,
  Lock,
  Download,
  RefreshCw,
  Mail,
  FileText,
  Send,
  Receipt,
  Folder,
  History,
  Heart,
} from "lucide-react";
import {
  listLovedOneShareAccess,
  listMyLovedOneShares,
  createLovedOneShare,
  revokeLovedOneShare,
  regenerateAccessCode,
  readShareScope,
} from "@/lib/loved-one.functions";
import { listPrivateVault } from "@/lib/talent-vault.functions";
import { listTalentBillingDocuments } from "@/lib/talent.functions";
import { usePagedList } from "@/lib/pagination";
import { RowActionsMenu } from "@/components/shared/row-actions-menu";
import { LoadMoreRow } from "@/components/shared/load-more";
import { friendlyError } from "@/lib/friendly-error";

export const Route = createFileRoute("/talent/sharing")({
  head: () => ({
    meta: [
      { title: `${SHARE_RECIPIENT_TERM_PLURAL_CAPITALISED} · TalVault Talent` },
      {
        name: "description",
        content: `Manage secure, time-limited sharing with your ${SHARE_RECIPIENT_TERM_PLURAL}.`,
      },
      {
        property: "og:title",
        content: `${SHARE_RECIPIENT_TERM_PLURAL_CAPITALISED} · TalVault Talent`,
      },
      {
        property: "og:description",
        content: `Manage secure, time-limited sharing with your ${SHARE_RECIPIENT_TERM_PLURAL}.`,
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { doc?: string } =>
    typeof search.doc === "string" && /^[0-9a-f-]{36}$/i.test(search.doc)
      ? { doc: search.doc }
      : {},
  component: SharingPage,
});

/** One of the caller's trusted-contact shares, as listed by the server. */
type MyShare = Awaited<ReturnType<typeof listMyLovedOneShares>>[number];
type VaultData = Awaited<ReturnType<typeof listPrivateVault>>;
type VaultFolder = VaultData["folders"][number];
type VaultDoc = VaultData["documents"][number];

type FreshShare = {
  link: string;
  code: string;
  email: { sent: boolean; reason?: string };
  recipient: string;
};

function SharingPage() {
  const { confirm, dialog: confirmDialog } = useConfirm();
  const load = useServerFn(listMyLovedOneShares);
  const revoke = useServerFn(revokeLovedOneShare);
  const regen = useServerFn(regenerateAccessCode);
  const [historyShare, setHistoryShare] = useState<MyShare | null>(null);
  const qc = useQueryClient();
  // "Share with a trusted contact" from a vault document opens the new-share
  // form with that document already chosen.
  const { doc: docParam } = Route.useSearch();
  const navigate = useNavigate();
  const [initialDocId, setInitialDocId] = useState<string | undefined>(docParam);
  const [showModal, setShowModal] = useState(!!docParam);
  const [prefill, setPrefill] = useState<{
    name: string;
    email: string;
    relationship: string;
  } | null>(null);
  const [fresh, setFresh] = useState<FreshShare | null>(null);
  const [codeModal, setCodeModal] = useState<FreshShare | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["talent", "loved-shares"],
    queryFn: () => load(),
  });

  async function onRevoke(id: string) {
    const ok = await confirm({
      title: "Revoke this share?",
      body: "The link stops working immediately.",
      confirmLabel: "Revoke share",
      destructive: true,
    });
    if (!ok) return;
    try {
      await revoke({ data: { id } });
      toast.success("Share revoked");
      void qc.invalidateQueries({ queryKey: ["talent", "loved-shares"] });
    } catch (e) {
      toast.error(friendlyError(e, "Failed to revoke"));
    }
  }

  async function onRegen(s: MyShare) {
    const ok = await confirm({
      title: "Issue a new access code?",
      body: `The previous code stops working immediately. Give ${s.loved_one_name ?? s.loved_one_email} the new code yourself. Codes are never sent by email.`,
      confirmLabel: "Issue new code",
    });
    if (!ok) return;
    try {
      const res = await regen({ data: { id: s.id } });
      const email: { sent: boolean; reason?: string } = res?.email ?? { sent: false };
      setCodeModal({
        link: `${window.location.origin}/loved-one/${s.token}`,
        code: res.access_code,
        email,
        recipient: s.loved_one_name ?? s.loved_one_email,
      });
      if (email.sent) {
        toast.success(
          `New code issued — we emailed the unchanged link to your ${SHARE_RECIPIENT_TERM}.`,
        );
      } else {
        toast.warning(
          "New code issued, but no email was sent — copy the link and send it yourself.",
        );
      }
      void qc.invalidateQueries({ queryKey: ["talent", "loved-shares"] });
    } catch (e) {
      toast.error(friendlyError(e, "Failed to regenerate code"));
    }
  }

  const sharePage = usePagedList(data ?? []);

  function copyLink(token: string) {
    void navigator.clipboard
      .writeText(`${window.location.origin}/loved-one/${token}`)
      .then(() => toast.success("Link copied"))
      .catch((e: unknown) =>
        toast.error(friendlyError(e, "We couldn't copy the link. Please try again.")),
      );
  }

  return (
    <>
      {confirmDialog}
      <PageBand
        icon={<Heart />}
        title={SHARE_RECIPIENT_TERM_PLURAL_CAPITALISED}
        subtitle={
          <>
            Share private documents with a {SHARE_RECIPIENT_TERM} using a secure link that expires,
            plus a one-time access code.
          </>
        }
        tour="talent-share-new"
        actions={
          <button
            className="tvp-primary"
            onClick={() => {
              setPrefill(null);
              setShowModal(true);
            }}
          >
            <Share2 className="h-4 w-4" /> Add a {SHARE_RECIPIENT_TERM}
          </button>
        }
      />

      <div className="tvp-callout tv-tint-green">
        <div className="tvp-callout-icon tv-icon-tile tv-icon-green">
          <Key className="h-4 w-4" />
        </div>
        <div>
          <strong>Two-factor by design.</strong>{" "}
          <span className="tvp-muted">
            The link goes to your {SHARE_RECIPIENT_TERM} by email; the access code never does. Give
            them the code yourself (call or message) so an intercepted inbox alone can't open your
            documents.
          </span>
        </div>
      </div>

      {fresh && <FreshSharePanel fresh={fresh} onDismiss={() => setFresh(null)} />}

      <div className="tvp-card">
        {isLoading ? (
          <p className="tvp-muted" style={{ padding: 16 }}>
            Loading…
          </p>
        ) : (data ?? []).length === 0 ? (
          <EmptyState
            icon={<Share2 />}
            tint="peach"
            title={<>No {SHARE_RECIPIENT_TERM_PLURAL} yet</>}
          >
            Share selected documents with someone you trust — like a parent, partner or accountant.
            You choose what they see and for how long.
          </EmptyState>
        ) : (
          <div className="tvp-table-wrap">
            <table className="tvp-table" data-tour="talent-share-table">
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Scope</th>
                  <th>Access</th>
                  <th>Expires</th>
                  <th>Views</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sharePage.visible.map((s) => {
                  const now = Date.now();
                  const exp = new Date(s.expires_at).getTime();
                  const revoked = !!s.revoked_at || s.is_active === false;
                  const expired = exp < now;
                  const locked = !!s.locked_at;
                  const status = revoked
                    ? "revoked"
                    : expired
                      ? "expired"
                      : locked
                        ? "locked"
                        : exp - now < 3 * 86400_000
                          ? "expiring"
                          : "active";
                  const scope =
                    s.share_kind === "billing"
                      ? "Quotes & invoices"
                      : s.share_kind === "document"
                        ? "1 document"
                        : `${readShareScope(s.scope).private_folder_ids.length} folder(s)`;
                  return (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.loved_one_name ?? s.loved_one_email}</strong>
                        <div className="tvp-muted" style={{ fontSize: 11, marginTop: 2 }}>
                          {s.loved_one_email}
                          {s.relationship ? ` · ${s.relationship}` : ""}
                          {s.email_sent_at ? " · emailed" : ""}
                        </div>
                        {!s.email_sent_at && (
                          <div
                            className="tvp-muted"
                            style={{
                              fontSize: 11,
                              marginTop: 2,
                              color: "var(--st-warn-fg, var(--tvp-amber))",
                            }}
                            title={EMAIL_FALLBACK_NOTICE}
                          >
                            No email sent — share the link yourself
                          </div>
                        )}
                      </td>
                      <td>{scope}</td>
                      <td>
                        <span
                          className={`tvp-status ${s.permission === "download" ? "tvp-green" : "tvp-amber"}`}
                        >
                          {s.permission === "download" ? "Download" : "View only"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <Clock className="h-3 w-3" />{" "}
                          {new Date(s.expires_at).toLocaleDateString()}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <Eye className="h-3 w-3" /> {s.view_count ?? 0}
                        </div>
                      </td>
                      <td>
                        <span className={statusPillClass("share", status)}>
                          {statusLabel("share", status)}
                        </span>
                      </td>
                      <td>
                        <div className="tvp-row-actions">
                          <RowActionsMenu
                            actions={[
                              !revoked &&
                                !expired && {
                                  key: "copy",
                                  label: "Copy link",
                                  icon: Copy,
                                  onSelect: () => copyLink(s.token),
                                },
                              !revoked &&
                                !expired && {
                                  key: "regen",
                                  label: "New access code",
                                  icon: RefreshCw,
                                  onSelect: () => onRegen(s),
                                },
                              (revoked || expired) && {
                                key: "reshare",
                                label: "Reshare with this person",
                                icon: Send,
                                onSelect: () => {
                                  setPrefill({
                                    name: s.loved_one_name ?? "",
                                    email: s.loved_one_email ?? "",
                                    relationship: s.relationship ?? "",
                                  });
                                  setShowModal(true);
                                },
                              },
                              {
                                key: "history",
                                label: "Access history",
                                icon: History,
                                title: "Every time they opened or downloaded something",
                                onSelect: () => setHistoryShare(s),
                              },
                              !revoked && {
                                key: "revoke",
                                label: "Revoke access",
                                icon: Ban,
                                destructive: true,
                                separatorBefore: true,
                                onSelect: () => onRevoke(s.id),
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <LoadMoreRow
                  colSpan={7}
                  noun="shares"
                  shown={sharePage.shown}
                  total={sharePage.total}
                  hasMore={sharePage.hasMore}
                  onLoadMore={sharePage.loadMore}
                />
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <NewShareModal
          prefill={prefill}
          initialDocId={initialDocId}
          onClose={() => {
            setShowModal(false);
            setInitialDocId(undefined);
            if (docParam) navigate({ to: "/talent/sharing", search: {}, replace: true });
          }}
          onCreated={(f) => {
            setShowModal(false);
            setInitialDocId(undefined);
            setFresh(f);
            void qc.invalidateQueries({ queryKey: ["talent", "loved-shares"] });
          }}
        />
      )}

      {historyShare && (
        <ShareAccessHistoryModal share={historyShare} onClose={() => setHistoryShare(null)} />
      )}

      {codeModal && <AccessCodeModal fresh={codeModal} onClose={() => setCodeModal(null)} />}
    </>
  );
}

function FreshSharePanel({ fresh, onDismiss }: { fresh: FreshShare; onDismiss: () => void }) {
  const [showCode, setShowCode] = useState(false);
  return (
    <>
      <div className="tvp-callout" style={{ background: "#EFF6FF", borderColor: "#BFDBFE" }}>
        <div className="tvp-callout-icon">
          <Info className="h-4 w-4" />
        </div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <strong>Share ready for {fresh.recipient}.</strong>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="tvp-secondary"
              onClick={() => {
                void navigator.clipboard
                  .writeText(fresh.link)
                  .then(() => toast.success("Link copied"))
                  .catch((e: unknown) =>
                    toast.error(friendlyError(e, "We couldn't copy the link. Please try again.")),
                  );
              }}
            >
              <Copy className="h-4 w-4" /> Copy link
            </button>
            <button className="tvp-primary" onClick={() => setShowCode(true)}>
              <Lock className="h-4 w-4" /> View access code
            </button>
          </div>
        </div>
        <button title="Dismiss" className="tvp-mini-btn" onClick={onDismiss} aria-label="Dismiss">
          <X className="h-4 w-4" />
        </button>
      </div>
      {showCode && <AccessCodeModal fresh={fresh} onClose={() => setShowCode(false)} />}
    </>
  );
}

function AccessCodeModal({ fresh, onClose }: { fresh: FreshShare; onClose: () => void }) {
  return (
    <ModalShell onClose={onClose} maxWidth={480}>
      <div className="tvp-modal-head">
        <h2 className="tvp-h2">
          <Lock className="h-4 w-4" /> Access code
        </h2>
        <button title="Close" className="tvp-mini-btn" onClick={onClose} aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="tvp-modal-body">
        <div className="tvp-secret">
          <div className="tvp-secret-head">Shown once — copy it now</div>
          <div className="tvp-secret-body">
            <code className="tvp-secret-code">{fresh.code}</code>
            <button
              className="tvp-primary"
              onClick={() => {
                void navigator.clipboard
                  .writeText(fresh.code)
                  .then(() => toast.success("Access code copied"))
                  .catch((e: unknown) =>
                    toast.error(
                      friendlyError(e, "We couldn't copy the access code. Please try again."),
                    ),
                  );
              }}
            >
              <Copy className="h-4 w-4" /> Copy
            </button>
          </div>
          <p className="tvp-secret-note">
            Send this to {fresh.recipient} <strong>separately from the link</strong> — by phone or
            message. We never include it in email. If it's lost, issue a new code from the table.
          </p>
        </div>

        <div style={{ marginTop: 18 }}>
          <span className="tvp-field-label">Magic link</span>
          <div className="tvp-link-row">
            <input readOnly value={fresh.link} aria-label="Share link" />
            <button
              className="tvp-secondary"
              onClick={() => {
                void navigator.clipboard
                  .writeText(fresh.link)
                  .then(() => toast.success("Link copied"))
                  .catch((e: unknown) =>
                    toast.error(friendlyError(e, "We couldn't copy the link. Please try again.")),
                  );
              }}
            >
              <Copy className="h-4 w-4" /> Copy link
            </button>
          </div>
        </div>

        <div className="tvp-status-line">
          <Mail className="h-3.5 w-3.5" style={{ flex: "0 0 auto", marginTop: 2 }} />
          <span>
            {fresh.email.sent
              ? `Notification email sent to your ${SHARE_RECIPIENT_TERM} (link only, no code).`
              : fresh.email.reason === "email_not_configured" ||
                  fresh.email.reason === "domain_unverified"
                ? EMAIL_FALLBACK_NOTICE
                : fresh.email.reason === "regenerated"
                  ? "New code issued. The link is unchanged."
                  : "Notification email wasn't sent — copy the link and send it yourself."}
          </span>
        </div>
      </div>
      <div className="tvp-modal-foot">
        <button className="tvp-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </ModalShell>
  );
}

const SHARE_DURATION_OPTIONS = [7, 30, 90, 180, 365] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function NewShareModal({
  onClose,
  onCreated,
  prefill,
  initialDocId,
}: {
  onClose: () => void;
  onCreated: (f: FreshShare) => void;
  prefill?: { name: string; email: string; relationship: string } | null;
  initialDocId?: string;
}) {
  const loadVault = useServerFn(listPrivateVault);
  const loadBilling = useServerFn(listTalentBillingDocuments);
  const create = useServerFn(createLovedOneShare);
  const { data: vault, isLoading } = useQuery({
    queryKey: ["talent", "private-vault"],
    queryFn: () => loadVault(),
  });
  const { data: billing } = useQuery({
    queryKey: ["talent", "billing-documents"],
    queryFn: () => loadBilling(),
  });
  const hasBilling = (billing?.documents?.length ?? 0) > 0;

  const [name, setName] = useState(prefill?.name ?? "");
  const [email, setEmail] = useState(prefill?.email ?? "");
  const [rel, setRel] = useState(prefill?.relationship ?? "");
  const [days, setDays] = useState(30);
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<"folders" | "document" | "billing">(
    initialDocId ? "document" : "folders",
  );
  const [permission, setPermission] = useState<"view" | "download">("view");
  const [sendEmail, setSendEmail] = useState(true);
  const [folderIds, setFolderIds] = useState<Set<string>>(new Set());
  const [docId, setDocId] = useState<string>(initialDocId ?? "");
  const [docSearch, setDocSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const folders: VaultFolder[] = useMemo(() => vault?.folders ?? [], [vault]);
  const allDocs: VaultDoc[] = useMemo(() => vault?.documents ?? [], [vault]);
  const childrenOf = useMemo(() => {
    const m = new Map<string | null, VaultFolder[]>();
    for (const f of folders) {
      const k = f.parent_id ?? null;
      m.set(k, [...(m.get(k) ?? []), f]);
    }
    return m;
  }, [folders]);
  const descendants = (id: string): string[] => {
    const out: string[] = [];
    const queue = [id];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const c of childrenOf.get(cur) ?? []) {
        out.push(c.id);
        queue.push(c.id);
      }
    }
    return out;
  };
  const docCount = useMemo(() => {
    const direct = new Map<string | null, number>();
    for (const d of allDocs) direct.set(d.folder_id, (direct.get(d.folder_id) ?? 0) + 1);
    return direct;
  }, [allDocs]);
  const totalCount = (id: string) =>
    [id, ...descendants(id)].reduce((n, fid) => n + (docCount.get(fid) ?? 0), 0);
  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    const list = q ? allDocs.filter((d) => d.name.toLowerCase().includes(q)) : allDocs;
    return list.slice(0, 50);
  }, [allDocs, docSearch]);

  const allIds = folders.map((f) => f.id);
  const allSelected = allIds.length > 0 && allIds.every((id) => folderIds.has(id));

  function toggleFolder(id: string) {
    const next = new Set(folderIds);
    const ids = [id, ...descendants(id)];
    if (next.has(id)) ids.forEach((x) => next.delete(x));
    else ids.forEach((x) => next.add(x));
    setFolderIds(next);
  }

  const emailValid = EMAIL_RE.test(email.trim());
  const scopeChosen =
    kind === "billing" ? hasBilling : kind === "folders" ? folderIds.size > 0 : !!docId;
  const canShare = !!name.trim() && emailValid && scopeChosen && !saving;

  async function save() {
    if (!canShare) return;
    setSaving(true);
    try {
      const res = await create({
        data: {
          loved_one_name: name.trim(),
          loved_one_email: email.trim(),
          relationship: rel.trim() || undefined,
          days,
          share_kind: kind,
          permission,
          send_email: sendEmail,
          private_folder_ids: kind === "folders" ? Array.from(folderIds) : [],
          private_document_ids: kind === "document" ? [docId] : [],
          note: note.trim() || undefined,
        },
      });
      if (res.allowance_notice) toast.info(res.allowance_notice, { duration: 10_000 });
      onCreated({
        link: `${window.location.origin}/loved-one/${res.token}`,
        code: res.access_code,
        email: res.email,
        recipient: name.trim(),
      });
    } catch (e) {
      toast.error(friendlyError(e, "Failed to create share"));
    } finally {
      setSaving(false);
    }
  }

  const renderFolder = (f: VaultFolder, depth: number): React.ReactNode => {
    const n = totalCount(f.id);
    const kids = childrenOf.get(f.id) ?? [];
    return (
      <li key={f.id}>
        <label className="tvp-share-folder-row" style={{ paddingLeft: 12 + depth * 24 }}>
          <input
            type="checkbox"
            className="tvp-check"
            checked={folderIds.has(f.id)}
            onChange={() => toggleFolder(f.id)}
          />
          <Folder className="h-4 w-4 tvp-share-folder-icon" aria-hidden />
          <span className="tvp-share-folder-name">{f.name}</span>
          <span className="tvp-muted tvp-share-folder-count">
            {n} {n === 1 ? "document" : "documents"}
          </span>
        </label>
        {kids.length > 0 && <ul>{kids.map((k) => renderFolder(k, depth + 1))}</ul>}
      </li>
    );
  };

  const kinds: Array<{ id: "folders" | "document" | "billing"; label: string }> = [
    { id: "folders", label: "Whole folders" },
    { id: "document", label: "A single document" },
    ...(hasBilling ? [{ id: "billing" as const, label: "Quotes & invoices" }] : []),
  ];

  return (
    <ModalShell
      onClose={onClose}
      maxWidth={680}
      labelledBy="tvp-share-title"
      className="tvp-modal-scroll"
    >
      <div className="tvp-modal-head">
        <h2 className="tvp-h2" id="tvp-share-title">
          Share with a {SHARE_RECIPIENT_TERM}
        </h2>
        <button type="button" aria-label="Close" className="tvp-mini-btn" onClick={onClose}>
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="tvp-modal-body">
        <div className="tvp-form-grid tvp-share-fields">
          <div className="tvp-form-group" data-tour="share-recipient">
            <label htmlFor="share-name">{SHARE_RECIPIENT_TERM_CAPITALISED} name</label>
            <input
              id="share-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sarah Mokoena"
            />
          </div>
          <div className="tvp-form-group">
            <label htmlFor="share-email">Email</label>
            <input
              id="share-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@email.com"
              aria-describedby="share-email-help"
            />
            <span id="share-email-help" className="tvp-field-help">
              {email.trim() && !emailValid
                ? "Enter a valid email address."
                : "We'll email them a secure link."}
            </span>
          </div>
          <div className="tvp-form-group">
            <label htmlFor="share-rel">Relationship</label>
            <input
              id="share-rel"
              value={rel}
              onChange={(e) => setRel(e.target.value)}
              placeholder="Spouse, Sibling, Adviser…"
            />
          </div>
          <div className="tvp-form-group">
            <label htmlFor="share-days">Access duration</label>
            <select id="share-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {SHARE_DURATION_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  {d === 365 ? "1 year" : `${d} days`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <h3 className="tvp-share-section" data-tour="share-scope">
          What are you sharing?
        </h3>
        <div className="tvp-share-seg" role="tablist" aria-label="What are you sharing?">
          {kinds.map((k) => (
            <button
              key={k.id}
              type="button"
              role="tab"
              aria-selected={kind === k.id}
              className={`tvp-tab ${kind === k.id ? "tvp-active" : ""}`}
              onClick={() => setKind(k.id)}
            >
              {k.label}
            </button>
          ))}
        </div>

        {kind === "billing" ? (
          <p className="tvp-field-help">
            Shares the quotes and invoices your agency has shared with you — the same set you see on
            Budget &amp; Income. They open as read-only records, not downloadable files.
          </p>
        ) : kind === "folders" ? (
          isLoading ? (
            <p className="tvp-muted">Loading vault…</p>
          ) : folders.length === 0 ? (
            <p className="tvp-muted">Your Private Vault has no folders yet.</p>
          ) : (
            <div className="tvp-share-list">
              <label className="tvp-share-folder-row tvp-share-all">
                <input
                  type="checkbox"
                  className="tvp-check"
                  checked={allSelected}
                  onChange={() => setFolderIds(allSelected ? new Set() : new Set(allIds))}
                />
                <span className="tvp-share-folder-name">Select all folders</span>
              </label>
              <ul>{(childrenOf.get(null) ?? []).map((f) => renderFolder(f, 0))}</ul>
            </div>
          )
        ) : (
          <div>
            <div className="tvp-form-group">
              <input
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Search your documents…"
                aria-label="Search your documents"
              />
            </div>
            <div className="tvp-share-list">
              {filteredDocs.length === 0 ? (
                <p className="tvp-muted" style={{ padding: 12 }}>
                  No documents match your search — try a different term.
                </p>
              ) : (
                <ul>
                  {filteredDocs.map((d) => (
                    <li key={d.id}>
                      <label className="tvp-share-folder-row">
                        <input
                          type="radio"
                          name="single-doc"
                          className="tvp-check"
                          checked={docId === d.id}
                          onChange={() => setDocId(d.id)}
                        />
                        <FileText className="h-4 w-4 tvp-share-folder-icon" aria-hidden />
                        <span className="tvp-share-folder-name">{d.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <h3 className="tvp-share-section" data-tour="share-permission">
          What can they do?
        </h3>
        <div className="tvp-share-seg" role="tablist" aria-label="What can they do?">
          {(
            [
              { id: "view", label: "View only (watermarked)" },
              { id: "download", label: "View & download" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={permission === p.id}
              className={`tvp-tab ${permission === p.id ? "tvp-active" : ""}`}
              onClick={() => setPermission(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <p className="tvp-field-help">
          {permission === "view"
            ? "Documents open in a watermarked viewer stamped with their email and the time. Downloads are blocked on the server, not just hidden."
            : "They can save copies of these documents to their own device."}
        </p>

        <div className="tvp-form-group" style={{ marginTop: 16 }}>
          <label htmlFor="share-note">Optional note</label>
          <textarea
            id="share-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Something to tell the recipient."
          />
        </div>

        <label className="tvp-share-folder-row tvp-share-plain">
          <input
            type="checkbox"
            className="tvp-check"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
          />
          <span>
            Email the link to {name.trim() || `your ${SHARE_RECIPIENT_TERM}`} (the access code is
            never emailed)
          </span>
        </label>
      </div>
      <div className="tvp-modal-foot">
        <button type="button" className="tvp-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="tvp-primary" disabled={!canShare} onClick={save}>
          {saving ? "Sharing…" : "Share"}
        </button>
      </div>
    </ModalShell>
  );
}

const ACCESS_EVENT_LABEL: Record<string, string> = {
  successful_code: "Entered the access code",
  opened: "Opened the share",
  view: "Viewed a document",
  download: "Downloaded a document",
};

/** Real access history for one share: who reached what, and exactly when. */
function ShareAccessHistoryModal({ share, onClose }: { share: MyShare; onClose: () => void }) {
  const loadHistory = useServerFn(listLovedOneShareAccess);
  const { data, isLoading } = useQuery({
    queryKey: ["talent", "share-access", share.id],
    queryFn: () => loadHistory({ data: { share_id: share.id } }),
  });
  const rows = data ?? [];

  return (
    <ModalShell onClose={onClose} maxWidth={560} labelledBy="share-history-title">
      <h2 className="tvp-h2" id="share-history-title">
        Access history — {share.loved_one_name ?? share.loved_one_email}
      </h2>
      <p className="tvp-muted" style={{ marginTop: 6, fontSize: 13 }}>
        Every time this person entered the access code, opened the share, or viewed or downloaded
        one of your documents.
      </p>

      <div style={{ marginTop: 16, maxHeight: 340, overflowY: "auto" }}>
        {isLoading && <div className="tvp-muted">Loading…</div>}
        {!isLoading && rows.length === 0 && (
          <div className="tvp-muted" style={{ padding: "18px 0" }}>
            They haven't opened anything yet.
          </div>
        )}
        {rows.map((r) => (
          <div
            key={r.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              padding: "10px 0",
              borderBottom: "1px solid var(--border)",
            }}
          >
            <div>
              <strong style={{ fontSize: 13 }}>{ACCESS_EVENT_LABEL[r.event] ?? r.event}</strong>
              {r.document_name && (
                <div className="tvp-muted" style={{ fontSize: 12, marginTop: 2 }}>
                  {r.document_name}
                </div>
              )}
            </div>
            <div className="tvp-muted" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
              {new Date(r.created_at).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
        <button type="button" className="tvp-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </ModalShell>
  );
}
