import { AGENCY_INVITE_SLOTS, agencyInviteAsksForDocuments } from "@/lib/agency-invite-slots";
import { NameFields } from "@/components/shared/name-fields";
import { joinName, nameComplete, splitName } from "@/lib/person-name";
import { useId } from "react";
import {
  duplicateOnboardingName,
  onboardingPanelDocuments,
  onboardingSession,
  rememberOnboardingSession,
} from "@/lib/onboarding-documents";
import { BlockedOnboardingDocument } from "@/components/shared/blocked-onboarding-document";
import { quarantineReason } from "@/lib/document-quarantine";
import {
  deleteStagedOnboardingDocument,
  listStagedOnboardingDocuments,
  stageOnboardingDocument,
} from "@/lib/onboarding-staging.functions";
import { InviteEmailFieldError, useInviteEmailCheck } from "@/components/shared/invite-email-check";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { InvitationTypeField } from "@/components/admin/invitation-type-field";
import { TalentInviteForm } from "@/components/admin/talent-invite-form";
import type { InvitationType } from "@/lib/invitation-filters";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  createAgencyInvitationDraft,
  updateAgencyInvitationDraft,
  finalizeAgencyInvitation,
  listAgencyInvitations,
  listComplianceDocuments,
  recordComplianceDocument,
  deleteComplianceDocument,
} from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, CheckCircle2, Upload, Trash2, FileText, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { phoneError } from "@/lib/phone";
import { sendAgencyInvitationEmail } from "@/lib/invitation-email.functions";
import {
  EMAIL_FALLBACK_NOTICE,
  missingMergeFields,
  wordingIssues,
  type AdminInviteWording,
} from "@/lib/invitation-email";
import {
  getAdminInviteEmailContext,
  saveAdminInviteWording,
} from "@/lib/admin-invite-email.functions";
import { InviteEmailReview } from "@/components/admin/invite-email-review";
import { InviteSteps, previewExpiry } from "@/components/admin/invite-steps";
import { friendlyError } from "@/lib/friendly-error";
import { isUuid } from "@/lib/ids";
import { BulkInvitePanel, InviteModeChoice } from "@/components/shared/bulk-invite-panel";

export const Route = createFileRoute("/admin/invitations/new")({
  validateSearch: (
    raw: Record<string, unknown>,
  ): { draft?: string; type?: InvitationType; mode?: "bulk"; batch?: string } => ({
    ...(typeof raw.draft === "string" && raw.draft ? { draft: raw.draft } : {}),
    ...(raw.type === "agency" || raw.type === "talent" ? { type: raw.type } : {}),
    ...(raw.mode === "bulk" ? { mode: "bulk" as const } : {}),
    ...(typeof raw.batch === "string" && isUuid(raw.batch) ? { batch: raw.batch } : {}),
  }),
  head: () => ({
    meta: [
      { title: "New invitation · TalVault Admin" },
      {
        name: "description",
        content: "Invite an agency or independent talent to TalVault.",
      },
    ],
  }),
  component: NewInvitationRoute,
});

type BusinessType = "formal" | "informal";

const SLOTS = AGENCY_INVITE_SLOTS;

function daysUntil(iso?: string | null) {
  if (!iso) return 14;
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 3600 * 1000));
  return d >= 1 && d <= 60 ? d : 14;
}

function NewInvitationRoute() {
  const { draft, type, mode, batch } = Route.useSearch();
  const nav = useNavigate();
  const choose = (t: InvitationType) =>
    void nav({ to: "/admin/invitations/new", search: { type: t }, replace: true });

  // A saved agency draft keeps its type; to change it, delete the draft.
  if (draft) return <AgencyInviteForm typeSlot={<InvitationTypeField value="agency" locked />} />;
  if (type) {
    // "Invite one" is the existing form; "Upload a list" is the bulk option of the same flow.
    const slot = (
      <>
        <InvitationTypeField value={type} onChange={choose} />
        <InviteModeChoice
          value={mode === "bulk" ? "bulk" : "one"}
          onChange={(m) =>
            void nav({
              to: "/admin/invitations/new",
              search: m === "bulk" ? { type, mode: "bulk" } : { type },
              replace: true,
            })
          }
        />
      </>
    );
    if (mode === "bulk")
      return (
        <>
          <div className="tvp-topbar">
            <div>
              <Link to="/admin/invitations" className="tvp-link tvp-back-link">
                <ArrowLeft className="h-3 w-3" /> Back to invitations
              </Link>
              <h1 className="tvp-h1">New invitation</h1>
              <div className="tvp-subtitle">
                Upload a list to invite several {type === "agency" ? "agencies" : "talent"} at once.
              </div>
            </div>
          </div>
          <div className="tvp-card tvp-panel">
            {slot}
            <BulkInvitePanel
              key={type}
              portal="admin"
              kind={type}
              batchId={batch}
              onBatch={(id) =>
                void nav({
                  to: "/admin/invitations/new",
                  search: id ? { type, mode: "bulk", batch: id } : { type, mode: "bulk" },
                  replace: true,
                })
              }
            />
          </div>
        </>
      );
    return type === "agency" ? (
      <AgencyInviteForm typeSlot={slot} />
    ) : (
      <TalentInviteForm typeSlot={slot} />
    );
  }

  return (
    <>
      <div className="tvp-topbar">
        <div>
          <Link to="/admin/invitations" className="tvp-link tvp-back-link">
            <ArrowLeft className="h-3 w-3" /> Back to invitations
          </Link>
          <h1 className="tvp-h1">New invitation</h1>
          <div className="tvp-subtitle">
            Choose who you're inviting. The rest of the form follows from that choice.
          </div>
        </div>
      </div>
      <div className="tvp-card tvp-panel">
        <InvitationTypeField value={null} onChange={choose} />
      </div>
    </>
  );
}

function AgencyInviteForm({ typeSlot }: { typeSlot: ReactNode }) {
  const a11yId = useId();
  const { draft: draftIdFromUrl } = Route.useSearch();
  const nav = useNavigate();
  const qc = useQueryClient();

  const createDraftFn = useServerFn(createAgencyInvitationDraft);
  const updateDraftFn = useServerFn(updateAgencyInvitationDraft);
  const finalizeFn = useServerFn(finalizeAgencyInvitation);
  const sendAgencyEmailFn = useServerFn(sendAgencyInvitationEmail);
  const listInvsFn = useServerFn(listAgencyInvitations);
  const listDocsFn = useServerFn(listComplianceDocuments);
  const recordDocFn = useServerFn(recordComplianceDocument);
  const deleteDocFn = useServerFn(deleteComplianceDocument);
  const stageFn = useServerFn(stageOnboardingDocument);
  const listStagedFn = useServerFn(listStagedOnboardingDocuments);
  const deleteStagedFn = useServerFn(deleteStagedOnboardingDocument);
  // Files uploaded before the first Save draft are staged under this id.
  const [onboardingSessionId] = useState(() => onboardingSession(draftIdFromUrl));

  const [draftId, setDraftId] = useState<string>(draftIdFromUrl || "");
  const [step, setStep] = useState<"details" | "review">("details");
  const [wording, setWording] = useState<AdminInviteWording | null>(null);
  const saveWordingFn = useServerFn(saveAdminInviteWording);
  const ctxFn = useServerFn(getAdminInviteEmailContext);
  const ctxQ = useQuery({
    queryKey: ["admin", "invite-email-context", "agency", draftId],
    queryFn: () => ctxFn({ data: { kind: "agency", id: draftId } }),
    enabled: !!draftId,
  });
  useEffect(() => {
    if (ctxQ.data?.saved) setWording(ctxQ.data.saved);
  }, [ctxQ.data?.saved?.subject, ctxQ.data?.saved?.greeting, ctxQ.data?.saved?.message]);

  // Details
  const [agencyName, setAgencyName] = useState("");
  const [contactFirst, setContactFirst] = useState("");
  const [contactSurname, setContactSurname] = useState("");
  // Stored as one contact name, as before.
  const contact = joinName(contactFirst, contactSurname);
  const [email, setEmail] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType | "">("");
  const [expiryDays, setExpiryDays] = useState(14);
  const [regContact, setRegContact] = useState("");
  const [regMobile, setRegMobile] = useState("");

  // Hydrate from the stored draft when one is opened.
  const invQ = useQuery({
    queryKey: ["admin", "invitations"],
    queryFn: () => listInvsFn(),
    enabled: !!draftIdFromUrl,
  });
  const draftRow = (invQ.data ?? []).find((i) => i.id === draftIdFromUrl);

  useEffect(() => {
    if (!draftRow) return;
    setAgencyName(draftRow.agency_name ?? "");
    const parts = splitName(draftRow.contact_person);
    setContactFirst(parts.first);
    setContactSurname(parts.surname);
    setEmail(draftRow.email ?? "");
    setBusinessType((draftRow.business_type as BusinessType) ?? "");
    setRegContact(draftRow.registered_contact_number ?? "");
    setRegMobile(draftRow.registered_mobile_number ?? "");
    setExpiryDays(daysUntil(draftRow.expires_at));
    setDraftId(draftRow.id);
  }, [draftRow?.id]);

  const createDraftM = useMutation({
    mutationFn: () =>
      createDraftFn({
        data: {
          agency_name: agencyName,
          contact_person: contact || undefined,
          email,
          business_type: businessType as BusinessType,
          expiry_days: expiryDays,
          onboarding_session_id: onboardingSessionId,
        },
      }),
    onSuccess: (row) => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      rememberOnboardingSession(row.id, onboardingSessionId);
      setDraftId(row.id);
      toast.success("Draft saved. You can keep editing it until you send.");
      void nav({ to: "/admin/invitations/new", search: { draft: row.id }, replace: true });
    },
    onError: (e: unknown) => toast.error(friendlyError(e, "Failed to save draft")),
  });

  const updateDraftM = useMutation({
    mutationFn: () =>
      updateDraftFn({
        data: {
          id: draftId,
          agency_name: agencyName,
          contact_person: contact,
          email,
          business_type: (businessType || undefined) as BusinessType | undefined,
          expiry_days: expiryDays,
          registered_contact_number: regContact,
          registered_mobile_number: regMobile,
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Draft updated.");
    },
    onError: (e: unknown) => toast.error(friendlyError(e, "Failed to update draft")),
  });

  const [phoneTouched, setPhoneTouched] = useState(false);
  const [phoneSubmitAttempted, setPhoneSubmitAttempted] = useState(false);

  const docsQ = useQuery({
    queryKey: ["admin", "compliance", draftId],
    queryFn: () => listDocsFn({ data: { invitation_id: draftId } }),
    enabled: !!draftId,
  });
  const stagedQ = useQuery({
    queryKey: ["admin", "staged", "agency", onboardingSessionId],
    queryFn: () => listStagedFn({ data: { kind: "agency", session_id: onboardingSessionId } }),
  });
  const docs = onboardingPanelDocuments(draftId ? (docsQ.data ?? []) : null, stagedQ.data ?? []);

  const finalizeM = useMutation({
    mutationFn: async () => {
      // The approved email wording is stored with the invitation first.
      await saveWordingFn({ data: { kind: "agency", id: draftId, wording } });
      // Persist any unsaved edits first so sending always reflects the form.
      await updateDraftFn({
        data: {
          id: draftId,
          agency_name: agencyName,
          contact_person: contact,
          email,
          business_type: (businessType || undefined) as BusinessType | undefined,
          expiry_days: expiryDays,
          registered_contact_number: regContact,
          registered_mobile_number: regMobile,
        },
      });
      return finalizeFn({
        data: {
          id: draftId,
          registered_contact_number: regContact || undefined,
          registered_mobile_number: regMobile || undefined,
          expiry_days: expiryDays,
        },
      });
    },
    onSuccess: async (inv) => {
      void qc.invalidateQueries({ queryKey: ["admin"] });

      // The invitation exists either way — a delivery failure must never be
      // reported as a successful send.
      const res = await sendAgencyEmailFn({ data: { id: inv.id } }).catch(() => ({
        sent: false,
      }));
      if (res?.sent)
        toast.success("Invitation sent. The recipient will receive the branded email.");
      else toast.warning(EMAIL_FALLBACK_NOTICE, { duration: 9000 });

      void nav({ to: "/admin/invitations" });
    },
    onError: (e: unknown) => toast.error(friendlyError(e, "Failed to send invitation")),
  });

  const deleteDocM = useMutation({
    mutationFn: (id: string) =>
      stagedQ.data?.some((row) => row.id === id)
        ? deleteStagedFn({ data: { id } })
        : deleteDocFn({ data: { id } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "compliance", draftId] });
      void qc.invalidateQueries({ queryKey: ["admin", "staged", "agency", onboardingSessionId] });
      toast.success("Document removed.");
    },
    onError: (e: unknown) => toast.error(friendlyError(e, "Failed to remove document")),
  });

  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const clearSlotError = (slotKey: string) =>
    setSlotErrors((prev) => {
      if (!(slotKey in prev)) return prev;
      const next = { ...prev };
      delete next[slotKey];
      return next;
    });

  async function uploadForSlot(slotKey: string, file: File) {
    const duplicate = duplicateOnboardingName(docs, file.name);
    if (duplicate) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotKey]: `A document named "${file.name}" has already been uploaded for this agency.`,
      }));
      return;
    }
    clearSlotError(slotKey);
    setUploadingSlot(slotKey);
    try {
      const safe = file.name.replace(/[^A-Za-z0-9._-]/g, "_");
      let path: string;
      if (draftId) {
        path = `${draftId}/${slotKey}/${Date.now()}-${safe}`;
      } else {
        const { data: sess } = await supabase.auth.getSession();
        const uid = sess.session?.user.id;
        if (!uid) throw new Error("Please sign in again to upload.");
        path = `staging/${uid}/${onboardingSessionId}/${slotKey}/${Date.now()}-${safe}`;
      }
      const { error: upErr } = await supabase.storage
        .from("agency-compliance-docs")
        .upload(path, file, { upsert: false, contentType: file.type });
      if (upErr) throw upErr;
      if (draftId) {
        await recordDocFn({
          data: {
            invitation_id: draftId,
            doc_slot: slotKey,
            file_name: file.name,
            storage_path: path,
            mime_type: file.type,
            size_bytes: file.size,
            onboarding_session_id: onboardingSessionId,
          },
        });
      } else {
        await stageFn({
          data: {
            kind: "agency",
            session_id: onboardingSessionId,
            doc_slot: slotKey,
            file_name: file.name,
            storage_path: path,
            mime_type: file.type,
          },
        }).finally(() => stagedQ.refetch());
      }
      void qc.invalidateQueries({ queryKey: ["admin", "compliance", draftId] });
      toast.success(`${file.name} uploaded.`);
    } catch (e: unknown) {
      const msg = friendlyError(e, "Upload failed");
      setSlotErrors((prev) => ({ ...prev, [slotKey]: msg }));
    } finally {
      void stagedQ.refetch();
      setUploadingSlot(null);
    }
  }

  const detailsComplete = !!(agencyName.trim() && email.trim() && businessType);
  const emailCheck = useInviteEmailCheck("admin_agency", draftId || null);
  const savingDraft = createDraftM.isPending || updateDraftM.isPending;
  const canSaveDraft = detailsComplete && !savingDraft;

  const slotList = businessType ? SLOTS[businessType as BusinessType] : [];
  const slotKeys = new Set(slotList.map((s) => s.key));
  const uploadedSlots = new Set(
    docs.filter((d) => !quarantineReason(d) && d.validated_at).map((d) => d.doc_slot),
  );
  const missingSlots = slotList.filter((s) => !uploadedSlots.has(s.key));
  const staleDocs = docs.filter((d) => !slotKeys.has(d.doc_slot));
  const missingPhone =
    businessType === "formal"
      ? !regContact.trim()
      : businessType === "informal"
        ? !regMobile.trim()
        : true;
  // Phone validation: never blocks typing, only surfaces on blur or on submit.
  const phoneValue = businessType === "formal" ? regContact : regMobile;
  const phoneFormatError = phoneError(phoneValue);
  const showPhoneError = (phoneTouched || phoneSubmitAttempted) && !!phoneFormatError;
  const canSend =
    !!draftId &&
    detailsComplete &&
    missingSlots.length === 0 &&
    !missingPhone &&
    !phoneFormatError &&
    !savingDraft &&
    !emailCheck.conflict &&
    !finalizeM.isPending;

  const merge = useMemo(
    () => ({
      agencyName: agencyName.trim(),
      contactPerson: contact.trim(),
      recipientEmail: email.trim(),
      adminName: ctxQ.data?.adminName ?? "",
      expiryDate: previewExpiry(expiryDays),
      inviteUrl: ctxQ.data?.inviteUrl ?? "",
    }),
    [agencyName, contact, email, expiryDays, ctxQ.data?.adminName, ctxQ.data?.inviteUrl],
  );
  const reviewBlocked =
    ctxQ.isLoading ||
    missingMergeFields("agency", merge).length > 0 ||
    (wording !== null && wordingIssues(wording).length > 0);
  const saveWordingM = useMutation({
    mutationFn: () => saveWordingFn({ data: { kind: "agency", id: draftId, wording } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Draft saved, including your email wording.");
    },
    onError: (e: unknown) => toast.error(friendlyError(e, "We couldn't save the draft.")),
  });

  const outstanding = [
    ...(detailsComplete ? [] : ["agency details"]),
    ...missingSlots.map((s) => s.label.toLowerCase()),
    ...(missingPhone ? ["contact number"] : []),
  ];

  return (
    <>
      <div className="tvp-topbar">
        <div>
          <Link
            to="/admin/invitations"
            className="tvp-link"
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13 }}
          >
            <ArrowLeft className="h-3 w-3" /> Back to invitations
          </Link>
          <h1 className="tvp-h1" style={{ marginTop: 4 }}>
            {draftId ? "Continue invitation" : "New invitation"}
          </h1>
          <div className="tvp-subtitle">
            Save your progress as a draft at any point and come back to it. Everything stays
            editable until you finalise and send.
            {agencyInviteAsksForDocuments() &&
              " The invited agency does not upload the compliance documents — you do."}
          </div>
        </div>
      </div>

      {step === "review" ? (
        <div className="tvp-card tvp-panel">
          <InviteSteps current="review" documents={agencyInviteAsksForDocuments()} />
          <InviteEmailReview
            kind="agency"
            merge={merge}
            value={wording}
            onChange={setWording}
            onFix={() => setStep("details")}
          />
          <div className="tvp-footer-actions">
            <button type="button" className="tvp-secondary" onClick={() => setStep("details")}>
              Back to details
            </button>
            <button
              type="button"
              className="tvp-secondary"
              disabled={saveWordingM.isPending || reviewBlocked}
              onClick={() => saveWordingM.mutate()}
            >
              {saveWordingM.isPending ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              className="tvp-primary"
              disabled={!canSend || reviewBlocked}
              onClick={() => finalizeM.mutate()}
            >
              {finalizeM.isPending ? "Sending…" : "Send invitation"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="tvp-card tvp-panel">
            {typeSlot}
            <InviteSteps current="details" documents={agencyInviteAsksForDocuments()} />
            <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
              <div className="tvp-form-group">
                <label htmlFor={`${a11yId}-field-0`}>Agency name *</label>
                <input
                  id={`${a11yId}-field-0`}
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                  required
                  placeholder="e.g. NewTech Talent Agency"
                />
              </div>
              <NameFields
                prefix="Main contact"
                first={contactFirst}
                surname={contactSurname}
                onFirst={setContactFirst}
                onSurname={setContactSurname}
              />
              <div className="tvp-form-group">
                <label htmlFor={`${a11yId}-field-2`}>Contact email *</label>
                <input
                  id={`${a11yId}-field-2`}
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    emailCheck.clear();
                  }}
                  onBlur={() => void emailCheck.check(email)}
                  aria-invalid={!!emailCheck.conflict}
                  required
                  placeholder="contact@agency.com"
                />
                <InviteEmailFieldError conflict={emailCheck.conflict} />
              </div>
              <div className="tvp-form-group">
                <span className="tvp-field-caption" id={`${a11yId}-business-type`}>
                  Business type *
                </span>
                <div
                  role="group"
                  aria-labelledby={`${a11yId}-business-type`}
                  style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
                >
                  {(["formal", "informal"] as BusinessType[]).map((t) => {
                    const active = businessType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setBusinessType(t)}
                        className="tvp-card"
                        style={{
                          textAlign: "left",
                          padding: 14,
                          cursor: "pointer",
                          border: active
                            ? "2px solid var(--tvp-teal)"
                            : "1px solid var(--tvp-border)",
                          background: active ? "rgba(6,78,88,0.06)" : "var(--tvp-surface)",
                        }}
                      >
                        <div
                          style={{ fontWeight: 600, textTransform: "capitalize", marginBottom: 4 }}
                        >
                          {t}
                        </div>
                        <div className="tvp-muted" style={{ fontSize: 12 }}>
                          {t === "formal"
                            ? "Registered business / (Pty) Ltd / CC"
                            : "Sole trader / individual operator"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="tvp-form-group">
                <label htmlFor={`${a11yId}-field-4`}>Invitation expiry (days)</label>
                <input
                  id={`${a11yId}-field-4`}
                  type="number"
                  min={1}
                  max={60}
                  value={expiryDays}
                  onChange={(e) => setExpiryDays(Number(e.target.value) || 14)}
                />
              </div>
            </fieldset>

            <div className="tvp-footer-actions">
              <Link to="/admin/invitations" className="tvp-secondary">
                {draftId ? "Close" : "Cancel"}
              </Link>
              <button
                className="tvp-primary"
                type="button"
                disabled={!canSaveDraft}
                onClick={async () => {
                  if (await emailCheck.check(email)) return;
                  if (draftId) updateDraftM.mutate();
                  else createDraftM.mutate();
                }}
              >
                {savingDraft ? "Saving…" : draftId ? "Save draft" : "Save draft & continue →"}
              </button>
            </div>
            {!detailsComplete && (
              <p className="tvp-muted" style={{ fontSize: 12, textAlign: "right", marginTop: 6 }}>
                Add an agency name, contact email and business type to save a draft.
              </p>
            )}
          </div>

          {/* Contact number, plus documents only when AGENCY_INVITE_SLOTS asks for any */}
          {businessType && (
            <div className="tvp-card tvp-panel" style={{ marginTop: 16 }}>
              <h2 className="tvp-h2">
                {slotList.length > 0 ? `Compliance documents (${businessType})` : "Contact number"}
              </h2>
              {slotList.length > 0 && (
                <p className="tvp-muted" style={{ fontSize: 13, marginBottom: 14 }}>
                  Upload one file per required slot. All are mandatory before the invitation can be
                  sent. Documents are stored privately and are visible only to administrators.
                </p>
              )}

              <div style={{ display: "grid", gap: 10 }}>
                {slotList.map((slot) => {
                  const uploaded = docs.filter((d) => d.doc_slot === slot.key);
                  const usable = uploaded.filter((d) => !quarantineReason(d));
                  const isUploading = uploadingSlot === slot.key;
                  return (
                    <div
                      key={slot.key}
                      className="tvp-callout"
                      style={{
                        padding: 12,
                        border: `1px solid ${usable.length ? "var(--tvp-green)" : "var(--tvp-border)"}`,
                        borderRadius: 8,
                        background: usable.length ? "rgba(22,163,74,0.06)" : "var(--tvp-surface)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          {usable.length ? (
                            <CheckCircle2
                              className="h-4 w-4"
                              style={{ color: "var(--tvp-green)" }}
                            />
                          ) : (
                            <AlertCircle
                              className="h-4 w-4"
                              style={{ color: "var(--tvp-amber)" }}
                            />
                          )}
                          <strong style={{ fontSize: 14 }}>{slot.label}</strong>
                          <span className="tvp-muted" style={{ fontSize: 12 }}>
                            {usable.length ? "Uploaded" : "Required"}
                          </span>
                        </div>
                        <label className="tvp-secondary" style={{ cursor: "pointer" }}>
                          <Upload className="h-4 w-4" />
                          {isUploading ? "Uploading…" : usable.length ? "Replace / add" : "Upload"}
                          <input
                            type="file"
                            style={{ display: "none" }}
                            disabled={isUploading}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) uploadForSlot(slot.key, f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                      {slotErrors[slot.key] && (
                        <p
                          role="alert"
                          style={{
                            margin: "8px 0 0",
                            fontSize: 12,
                            color: "var(--tvp-danger, #B42318)",
                          }}
                        >
                          {slotErrors[slot.key]}
                        </p>
                      )}
                      {uploaded.length > 0 && (
                        <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
                          {uploaded.map((u) => (
                            <li
                              key={u.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                fontSize: 13,
                                padding: "4px 0",
                              }}
                            >
                              <FileText
                                className="h-3.5 w-3.5"
                                style={{ color: "var(--tvp-muted)" }}
                              />
                              <span>{u.file_name}</span>
                              <BlockedOnboardingDocument reason={quarantineReason(u)} />
                              <span className="tvp-muted" style={{ fontSize: 11 }}>
                                {u.size_bytes ? `${Math.round(u.size_bytes / 1024)} KB` : ""}
                              </span>
                              <button
                                className="tvp-mini-btn"
                                title="Remove"
                                style={{ marginLeft: "auto" }}
                                onClick={() => deleteDocM.mutate(u.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              {staleDocs.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div className="tvp-muted" style={{ fontSize: 12, marginBottom: 6 }}>
                    No longer required. These files were uploaded earlier and stay with this
                    invitation unless you remove them.
                  </div>
                  <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                    {staleDocs.map((u) => (
                      <li
                        key={u.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          fontSize: 13,
                          padding: "4px 0",
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" style={{ color: "var(--tvp-muted)" }} />
                        <span>{u.file_name}</span>
                        <BlockedOnboardingDocument reason={quarantineReason(u)} />
                        <button
                          className="tvp-mini-btn"
                          title="Remove"
                          style={{ marginLeft: "auto" }}
                          onClick={() => deleteDocM.mutate(u.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="tvp-form-group" style={{ marginTop: 16 }}>
                <label htmlFor={`${a11yId}-field-5`}>
                  {businessType === "formal"
                    ? "Registered business contact number *"
                    : "Registered mobile number *"}
                </label>
                <input
                  id={`${a11yId}-field-5`}
                  type="tel"
                  placeholder="e.g. +27 82 123 4567"
                  value={phoneValue}
                  aria-invalid={showPhoneError || undefined}
                  onBlur={() => setPhoneTouched(true)}
                  onChange={(e) =>
                    businessType === "formal"
                      ? setRegContact(e.target.value)
                      : setRegMobile(e.target.value)
                  }
                  style={showPhoneError ? { borderColor: "var(--tvp-red)" } : undefined}
                />
                {showPhoneError ? (
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--tvp-red)" }}>
                    {phoneFormatError}
                  </div>
                ) : (
                  <div className="tvp-muted" style={{ fontSize: 12 }}>
                    Include the country code, for example +27 82 123 4567.
                  </div>
                )}
              </div>

              <div className="tvp-footer-actions">
                <Link to="/admin/invitations" className="tvp-secondary">
                  Save & close
                </Link>
                <button
                  type="button"
                  className="tvp-primary"
                  disabled={!canSend}
                  onClick={() => {
                    setPhoneSubmitAttempted(true);
                    if (phoneFormatError) {
                      setPhoneTouched(true);
                      toast.error(phoneFormatError);
                      return;
                    }
                    setStep("review");
                  }}
                >
                  Continue to review email
                </button>
              </div>
              {!canSend && outstanding.length > 0 && (
                <p className="tvp-muted" style={{ fontSize: 12, textAlign: "right", marginTop: 6 }}>
                  Still outstanding: {outstanding.join(", ")}.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
