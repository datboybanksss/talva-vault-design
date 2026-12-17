import { createFileRoute } from "@tanstack/react-router";
import { queryOptions } from "@tanstack/react-query";
import { listAgencyBillingDocs } from "@/lib/agency.functions";
import { BillingApiProvider } from "@/components/billing/billing-api";
import { QuotesInvoicesWorkspace } from "@/components/billing/quotes-invoices-workspace";
import { useAgencyBillingApi } from "@/components/agency/agency-billing-api";
import { friendlyError } from "@/lib/friendly-error";

const listQO = queryOptions({
  queryKey: ["agency", "billing"],
  queryFn: () => listAgencyBillingDocs(),
});

export const Route = createFileRoute("/agency/quotes-invoices")({
  validateSearch: (search: Record<string, unknown>): { doc?: string } =>
    typeof search["doc"] === "string" && search["doc"].trim() ? { doc: search["doc"].trim() } : {},
  head: () => ({
    meta: [
      { title: "Quotes & Invoices · TalVault" },
      {
        name: "description",
        content:
          "Manage quotes and invoices for your talent roster — SARS-compliant invoicing with itemized VAT and previews.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(listQO);
  },
  errorComponent: ({ error }) => (
    <div className="tvp-card" style={{ padding: 24 }}>
      <h1 className="tvp-h1">Quotes & invoices</h1>
      <p className="tvp-muted">
        {friendlyError(error, "This page could not be loaded. Please try again.")}
      </p>
    </div>
  ),
  notFoundComponent: () => <div>Not found</div>,
  component: QIPage,
});

function QIPage() {
  const { doc } = Route.useSearch();
  const api = useAgencyBillingApi();
  return (
    <BillingApiProvider api={api}>
      <QuotesInvoicesWorkspace {...(doc ? { initialSearch: doc } : {})} />
    </BillingApiProvider>
  );
}
