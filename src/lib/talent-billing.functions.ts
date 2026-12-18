import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireTalentTermsAccepted, requireTalentWritable } from "@/lib/terms-guard";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { databaseError } from "./security-errors";
import { computeTotals, fmtMoney } from "./billing";
import { createDraftBillingNumber, invoiceNumberExistsError } from "./billing-number";
import { brandColourProblem } from "./billing-brand";
import { DRAFT_NEEDS_SENDING } from "./talent-billing";
import {
  assertBillingAccess,
  assertSendAllowed,
  sendBlock,
  loadBillingSettings,
  logTalentBilling,
  myBillingPlan,
} from "./talent-billing.server";

/**
 * Quotes & invoices for independent talent. The same rules as the agency module
 * (numbers, locks, client copies, payments), on the talent's own records; nothing
 * here reads or writes an agency's quotes or invoices.
 */
const ISSUED = ["sent", "accepted", "partial", "paid", "overdue"];
const status = z.enum([
  "draft",
  "sent",
  "accepted",
  "declined",
  "partial",
  "paid",
  "overdue",
  "cancelled",
]);
const kind = z.enum(["quote", "invoice"]);
const id = z.object({ id: z.string().uuid() });
const label = (k: string, number: string) => `${k.toUpperCase()} ${number}`;
const text = (max: number) => z.string().trim().max(max).nullable().optional();
const uniqueNumber = (error: { code?: string; message?: string } | null) =>
  error?.code === "23505" && /talent_billing_docs_invoice_number_unique/.test(error.message ?? "");

/** Who has the module and how many sends are used this cycle. Safe for any talent to call. */
export const getTalentBillingPlan = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .handler(async ({ context }) => myBillingPlan(context.supabase));

/** Asked when a preview opens: the reason this document cannot be sent yet, or null. */
export const getTalentSendBlock = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    await assertBillingAccess(context.supabase, context.userId);
    return { message: await sendBlock(context.supabase, data.id) };
  });

export const getTalentBillingSettings = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .handler(async ({ context }) => {
    await assertBillingAccess(context.supabase, context.userId);
    return loadBillingSettings(context.supabase, context.userId);
  });

export const updateTalentBillingSettings = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z
      .object({
        is_vat_registered: z.boolean(),
        vat_number: text(64),
        default_vat_rate_bp: z.number().int().min(0).max(10000),
        default_quote_acceptance_days: z.number().int().min(1).max(365),
        default_invoice_payment_days: z.number().int().min(1).max(365),
        bank_name: text(160),
        bank_account_holder: text(160),
        bank_account_number: text(64),
        bank_branch_code: text(32),
        payment_instructions: text(1000),
        /** Only sent by plans that include a brand colour; undefined leaves it as it is. */
        accent_color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .nullable()
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const patch: TablesUpdate<"talent_billing_settings"> = {
      is_vat_registered: data.is_vat_registered,
      vat_number: data.is_vat_registered ? data.vat_number || null : null,
      // Only a registered vendor may charge VAT.
      default_vat_rate_bp: data.is_vat_registered ? data.default_vat_rate_bp : 0,
      default_quote_acceptance_days: data.default_quote_acceptance_days,
      default_invoice_payment_days: data.default_invoice_payment_days,
      bank_name: data.bank_name || null,
      bank_account_holder: data.bank_account_holder || null,
      bank_account_number: data.bank_account_number || null,
      bank_branch_code: data.bank_branch_code || null,
      payment_instructions: data.payment_instructions || null,
    };
    if (data.accent_color !== undefined) {
      if (data.accent_color) {
        const problem = brandColourProblem(data.accent_color);
        if (problem) throw new Error(problem);
      }
      patch.accent_color = data.accent_color;
    }
    await loadBillingSettings(supabase, userId);
    const { error } = await supabase
      .from("talent_billing_settings")
      .update(patch)
      .eq("user_id", userId);
    if (error) throw databaseError(error, "Your settings could not be saved. Please try again.");
    return loadBillingSettings(supabase, userId);
  });

export const updateTalentBillingLogo = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z.object({ storage_path: z.string().max(400).nullable() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    await loadBillingSettings(supabase, userId);
    if (data.storage_path) {
      if (!data.storage_path.startsWith(`${userId}/`)) throw new Error("That file is not yours.");
      // A logo is drawn on quotes and invoices, so only real raster images are accepted.
      const { validateStoredUpload } = await import("@/lib/file-validation.server");
      await validateStoredUpload({
        bucket: "talent-branding",
        path: data.storage_path,
        profile: "image",
      });
    }
    const { data: cur } = await supabase
      .from("talent_billing_settings")
      .select("logo_path")
      .eq("user_id", userId)
      .maybeSingle();
    // The database refuses a logo on a plan without branding.
    const { error } = await supabase
      .from("talent_billing_settings")
      .update({ logo_path: data.storage_path })
      .eq("user_id", userId);
    if (error) {
      if (data.storage_path)
        await supabase.storage.from("talent-branding").remove([data.storage_path]);
      throw databaseError(error, "Your logo could not be saved. Please try again.");
    }
    if (cur?.logo_path && cur.logo_path !== data.storage_path)
      await supabase.storage.from("talent-branding").remove([cur.logo_path]);
    return { ok: true };
  });

export const listTalentBillingDocs = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const { data, error } = await supabase
      .from("talent_billing_docs")
      .select(
        "id, kind, number, client_name, issued_at, due_date, paid_at, currency, total_cents, status, notes, converted_from_quote_id, description, allow_partial_payment, created_at, updated_at",
      )
      .eq("user_id", userId)
      .order("issued_at", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw databaseError(error);
    const rows = data ?? [];
    const invoiceIds = rows.filter((r) => r.kind === "invoice").map((r) => r.id);
    const received = new Map<string, number>();
    if (invoiceIds.length) {
      const { data: payments, error: payError } = await supabase
        .from("talent_invoice_payments")
        .select("doc_id, amount_cents")
        .in("doc_id", invoiceIds);
      if (payError) throw databaseError(payError);
      for (const p of payments ?? [])
        received.set(p.doc_id, (received.get(p.doc_id) ?? 0) + p.amount_cents);
    }
    return rows.map((r) => ({
      ...r,
      talent_name: null,
      talent_link_id: null,
      shared_with_talent: false,
      received_cents: received.get(r.id) ?? 0,
    }));
  });

export const getTalentBillingDocFull = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const { data: doc, error } = await supabase
      .from("talent_billing_docs")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!doc) throw new Error("That quote or invoice could not be found.");
    const { data: lines, error: lineError } = await supabase
      .from("talent_billing_doc_lines")
      .select("id, description, quantity, unit_price_cents, vat_rate_bp, sort_order")
      .eq("doc_id", data.id)
      .order("sort_order", { ascending: true });
    if (lineError) throw databaseError(lineError);
    return { doc, lines: lines ?? [] };
  });

const lineInput = z.object({
  id: z.string().uuid().optional(),
  description: z.string().min(1).max(500),
  quantity: z.number().min(0),
  unit_price_cents: z.number().int(),
  vat_rate_bp: z.number().int().min(0).max(10000),
  sort_order: z.number().int().min(0),
});

export const saveTalentBillingDoc = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        kind,
        number: z.string().max(64).optional(),
        client_id: z.string().uuid().nullable().optional(),
        client_name: z.string().max(200).nullable(),
        description: z.string().max(200).nullable(),
        issued_at: z.string().min(10).max(10),
        due_date: z.string().min(10).max(10).nullable(),
        currency: z.string().min(3).max(3).default("ZAR"),
        status: status.default("draft"),
        notes: z.string().max(2000).nullable(),
        allow_partial_payment: z.boolean(),
        acceptance_window_days: z.number().int().min(1).max(365).nullable(),
        payment_terms_days: z.number().int().min(1).max(365).nullable(),
        lines: z.array(lineInput).min(1).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertBillingAccess(supabase, userId);
    const totals = computeTotals(data.lines);
    const rates = new Map<number, number>();
    for (const l of data.lines) rates.set(l.vat_rate_bp, (rates.get(l.vat_rate_bp) ?? 0) + 1);
    const number = data.number?.trim() || createDraftBillingNumber();

    let previous: { status: string } | null = null;
    if (data.id) {
      const { data: before, error } = await supabase
        .from("talent_billing_docs")
        .select("status")
        .eq("id", data.id)
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw databaseError(error);
      if (!before) throw new Error("That quote or invoice could not be found.");
      previous = before;
    }
    // A draft becomes issued only through Send or Mark as sent, where the allowance is checked.
    if ((!previous || previous.status === "draft") && ISSUED.includes(data.status))
      throw new Error(DRAFT_NEEDS_SENDING);

    const payload: TablesInsert<"talent_billing_docs"> = {
      user_id: userId,
      kind: data.kind,
      number,
      client_id: data.client_id ?? null,
      client_name: data.client_name,
      description: data.description,
      issued_at: data.issued_at,
      due_date: data.due_date,
      currency: data.currency,
      status: data.status,
      notes: data.notes,
      allow_partial_payment: data.kind === "invoice" ? data.allow_partial_payment : false,
      acceptance_window_days: data.acceptance_window_days,
      payment_terms_days: data.payment_terms_days,
      subtotal_cents: totals.subtotal_cents,
      vat_cents: totals.vat_cents,
      vat_rate_bp: [...rates.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0,
      total_cents: totals.total_cents,
    };
    const saved = data.id
      ? await supabase
          .from("talent_billing_docs")
          .update(payload)
          .eq("id", data.id)
          .eq("user_id", userId)
          .select("id")
          .maybeSingle()
      : await supabase.from("talent_billing_docs").insert(payload).select("id").maybeSingle();
    if (uniqueNumber(saved.error)) throw invoiceNumberExistsError("talent");
    if (saved.error) throw databaseError(saved.error);
    if (!saved.data) throw new Error("This could not be saved. Please try again.");
    const docId = saved.data.id;

    // Issued documents keep their lines exactly as sent.
    if (!previous || previous.status === "draft") {
      const { error: clearError } = await supabase
        .from("talent_billing_doc_lines")
        .delete()
        .eq("doc_id", docId);
      if (clearError) throw databaseError(clearError);
      const { error: lineError } = await supabase.from("talent_billing_doc_lines").insert(
        data.lines.map((l, i) => ({
          doc_id: docId,
          description: l.description,
          quantity: l.quantity,
          unit_price_cents: l.unit_price_cents,
          vat_rate_bp: l.vat_rate_bp,
          sort_order: l.sort_order ?? i,
        })),
      );
      if (lineError) throw databaseError(lineError);
    }
    await logTalentBilling(
      supabase,
      userId,
      claims?.email,
      data.id ? "update_billing_doc" : "create_billing_doc",
      docId,
      label(data.kind, number),
      { status: data.status, total_cents: totals.total_cents },
    );
    return { id: docId };
  });

/** A real number replaces the draft label the first time a document is issued. */
async function issueNumber(
  supabase: Parameters<typeof assertBillingAccess>[0],
  doc: { kind: "quote" | "invoice"; number: string },
) {
  if (doc.number && !doc.number.startsWith("DRAFT-")) return doc.number;
  const { data, error } = await supabase.rpc("talent_mint_billing_doc_number", { _kind: doc.kind });
  if (error) throw databaseError(error);
  if (!data) throw new Error("We couldn't assign a number. Please try again.");
  return data;
}

export const sendTalentBillingDoc = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        recipients: z.array(z.string().trim().email().max(200)).max(20).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertBillingAccess(supabase, userId);
    const { data: doc, error } = await supabase
      .from("talent_billing_docs")
      .select(
        "id, kind, number, status, client_id, client_name, currency, total_cents, issued_at, due_date, notes, recipient_address, recipient_vat_number, recipient_emails",
      )
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!doc) throw new Error("That quote or invoice could not be found.");
    const docLabel = doc.kind === "quote" ? "quotation" : "invoice";
    if (!doc.client_id) throw new Error(`Choose a client before sending this ${docLabel}.`);
    const recipients = Array.from(
      new Set(
        (data.recipients ?? doc.recipient_emails ?? [])
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ),
    );
    if (recipients.length === 0) throw new Error("Add at least one recipient email address");
    // Refused here, before any email leaves, when the allowance is used up.
    await assertSendAllowed(supabase, doc.id);

    const settings = await loadBillingSettings(supabase, userId);
    const number = await issueNumber(supabase, doc);
    const { data: lines, error: lineError } = await supabase
      .from("talent_billing_doc_lines")
      .select("id, description, quantity, unit_price_cents, vat_rate_bp, sort_order")
      .eq("doc_id", doc.id)
      .order("sort_order", { ascending: true });
    if (lineError) throw databaseError(lineError);

    const { sendBillingDocEmail, billingFromHeader } = await import("@/lib/billing-email.server");
    // Mail leaves from the TalVault address; replies go to the talent's own account email.
    const from = billingFromHeader(settings.name, false);
    const delivery: { to: string; sent: boolean }[] = [];
    for (const to of recipients) {
      const res = await sendBillingDocEmail({
        to,
        from,
        replyTo: settings.contact_email,
        agencyName: settings.name,
        kind: doc.kind,
        number,
        clientName: doc.client_name,
        status: "sent",
        amount: fmtMoney(doc.total_cents, doc.currency),
        dueDate: doc.due_date,
        notes: doc.notes,
        issuedAt: doc.issued_at,
        recipientAddress: doc.recipient_address,
        recipientVatNumber: doc.recipient_vat_number,
        currency: doc.currency,
        lines: (lines ?? []).map((l) => ({
          id: l.id,
          description: l.description,
          quantity: Number(l.quantity),
          unit_price_cents: Number(l.unit_price_cents),
          vat_rate_bp: l.vat_rate_bp,
          sort_order: l.sort_order,
        })),
        agency: {
          billingAddress: settings.billing_address,
          contactEmail: settings.contact_email,
          phone: settings.phone,
          isVatRegistered: settings.is_vat_registered,
          vatNumber: settings.vat_number,
          accentColor: settings.accent_color,
          paymentDetails:
            doc.kind === "invoice"
              ? {
                  bankName: settings.bank_name,
                  accountHolder: settings.bank_account_holder,
                  accountNumber: settings.bank_account_number,
                  branchCode: settings.bank_branch_code,
                  instructions: settings.payment_instructions,
                }
              : null,
        },
        idempotencyKey: `talent-billing-${doc.id}-${number}-${to}`,
      });
      delivery.push({ to, sent: res.sent });
    }
    if (delivery.some((d) => !d.sent))
      throw new Error(
        `The email could not be delivered. The ${docLabel} was not marked as sent; please try again, or use Mark as sent if you deliver it yourself.`,
      );
    const { error: updateError } = await supabase
      .from("talent_billing_docs")
      .update({
        number,
        status: "sent",
        sent_at: new Date().toISOString(),
        last_sent_to: recipients,
      })
      .eq("id", doc.id)
      .eq("user_id", userId);
    if (uniqueNumber(updateError)) throw invoiceNumberExistsError("talent");
    if (updateError) throw databaseError(updateError);
    await logTalentBilling(
      supabase,
      userId,
      claims?.email,
      "send_billing_doc",
      doc.id,
      label(doc.kind, number),
      {
        recipients,
      },
    );
    return { number, delivery };
  });

/** Delivered outside TalVault: no email is attempted, the document is numbered and counted as sent. */
export const markTalentBillingDocSent = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertBillingAccess(supabase, userId);
    const { data: doc, error } = await supabase
      .from("talent_billing_docs")
      .select("id, kind, number, status, client_id")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!doc) throw new Error("That quote or invoice could not be found.");
    const docLabel = doc.kind === "quote" ? "quotation" : "invoice";
    if (doc.status !== "draft" && !doc.number.startsWith("DRAFT-"))
      throw new Error(`This ${docLabel} has already been sent`);
    if (!doc.client_id) throw new Error(`Choose a client before sending this ${docLabel}.`);
    await assertSendAllowed(supabase, doc.id);
    const number = await issueNumber(supabase, doc);
    const { error: updateError } = await supabase
      .from("talent_billing_docs")
      .update({ number, status: "sent", sent_at: new Date().toISOString() })
      .eq("id", doc.id)
      .eq("user_id", userId);
    if (uniqueNumber(updateError)) throw invoiceNumberExistsError("talent");
    if (updateError) throw databaseError(updateError);
    await logTalentBilling(
      supabase,
      userId,
      claims?.email,
      "mark_billing_doc_sent_manually",
      doc.id,
      label(doc.kind, number),
    );
    return { number };
  });

export const updateTalentBillingDocStatus = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), status }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertBillingAccess(supabase, userId);
    const { data: doc, error } = await supabase
      .from("talent_billing_docs")
      .select("id, kind, number, status")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!doc) throw new Error("That quote or invoice could not be found.");
    if (doc.status === "draft" && ISSUED.includes(data.status))
      throw new Error(DRAFT_NEEDS_SENDING);
    if (doc.status !== "draft" && data.status === "draft")
      throw new Error(`${doc.number} has already been issued, so it cannot go back to draft.`);
    const { error: updateError } = await supabase
      .from("talent_billing_docs")
      .update({ status: data.status })
      .eq("id", doc.id)
      .eq("user_id", userId);
    if (updateError) throw databaseError(updateError);
    await logTalentBilling(
      supabase,
      userId,
      claims?.email,
      "update_billing_doc_status",
      doc.id,
      label(doc.kind, doc.number),
      { status: data.status },
    );
    return { ok: true };
  });

export const deleteTalentBillingDoc = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertBillingAccess(supabase, userId);
    const { count } = await supabase
      .from("talent_invoice_payments")
      .select("id", { count: "exact", head: true })
      .eq("doc_id", data.id);
    if ((count ?? 0) > 0)
      throw new Error(
        `This invoice has ${count} recorded payment${count === 1 ? "" : "s"}. Remove the payments first, or mark the invoice cancelled instead of deleting it.`,
      );
    const { data: row, error } = await supabase
      .from("talent_billing_docs")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId)
      .select("id, kind, number")
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!row) throw new Error("That quote or invoice could not be found.");
    await logTalentBilling(
      supabase,
      userId,
      claims?.email,
      "delete_billing_doc",
      row.id,
      label(row.kind, row.number),
    );
    return { ok: true };
  });

export const reserveTalentInvoiceNumber = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .handler(async ({ context }) => {
    await assertBillingAccess(context.supabase, context.userId);
    return issueNumber(context.supabase, { kind: "invoice", number: "" });
  });

export const convertTalentQuoteToInvoice = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z
      .object({ quote_id: z.string().uuid(), invoice_number: z.string().trim().min(1).max(64) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertBillingAccess(supabase, userId);
    const { data: quote, error } = await supabase
      .from("talent_billing_docs")
      .select("*")
      .eq("id", data.quote_id)
      .eq("user_id", userId)
      .eq("kind", "quote")
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!quote) throw new Error("Quote not found");
    if (quote.status === "draft") throw new Error("Send this quote before converting it.");
    const { data: existing } = await supabase
      .from("talent_billing_docs")
      .select("id")
      .eq("user_id", userId)
      .eq("converted_from_quote_id", quote.id)
      .maybeSingle();
    if (existing) throw new Error("This quote has already been converted to an invoice");
    const { data: lines, error: lineError } = await supabase
      .from("talent_billing_doc_lines")
      .select("description, quantity, unit_price_cents, vat_rate_bp, sort_order")
      .eq("doc_id", quote.id);
    if (lineError) throw databaseError(lineError);
    const { data: invoice, error: insertError } = await supabase
      .from("talent_billing_docs")
      .insert({
        user_id: userId,
        kind: "invoice",
        number: data.invoice_number,
        client_id: quote.client_id,
        client_name: quote.client_name,
        description: quote.description,
        issued_at: new Date().toISOString().slice(0, 10),
        currency: quote.currency,
        subtotal_cents: quote.subtotal_cents,
        vat_cents: quote.vat_cents,
        vat_rate_bp: quote.vat_rate_bp,
        total_cents: quote.total_cents,
        status: "draft",
        notes: quote.notes,
        converted_from_quote_id: quote.id,
      })
      .select("id, number")
      .maybeSingle();
    if (uniqueNumber(insertError)) throw invoiceNumberExistsError("talent");
    if (insertError) throw databaseError(insertError);
    if (!invoice) throw new Error("The invoice could not be created. Please try again.");
    if (lines?.length) {
      const { error: copyError } = await supabase
        .from("talent_billing_doc_lines")
        .insert(lines.map((l) => ({ ...l, doc_id: invoice.id })));
      if (copyError) throw databaseError(copyError);
    }
    // Converting implies the client accepted the quote.
    if (quote.status !== "accepted")
      await supabase
        .from("talent_billing_docs")
        .update({ status: "accepted", accepted_at: new Date().toISOString() })
        .eq("id", quote.id)
        .eq("user_id", userId);
    await logTalentBilling(
      supabase,
      userId,
      claims?.email,
      "convert_quote_to_invoice",
      invoice.id,
      `${quote.number} → ${invoice.number}`,
    );
    return invoice;
  });

/* --------------------------------------------------------------- payments */

export const listTalentInvoicePayments = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .inputValidator((d: unknown) => z.object({ doc_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const { data: doc, error } = await supabase
      .from("talent_billing_docs")
      .select("id, kind, number, currency, total_cents, status, due_date, allow_partial_payment")
      .eq("id", data.doc_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!doc) throw new Error("Invoice not found.");
    const { data: rows, error: payError } = await supabase
      .from("talent_invoice_payments")
      .select("id, amount_cents, paid_on, method, reference, notes, created_at")
      .eq("doc_id", data.doc_id)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (payError) throw databaseError(payError);
    const received = (rows ?? []).reduce((n, r) => n + Number(r.amount_cents), 0);
    return {
      doc,
      payments: rows ?? [],
      received_cents: received,
      outstanding_cents: Math.max(0, Number(doc.total_cents) - received),
    };
  });

export const recordTalentInvoicePayment = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z
      .object({
        doc_id: z.string().uuid(),
        amount_cents: z.number().int().positive(),
        paid_on: z.string().min(10).max(10),
        method: z.string().max(60).nullable().optional(),
        reference: z.string().max(120).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertBillingAccess(supabase, userId);
    const { data: doc, error } = await supabase
      .from("talent_billing_docs")
      .select("id, kind, number, total_cents, status")
      .eq("id", data.doc_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!doc) throw new Error("Invoice not found.");
    if (doc.kind !== "invoice") throw new Error("Payments can only be recorded against invoices.");
    if (doc.status === "draft")
      throw new Error("Send the invoice before recording a payment against it.");
    if (doc.status === "cancelled")
      throw new Error("This invoice is cancelled — no payment can be recorded.");
    const { data: existing, error: sumError } = await supabase
      .from("talent_invoice_payments")
      .select("amount_cents")
      .eq("doc_id", data.doc_id);
    if (sumError) throw databaseError(sumError);
    const already = (existing ?? []).reduce((n, r) => n + Number(r.amount_cents), 0);
    if (already + data.amount_cents > Number(doc.total_cents))
      throw new Error("That payment is more than the amount still outstanding on this invoice.");
    const { error: insertError } = await supabase.from("talent_invoice_payments").insert({
      doc_id: data.doc_id,
      user_id: userId,
      amount_cents: data.amount_cents,
      paid_on: data.paid_on,
      method: data.method ?? null,
      reference: data.reference ?? null,
    });
    if (insertError) throw databaseError(insertError);
    await logTalentBilling(
      supabase,
      userId,
      claims?.email,
      "record_invoice_payment",
      doc.id,
      label("invoice", doc.number),
      { amount_cents: data.amount_cents, paid_on: data.paid_on },
    );
    return { ok: true };
  });

export const deleteTalentInvoicePayment = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const { data: row, error } = await supabase
      .from("talent_invoice_payments")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!row) throw new Error("That payment could not be removed. Please try again.");
    return { ok: true };
  });

/* ---------------------------------------------------------------- clients */

const CLIENT_COLUMNS =
  "id, name, trading_name, client_type, contact_person, contact_title, emails, phone, address, address_suburb, province, postal_code, vat_number, company_registration_number, payment_terms_days, city, country, notes, archived_at, created_at";

export const listTalentClients = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .inputValidator((d: unknown) =>
    z.object({ includeArchived: z.boolean().optional() }).optional().parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    let q = supabase.from("talent_clients").select(CLIENT_COLUMNS).eq("user_id", userId);
    if (!data?.includeArchived) q = q.is("archived_at", null);
    const { data: rows, error } = await q.order("name", { ascending: true });
    if (error) throw databaseError(error);
    return {
      clients: (rows ?? []).map((c) => ({ ...c, relationship_manager_user_id: null })),
    };
  });

export const saveTalentClient = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1, "Client name is required").max(200),
        emails: z
          .array(z.string().trim().email("Enter a valid email address").max(200))
          .min(1, "Enter the client's email address")
          .max(20, "You can save up to 20 email addresses per client"),
        trading_name: text(200),
        client_type: text(80),
        contact_person: text(200),
        contact_title: text(120),
        phone: text(40),
        address: text(500),
        address_suburb: text(120),
        city: text(120),
        province: text(120),
        postal_code: text(20),
        country: text(120),
        vat_number: text(64),
        company_registration_number: text(80),
        payment_terms_days: z.number().int().min(0).max(365).nullable().optional(),
        notes: text(2000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const payload = {
      user_id: userId,
      name: data.name,
      emails: Array.from(new Set(data.emails.map((e) => e.toLowerCase()))),
      trading_name: data.trading_name || null,
      client_type: data.client_type || null,
      contact_person: data.contact_person || null,
      contact_title: data.contact_title || null,
      phone: data.phone || null,
      address: data.address || null,
      address_suburb: data.address_suburb || null,
      city: data.city || null,
      province: data.province || null,
      postal_code: data.postal_code || null,
      country: data.country || "South Africa",
      vat_number: data.vat_number || null,
      company_registration_number: data.company_registration_number || null,
      payment_terms_days: data.payment_terms_days ?? null,
      notes: data.notes || null,
    };
    const saved = data.id
      ? await supabase
          .from("talent_clients")
          .update(payload)
          .eq("id", data.id)
          .eq("user_id", userId)
          .select("id")
          .maybeSingle()
      : await supabase.from("talent_clients").insert(payload).select("id").maybeSingle();
    if (saved.error) throw databaseError(saved.error);
    if (!saved.data) throw new Error("That client could not be saved. Please try again.");
    return { id: saved.data.id };
  });

/** Warn-only duplicate check within the talent's own client book. */
export const checkTalentClientDuplicates = createServerFn({ method: "POST" })
  .middleware([requireTalentTermsAccepted])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().nullable().optional(),
        name: z.string().max(200).optional(),
        emails: z.array(z.string().max(200)).max(20).optional(),
        vat_number: z.string().max(64).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const { data: rows, error } = await supabase
      .from("talent_clients")
      .select("id, name, emails, vat_number, archived_at")
      .eq("user_id", userId);
    if (error) throw databaseError(error);
    const { findClientDuplicates } = await import("@/lib/client-duplicates");
    return findClientDuplicates(data, rows ?? []);
  });

/** Archive rather than delete, so issued documents keep their client; restore brings them back. */
export const setTalentClientArchived = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), archived: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertBillingAccess(supabase, userId);
    const { data: row, error } = await supabase
      .from("talent_clients")
      .update({ archived_at: data.archived ? new Date().toISOString() : null })
      .eq("id", data.id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!row) throw new Error("That client could not be found in your client book.");
    return { ok: true };
  });
