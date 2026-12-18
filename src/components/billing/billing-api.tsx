import { createContext, useContext, type ReactNode } from "react";
import type { BillingLine } from "@/lib/billing";
import type { AgencyClient } from "@/components/agency/clients-panel";
import type { ClientDuplicates } from "@/lib/client-duplicates";

/**
 * What the shared Quotes & invoices screens need from a portal. The Agency portal
 * supplies its agency functions and the Talent portal its own, so there is one
 * screen and two sets of records that never mix.
 */
export type BillingStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "declined"
  | "partial"
  | "paid"
  | "overdue"
  | "cancelled";

export type BillingRow = {
  id: string;
  kind: "quote" | "invoice";
  number: string;
  client_name: string | null;
  talent_name: string | null;
  talent_link_id?: string | null;
  issued_at: string;
  due_date: string | null;
  paid_at: string | null;
  currency: string;
  total_cents: number;
  status: BillingStatus;
  notes: string | null;
  shared_with_talent: boolean;
  converted_from_quote_id: string | null;
  description: string | null;
  allow_partial_payment: boolean;
  received_cents?: number;
};

export type BillingFull = {
  doc: {
    id: string;
    kind: "quote" | "invoice";
    number: string;
    description: string | null;
    client_id: string | null;
    client_name: string | null;
    recipient_contact_person: string | null;
    talent_name?: string | null;
    issued_at: string;
    due_date: string | null;
    currency: string;
    status: BillingStatus;
    notes: string | null;
    shared_with_talent?: boolean | null;
    allow_partial_payment: boolean | null;
    recipient_address: string | null;
    recipient_vat_number: string | null;
    recipient_email: string | null;
    recipient_emails: string[] | null;
    acceptance_window_days: number | null;
    payment_terms_days: number | null;
  };
  lines: {
    id: string;
    description: string;
    quantity: number | string;
    unit_price_cents: number;
    vat_rate_bp: number;
    sort_order: number | null;
  }[];
};

export type BillingSettings = {
  name: string;
  contact_email?: string | null;
  phone?: string | null;
  country?: string | null;
  business_type?: string | null;
  billing_address?: string | null;
  is_vat_registered?: boolean | null;
  vat_number?: string | null;
  default_vat_rate_bp?: number | null;
  default_quote_acceptance_days?: number | null;
  default_invoice_payment_days?: number | null;
  main_contact_first_name?: string | null;
  main_contact_last_name?: string | null;
  main_contact_email?: string | null;
  main_contact_phone?: string | null;
  logo_url?: string | null;
  accent_color?: string | null;
  billing_from_email?: string | null;
  billing_from_name?: string | null;
  billing_from_verified_at?: string | null;
  bank_name?: string | null;
  bank_account_holder?: string | null;
  bank_account_number?: string | null;
  bank_branch_code?: string | null;
  payment_instructions?: string | null;
};

export type BillingSaveInput = {
  id?: string | undefined;
  kind: "quote" | "invoice";
  number?: string | undefined;
  client_id?: string | null;
  client_name: string | null;
  recipient_contact_person?: string | null;
  save_client?: boolean;
  talent_name: string | null;
  description: string | null;
  issued_at: string;
  due_date: string | null;
  currency: string;
  status: BillingStatus;
  notes: string | null;
  shared_with_talent: boolean;
  allow_partial_payment: boolean;
  recipient_address: string | null;
  recipient_vat_number: string | null;
  recipient_email: string | null;
  recipient_emails?: string[];
  acceptance_window_days: number | null;
  payment_terms_days: number | null;
  lines: (Omit<BillingLine, "id"> & { id?: string | undefined })[];
};

export type BillingPayments = {
  doc: {
    id: string;
    kind: string;
    number: string;
    currency: string;
    total_cents: number;
    status: string;
    due_date: string | null;
    allow_partial_payment: boolean;
  };
  payments: {
    id: string;
    amount_cents: number;
    paid_on: string;
    method: string | null;
    reference: string | null;
    notes: string | null;
    created_at: string;
  }[];
  received_cents: number;
  outstanding_cents: number;
};

export type BillingClientInput = {
  id?: string | undefined;
  name: string;
  trading_name: string | null;
  client_type: string | null;
  contact_person: string | null;
  contact_title: string | null;
  emails: string[];
  phone: string | null;
  address: string | null;
  address_suburb: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  country: string;
  vat_number: string | null;
  company_registration_number: string | null;
  payment_terms_days: number | null;
  relationship_manager_user_id: string | null;
  notes: string | null;
};

type Call<I, O> = (opts: { data: I }) => Promise<O>;

export type BillingApi = {
  /** Keeps each portal's cached lists apart. */
  scope: "agency" | "talent";
  features: {
    /** Agency only: a talent on the document, and sharing it with them. */
    talent: boolean;
    /** Agency only: a verified sending address is needed before emailing. */
    senderVerification: boolean;
    /** Agency only: a relationship manager on each client. */
    clientManager: boolean;
  };
  /** Where a saved client's details are changed, shown under the client on a draft. */
  clientHint: (clientId: string) => ReactNode;
  listDocs: () => Promise<BillingRow[]>;
  getFull: Call<{ id: string }, BillingFull>;
  save: Call<BillingSaveInput, { id: string }>;
  send: Call<
    { id: string; recipients?: string[] },
    { number: string; delivery?: { to: string; sent: boolean }[] }
  >;
  markSent: Call<{ id: string }, { number: string }>;
  /**
   * Portals with a send allowance: why this document cannot be sent or marked as sent yet
   * (its limit sentence), or null. A document already counted is never blocked.
   */
  sendBlock?: Call<{ id: string }, { message: string | null }>;
  setStatus: Call<{ id: string; status: BillingStatus }, unknown>;
  remove: Call<{ id: string }, unknown>;
  convert: Call<{ quote_id: string; invoice_number: string }, unknown>;
  reserveInvoiceNumber: () => Promise<string>;
  getSettings: () => Promise<BillingSettings>;
  listPayments: Call<{ doc_id: string }, BillingPayments>;
  recordPayment: Call<
    {
      doc_id: string;
      amount_cents: number;
      paid_on: string;
      method?: string | null;
      reference?: string | null;
    },
    unknown
  >;
  deletePayment: Call<{ id: string }, unknown>;
  listClients: Call<{ includeArchived?: boolean }, { clients: AgencyClient[] }>;
  saveClient: Call<BillingClientInput, { id: string }>;
  checkClientDuplicates: Call<
    { id?: string | null; name?: string; emails?: string[]; vat_number?: string },
    ClientDuplicates
  >;
  setShared?: Call<{ id: string; shared: boolean }, unknown>;
  roster?: () => Promise<{ id: string; displayName: string; status: string }[]>;
  linkDoc?: Call<{ doc_id: string; talent_link_id: string }, unknown>;
};

const BillingApiContext = createContext<BillingApi | null>(null);

export function BillingApiProvider({ api, children }: { api: BillingApi; children: ReactNode }) {
  return <BillingApiContext.Provider value={api}>{children}</BillingApiContext.Provider>;
}

/** The portal's billing functions; null outside a Quotes & invoices screen. */
export function useOptionalBillingApi() {
  return useContext(BillingApiContext);
}

export function useBillingApi(): BillingApi {
  const api = useContext(BillingApiContext);
  if (!api) throw new Error("Quotes & invoices needs its portal's billing functions.");
  return api;
}
