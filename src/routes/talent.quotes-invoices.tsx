import { createFileRoute, Navigate } from "@tanstack/react-router";
import { BillingApiProvider } from "@/components/billing/billing-api";
import { QuotesInvoicesWorkspace } from "@/components/billing/quotes-invoices-workspace";
import { useTalentBillingApi } from "@/components/talent/talent-billing-api";
import {
  TalentBillingSettingsTab,
  TalentBillingUsage,
  TalentClientsTab,
  useTalentBillingPlan,
} from "@/components/talent/talent-billing-panels";
import { friendlyError } from "@/lib/friendly-error";

export const Route = createFileRoute("/talent/quotes-invoices")({
  head: () => ({
    meta: [
      { title: "Quotes & invoices · TalVault Talent" },
      {
        name: "description",
        content:
          "Create, send and track your own quotes and invoices, with your clients saved in one place.",
      },
      { property: "og:title", content: "Quotes & invoices · TalVault Talent" },
      {
        property: "og:description",
        content: "Your own quotes, invoices, payments and client book in TalVault.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: ({ error }) => (
    <div className="tvp-card" style={{ padding: 24 }}>
      <h1 className="tvp-h1">Quotes & invoices</h1>
      <p className="tvp-muted">
        {friendlyError(error, "This page could not be loaded. Please try again.")}
      </p>
    </div>
  ),
  notFoundComponent: () => <div>Not found</div>,
  component: TalentQuotesInvoices,
});

function TalentQuotesInvoices() {
  const api = useTalentBillingApi();
  const plan = useTalentBillingPlan();
  if (plan.isPending) return <p className="tvp-muted">Loading quotes and invoices…</p>;
  if (plan.isError)
    return (
      <div className="tvp-card" style={{ padding: 24 }}>
        <h1 className="tvp-h1">Quotes & invoices</h1>
        <p className="tvp-muted">
          This page could not be loaded.{" "}
          <button type="button" className="tvp-link" onClick={() => void plan.refetch()}>
            Try again
          </button>
        </p>
      </div>
    );
  // Only independent talent, and talent who already use it, have this page.
  if (!plan.data.access) return <Navigate to="/talent" />;
  return (
    <BillingApiProvider api={api}>
      <QuotesInvoicesWorkspace
        header={<TalentBillingUsage />}
        extraTabs={[
          { key: "clients", label: "Clients", render: () => <TalentClientsTab /> },
          { key: "settings", label: "Settings", render: () => <TalentBillingSettingsTab /> },
        ]}
      />
    </BillingApiProvider>
  );
}
