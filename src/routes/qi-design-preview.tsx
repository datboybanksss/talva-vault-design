// TEMPORARY design-review harness: the real Quotes & invoices screens with sample data
// and no saved records. Removed once the screenshots are taken.
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef } from "react";
import {
  BillingApiProvider,
  type BillingApi,
  type BillingRow,
} from "@/components/billing/billing-api";
import { QuotesInvoicesWorkspace } from "@/components/billing/quotes-invoices-workspace";
import { SendUsageCard } from "@/components/talent/talent-billing-panels";
import { BillingPlan } from "@/lib/talent-billing";

export const Route = createFileRoute("/qi-design-preview")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { plan?: string } =>
    typeof s["plan"] === "string" ? { plan: s["plan"] } : {},
  component: Preview,
});

const LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="64"><rect width="64" height="64" rx="14" fill="#7A1F5C"/><text x="32" y="43" font-family="Georgia" font-size="30" fill="#fff" text-anchor="middle">TM</text><text x="78" y="40" font-family="Georgia" font-size="22" fill="#7A1F5C">Thandi Mokoena</text></svg>',
  );
const LIMIT = "You've sent your 2 invoices for this cycle. Your allowance resets on 14 Jan 2027.";
const QUOTE_LIMIT = "You've sent your 2 quotes for this cycle. Your allowance resets on 14 Jan 2027.";
const row = (r: Partial<BillingRow> & Pick<BillingRow, "id" | "kind" | "number" | "status">): BillingRow => ({
  client_name: "Kalahari Retail Group",
  talent_name: null,
  issued_at: "2026-12-10",
  due_date: "2027-01-09",
  paid_at: null,
  currency: "ZAR",
  total_cents: 1380000,
  notes: null,
  shared_with_talent: false,
  converted_from_quote_id: null,
  description: "Brand campaign — summer 2027",
  allow_partial_payment: false,
  received_cents: 0,
  ...r,
});
const ROWS: BillingRow[] = [
  row({ id: "d1", kind: "invoice", number: "DRAFT-8K2M4Q", status: "draft", description: "Voice-over session", total_cents: 450000, issued_at: "2026-12-17" }),
  row({ id: "i2", kind: "invoice", number: "INV-2026-0002", status: "partial", total_cents: 1380000, received_cents: 600000, allow_partial_payment: true, converted_from_quote_id: "q1" }),
  row({ id: "i1", kind: "invoice", number: "INV-2026-0001", status: "sent", client_name: "Blue Crane Studios", description: "Half-day shoot", total_cents: 650000, issued_at: "2026-12-05" }),
  row({ id: "q2", kind: "quote", number: "QT-2026-0002", status: "sent", client_name: "Blue Crane Studios", description: "Product launch MC", total_cents: 900000, due_date: "2026-12-28" }),
  row({ id: "q1", kind: "quote", number: "QT-2026-0001", status: "accepted", issued_at: "2026-12-02", due_date: "2026-12-16" }),
];

function Preview() {
  const { plan = "free" } = Route.useSearch();
  const plus = plan === "plus";
  const rows = useRef(ROWS.map((r) => ({ ...r })));
  const api = useMemo((): BillingApi => {
    const find = (id: string) => rows.current.find((r) => r.id === id);
    const send = async (id: string) => {
      const r = find(id);
      if (!plus && r?.status === "draft") throw new Error(r.kind === "quote" ? QUOTE_LIMIT : LIMIT);
      if (r) Object.assign(r, { status: "sent", number: r.kind === "quote" ? "QT-2026-0003" : "INV-2026-0003" });
      return { number: r?.number ?? "" };
    };
    return {
      scope: "talent",
      features: { talent: false, senderVerification: false, clientManager: false },
      clientHint: () => <>Change these details under Clients. </>,
      listDocs: async () => rows.current.map((r) => ({ ...r })),
      getFull: async ({ data }) => {
        const r = find(data.id) ?? rows.current[0]!;
        return {
          doc: {
            ...r,
            client_id: "c1",
            recipient_contact_person: "Naledi Dlamini",
            recipient_address: "14 Bree Street, Cape Town, Western Cape, 8001, South Africa",
            recipient_vat_number: "4870123456",
            recipient_email: "accounts@kalahariretail.example",
            recipient_emails: ["accounts@kalahariretail.example"],
            acceptance_window_days: r.kind === "quote" ? 14 : null,
            payment_terms_days: r.kind === "invoice" ? 30 : null,
            notes: "Usage: South Africa, 12 months, digital and in-store.",
          },
          lines: [
            { id: "l1", description: "Full-day shoot", quantity: 1, unit_price_cents: 900000, vat_rate_bp: plus ? 1500 : 0, sort_order: 0 },
            { id: "l2", description: "Usage licence, 12 months", quantity: 1, unit_price_cents: 300000, vat_rate_bp: plus ? 1500 : 0, sort_order: 1 },
          ],
        };
      },
      save: async ({ data }) => ({ id: data.id ?? "d1" }),
      send: ({ data }) => send(data.id),
      markSent: ({ data }) => send(data.id),
      setStatus: async () => ({}),
      remove: async () => ({}),
      convert: async () => ({}),
      reserveInvoiceNumber: async () => "INV-2026-0003",
      getSettings: async () => ({
        name: "Thandi Mokoena",
        contact_email: "thandi@example.com",
        phone: "082 555 0142",
        country: "South Africa",
        billing_address: "22 Jan Smuts Avenue, Rosebank, Johannesburg, Gauteng, 2196, South Africa",
        is_vat_registered: plus,
        vat_number: plus ? "4123456789" : null,
        default_vat_rate_bp: plus ? 1500 : 0,
        default_quote_acceptance_days: 14,
        default_invoice_payment_days: 30,
        bank_name: "Example Bank",
        bank_account_holder: "T Mokoena",
        bank_account_number: "62000000000",
        bank_branch_code: "250655",
        payment_instructions: "Please use the invoice number as your reference.",
        logo_url: plus ? LOGO : null,
        accent_color: plus ? "#7A1F5C" : null,
      }),
      listPayments: async () => {
        throw new Error("Sample data only");
      },
      recordPayment: async () => ({}),
      deletePayment: async () => ({}),
      listClients: async () => ({ clients: [] }),
      saveClient: async () => ({ id: "c1" }),
      checkClientDuplicates: async () => ({ name: null, email: null, vat_number: null }),
    };
  }, [plus]);
  const usage = BillingPlan.parse(
    plus
      ? { access: true, plan: "plus", cycle_end: "2027-01-14T10:00:00Z", quotes_used: 2, quotes_limit: null, invoices_used: 2, invoices_limit: null, branding: true }
      : { access: true, plan: "free", cycle_end: "2027-01-14T10:00:00Z", quotes_used: 2, quotes_limit: 2, invoices_used: 2, invoices_limit: 2, quotes_message: QUOTE_LIMIT, invoices_message: LIMIT },
  );
  return (
    <div className="tv-app" style={{ display: "block" }}>
      <main className="tvp-main" style={{ marginLeft: 0 }}>
        <BillingApiProvider api={api}>
          <QuotesInvoicesWorkspace header={<SendUsageCard plan={usage} />} />
        </BillingApiProvider>
      </main>
    </div>
  );
}
