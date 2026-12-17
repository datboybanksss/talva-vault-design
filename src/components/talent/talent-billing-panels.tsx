import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Pencil, Plus, Archive, RotateCcw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  getTalentBillingPlan,
  getTalentBillingSettings,
  updateTalentBillingSettings,
  updateTalentBillingLogo,
  setTalentClientArchived,
} from "@/lib/talent-billing.functions";
import { resetLine, sendMeters, type BillingPlanType } from "@/lib/talent-billing";
import { brandColourProblem, DEFAULT_BILLING_ACCENT } from "@/lib/billing-brand";
import { friendlyError } from "@/lib/friendly-error";
import { RowActionsMenu } from "@/components/shared/row-actions-menu";
import { useConfirm } from "@/components/shared/use-confirm";
import {
  ClientFormModal,
  clientToForm,
  emptyClientForm,
  useBillingClients,
  type AgencyClient,
} from "@/components/agency/clients-panel";

export const TALENT_BILLING_PLAN_KEY = ["talent", "billing", "plan"] as const;

export function useTalentBillingPlan() {
  const load = useServerFn(getTalentBillingPlan);
  return useQuery({ queryKey: TALENT_BILLING_PLAN_KEY, queryFn: () => load(), staleTime: 30_000 });
}

/** Sends used this cycle and when the allowance resets. A used-up allowance says so here, calmly. */
export function TalentBillingUsage() {
  const q = useTalentBillingPlan();
  return q.data?.access ? <SendUsageCard plan={q.data} /> : null;
}

export function SendUsageCard({ plan }: { plan: BillingPlanType }) {
  const meters = sendMeters(plan);
  const reset = resetLine(plan);
  return (
    <section className="tvp-card tvp-send-usage" aria-label="Sent this cycle" data-tour="billing-usage">
      <div className="tvp-send-usage-head">
        <h2 className="tvp-h3">Sent this cycle</h2>
        {reset && <p className="tvp-muted">{reset}</p>}
      </div>
      <ul className="tvp-plan-meters tvp-send-meters">
        {meters.map((m) => (
          <li key={m.key} data-state={m.state}>
            <div className="tvp-plan-meter-head">
              <span>{m.label}</span>
              <span>{m.text}</span>
            </div>
            {m.percent !== null && (
              <div
                className="tvp-plan-meter"
                role="progressbar"
                aria-label={`${m.label} sent this cycle`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={m.percent}
              >
                <span style={{ width: `${m.percent}%` }} />
              </div>
            )}
            {m.message && (
              <p className="tvp-send-note" role="status">
                {m.message}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="tvp-muted tvp-small">
        Drafts are unlimited. A quote or invoice counts the first time it is sent; sending the same
        one again does not count.
      </p>
    </section>
  );
}

/** The talent's client book: saved once, picked from the list on any quote or invoice. */
export function TalentClientsTab() {
  const qc = useQueryClient();
  const { confirm, dialog } = useConfirm();
  const [showArchived, setShowArchived] = useState(false);
  const clients = useBillingClients(showArchived);
  const archiveFn = useServerFn(setTalentClientArchived);
  const [editing, setEditing] = useState<AgencyClient | "new" | null>(null);
  const archive = useMutation({
    mutationFn: (v: { id: string; archived: boolean }) => archiveFn({ data: v }),
    onSuccess: (_r, v) => {
      toast.success(v.archived ? "Client archived" : "Client restored");
      void qc.invalidateQueries({ queryKey: ["talent", "clients"] });
    },
    onError: (e) => toast.error(friendlyError(e, "That could not be saved. Please try again.")),
  });
  const rows = clients.data?.clients ?? [];
  return (
    <div className="tvp-card tvp-panel" data-tour="billing-clients">
      {dialog}
      <div className="tvp-panel-head">
        <h2 className="tvp-h2">Clients</h2>
        <div className="tvp-actions">
          <label className="tvp-inline-check">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Show archived
          </label>
          <button type="button" className="tvp-primary" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            Add client
          </button>
        </div>
      </div>
      <div className="tvp-table-wrap">
        <table className="tvp-table tvp-stack-table">
          <thead>
            <tr>
              <th>Client</th>
              <th>Contact person</th>
              <th>Email</th>
              <th>VAT number</th>
              <th aria-label="Actions"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="tvp-muted" style={{ padding: 24 }}>
                  {clients.isPending
                    ? "Loading your clients…"
                    : clients.isError
                      ? "Your clients could not be loaded. Please try again."
                      : "No clients yet. Add a client once, then pick them on any quote or invoice."}
                </td>
              </tr>
            )}
            {rows.map((c) => (
              <tr key={c.id}>
                <td data-label="Client">
                  <strong>{c.name}</strong>
                  {c.archived_at && <span className="tvp-status tvp-grey">Archived</span>}
                </td>
                <td data-label="Contact person">{c.contact_person ?? "—"}</td>
                <td data-label="Email" className="tvp-break">
                  {(c.emails ?? []).join(", ") || "—"}
                </td>
                <td data-label="VAT number">{c.vat_number ?? "—"}</td>
                <td className="tvp-actions-cell">
                  <RowActionsMenu
                    label={`Actions for ${c.name}`}
                    actions={[
                      { key: "edit", label: "Edit", icon: Pencil, onSelect: () => setEditing(c) },
                      c.archived_at
                        ? {
                            key: "restore",
                            label: "Restore",
                            icon: RotateCcw,
                            onSelect: () => archive.mutate({ id: c.id, archived: false }),
                          }
                        : {
                            key: "archive",
                            label: "Archive",
                            icon: Archive,
                            separatorBefore: true,
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: `Archive ${c.name}?`,
                                  body:
                                    "Quotes and invoices already sent keep this client's details. You can restore them at any time.",
                                })
                              )
                                archive.mutate({ id: c.id, archived: true });
                            },
                          },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <ClientFormModal
          initial={editing === "new" ? emptyClientForm() : clientToForm(editing)}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      )}
    </div>
  );
}

type Form = {
  is_vat_registered: boolean;
  vat_number: string;
  default_vat_rate: string;
  default_quote_acceptance_days: string;
  default_invoice_payment_days: string;
  bank_name: string;
  bank_account_holder: string;
  bank_account_number: string;
  bank_branch_code: string;
  payment_instructions: string;
  accent_color: string;
};

/**
 * VAT, terms and payment details for the talent's documents. A logo and brand colour
 * appear only on plans that include them; other plans simply do not have the section.
 */
export function TalentBillingSettingsTab() {
  const a11y = useId();
  const qc = useQueryClient();
  const { confirm, dialog } = useConfirm();
  const loadFn = useServerFn(getTalentBillingSettings);
  const saveFn = useServerFn(updateTalentBillingSettings);
  const logoFn = useServerFn(updateTalentBillingLogo);
  const { data, isPending, isError } = useQuery({
    queryKey: ["talent", "billing-settings"],
    queryFn: () => loadFn(),
  });
  const [form, setForm] = useState<Form | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (data && !form)
      setForm({
        is_vat_registered: data.is_vat_registered,
        vat_number: data.vat_number ?? "",
        default_vat_rate: String((data.default_vat_rate_bp || 1500) / 100),
        default_quote_acceptance_days: String(data.default_quote_acceptance_days),
        default_invoice_payment_days: String(data.default_invoice_payment_days),
        bank_name: data.bank_name ?? "",
        bank_account_holder: data.bank_account_holder ?? "",
        bank_account_number: data.bank_account_number ?? "",
        bank_branch_code: data.bank_branch_code ?? "",
        payment_instructions: data.payment_instructions ?? "",
        accent_color: data.accent_color ?? DEFAULT_BILLING_ACCENT,
      });
  }, [data, form]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["talent", "billing-settings"] });
  const colourProblem = data?.branding && form ? brandColourProblem(form.accent_color) : null;
  const save = useMutation({
    mutationFn: (f: Form) =>
      saveFn({
        data: {
          is_vat_registered: f.is_vat_registered,
          vat_number: f.vat_number.trim() || null,
          default_vat_rate_bp: Math.round(Number(f.default_vat_rate) * 100) || 0,
          default_quote_acceptance_days: Number(f.default_quote_acceptance_days),
          default_invoice_payment_days: Number(f.default_invoice_payment_days),
          bank_name: f.bank_name.trim() || null,
          bank_account_holder: f.bank_account_holder.trim() || null,
          bank_account_number: f.bank_account_number.trim() || null,
          bank_branch_code: f.bank_branch_code.trim() || null,
          payment_instructions: f.payment_instructions.trim() || null,
          ...(data?.branding ? { accent_color: f.accent_color } : {}),
        },
      }),
    onSuccess: () => {
      toast.success("Settings saved");
      void refresh();
    },
    onError: (e) => toast.error(friendlyError(e, "Your settings could not be saved.")),
  });

  async function uploadLogo(file: File) {
    if (!data) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be under 2 MB");
      return;
    }
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${data.id}/logo-${Date.now()}.${ext || "png"}`;
      const { error } = await supabase.storage
        .from("talent-branding")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw new Error("Your logo could not be uploaded. Please try again.");
      await logoFn({ data: { storage_path: path } });
      toast.success("Logo uploaded");
      await refresh();
    } catch (e) {
      toast.error(friendlyError(e, "Your logo could not be uploaded. Please try again."));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  async function removeLogo() {
    if (!(await confirm({ title: "Remove your logo?" }))) return;
    try {
      await logoFn({ data: { storage_path: null } });
      toast.success("Logo removed");
      await refresh();
    } catch (e) {
      toast.error(friendlyError(e, "We couldn't remove the logo. Please try again."));
    }
  }

  if (isError)
    return <p className="tvp-muted">Your settings could not be loaded. Please try again.</p>;
  if (isPending || !form || !data) return <p className="tvp-muted">Loading settings…</p>;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const field = (k: keyof Form, label: string, opts: { type?: string; max?: number } = {}) => (
    <div className="tvp-form-group">
      <label htmlFor={`${a11y}-${k}`}>{label}</label>
      <input
        id={`${a11y}-${k}`}
        type={opts.type ?? "text"}
        maxLength={opts.max}
        value={form[k] as string}
        onChange={(e) => set(k, e.target.value as Form[typeof k])}
      />
    </div>
  );
  return (
    <div data-tour="billing-settings">
      {dialog}
      <div className="tvp-qi-grid">
        <div className="tvp-card tvp-panel">
          <h3 className="tvp-h3">Your details on quotes and invoices</h3>
          <dl className="tvp-sender-list">
            <div>
              <dt>Name</dt>
              <dd>{data.name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd className="tvp-break">{data.contact_email ?? "Not added yet"}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{data.phone ?? "Not added yet"}</dd>
            </div>
            <div>
              <dt>Address</dt>
              <dd>{data.billing_address ?? "Not added yet"}</dd>
            </div>
          </dl>
          <p className="tvp-qi-help">
            These come from your profile. Change them in{" "}
            <Link to="/talent/settings" className="tvp-link">
              Settings
            </Link>
            . Emails are sent from TalVault, and replies go to your email address.
          </p>
        </div>

        <div className="tvp-card tvp-panel">
          <h3 className="tvp-h3">VAT</h3>
          <label className="tvp-inline-check">
            <input
              type="checkbox"
              checked={form.is_vat_registered}
              onChange={(e) => set("is_vat_registered", e.target.checked)}
            />
            Registered for VAT (shows “Tax Invoice”)
          </label>
          {form.is_vat_registered ? (
            <>
              {field("vat_number", "VAT registration number", { max: 64 })}
              {field("default_vat_rate", "Default VAT rate (%)", { type: "number" })}
            </>
          ) : (
            <p className="tvp-qi-help">
              While you are not registered for VAT, new line items start at 0% VAT.
            </p>
          )}
        </div>

        <div className="tvp-card tvp-panel">
          <h3 className="tvp-h3">Terms</h3>
          {field("default_quote_acceptance_days", "Default acceptance window (days)", {
            type: "number",
          })}
          {field("default_invoice_payment_days", "Default payment terms (days)", {
            type: "number",
          })}
        </div>

        <div className="tvp-card tvp-panel">
          <h3 className="tvp-h3">Payment details on invoices</h3>
          {field("bank_name", "Bank", { max: 160 })}
          {field("bank_account_holder", "Account holder", { max: 160 })}
          {field("bank_account_number", "Account number", { max: 64 })}
          {field("bank_branch_code", "Branch code", { max: 32 })}
          <div className="tvp-form-group">
            <label htmlFor={`${a11y}-instructions`}>Payment instructions</label>
            <textarea
              id={`${a11y}-instructions`}
              rows={2}
              maxLength={1000}
              value={form.payment_instructions}
              onChange={(e) => set("payment_instructions", e.target.value)}
            />
          </div>
        </div>

        {data.branding && (
          <div className="tvp-card tvp-panel" data-tour="billing-branding">
            <h3 className="tvp-h3">Logo and brand colour</h3>
            <div className="tvp-form-group">
              <label htmlFor={`${a11y}-logo`}>Logo</label>
              <div className="tvp-qi-inline">
                {data.logo_url ? (
                  <img src={data.logo_url} alt="Your logo" className="tvp-qi-logo" />
                ) : (
                  <span className="tvp-muted tvp-small">No logo uploaded</span>
                )}
                <input
                  id={`${a11y}-logo`}
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadLogo(f);
                  }}
                />
                <button
                  type="button"
                  className="tvp-secondary"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  {uploading ? "Uploading…" : data.logo_url ? "Replace" : "Upload"}
                </button>
                {data.logo_url && (
                  <button
                    type="button"
                    className="tvp-mini-btn"
                    title="Remove logo"
                    onClick={removeLogo}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="tvp-qi-help">PNG, JPG or WEBP, up to 2 MB.</p>
            </div>
            <div className="tvp-form-group">
              <label htmlFor={`${a11y}-colour`}>Brand colour</label>
              <div className="tvp-qi-inline">
                <input
                  id={`${a11y}-colour`}
                  type="color"
                  value={form.accent_color}
                  onChange={(e) => set("accent_color", e.target.value)}
                  aria-describedby={`${a11y}-colour-help`}
                />
                <span className="tvp-small">{form.accent_color.toUpperCase()}</span>
                <button
                  type="button"
                  className="tvp-link"
                  onClick={() => set("accent_color", DEFAULT_BILLING_ACCENT)}
                >
                  Use the TalVault colour
                </button>
              </div>
              <p
                id={`${a11y}-colour-help`}
                className={colourProblem ? "tvp-field-hint tvp-field-warn" : "tvp-qi-help"}
                role={colourProblem ? "status" : undefined}
              >
                {colourProblem ?? "Used for headings and the table header on your documents."}
              </p>
            </div>
          </div>
        )}
      </div>
      <div className="tvp-form-footer">
        <span />
        <button
          type="button"
          className="tvp-primary"
          disabled={save.isPending || !!colourProblem}
          onClick={() => save.mutate(form)}
        >
          {save.isPending ? "Saving…" : "Save settings"}
        </button>
      </div>
    </div>
  );
}
