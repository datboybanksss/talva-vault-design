import { AccessibleModal } from "@/components/shared/accessible-modal";
import { X, Printer, Send } from "lucide-react";
import { BillingDocument, type BillingDocAgency, type BillingDocRecord } from "./billing-document";
import type { BillingLine } from "@/lib/billing";

export function BillingPreviewDialog({
  open,
  onClose,
  doc,
  lines,
  agency,
  canSend,
  canMarkSent,
  sendDisabledReason,
  markSentDisabledReason,
  onSend,
  sending,
  onMarkSent,
  markingSent,
  sendFrom,
  recipients,
  notice,
}: {
  open: boolean;
  onClose: () => void;
  doc: BillingDocRecord;
  lines: BillingLine[];
  agency: BillingDocAgency;
  canSend?: boolean;
  canMarkSent?: boolean;
  sendDisabledReason?: string;
  markSentDisabledReason?: string;
  onSend?: () => void;
  sending?: boolean;
  onMarkSent?: () => void;
  markingSent?: boolean;
  sendFrom?: string | null;
  recipients?: string[];
  /** Why the last send was refused, shown in the dialog where the Send buttons are. */
  notice?: string | null;
}) {
  if (!open) return null;
  return (
    <AccessibleModal onClose={onClose} label="Billing preview">
      <div
        className="billing-preview-overlay"
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.55)",
          zIndex: 60,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: 24,
          overflowY: "auto",
        }}
        onClick={onClose}
      >
        <div
          style={{ background: "#fff", borderRadius: 8, maxWidth: 900, width: "100%" }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* The buttons and any refusal stay in view together while the document scrolls. */}
          <div
            className="billing-preview-toolbar"
            style={{
              position: "sticky",
              top: 0,
              background: "#fff",
              borderRadius: "8px 8px 0 0",
              zIndex: 1,
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                padding: "12px 16px",
                borderBottom: "1px solid #eee",
              }}
            >
              <h2 style={{ fontWeight: 700, fontSize: "inherit", margin: 0, color: "#111" }}>
                Preview{" "}
                {doc.kind === "quote"
                  ? "quotation"
                  : agency.is_vat_registered
                    ? "tax invoice"
                    : "invoice"}
              </h2>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "flex-end",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <button className="tvp-secondary" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  Print / Save PDF
                </button>
                {onSend && (
                  <button
                    className="tvp-primary"
                    onClick={canSend ? onSend : undefined}
                    disabled={!canSend || sending}
                    title={
                      canSend
                        ? `Email this ${doc.kind === "quote" ? "quotation" : "invoice"} to the recipients`
                        : (sendDisabledReason ?? "Save this draft first before sending.")
                    }
                  >
                    <Send className="h-4 w-4" />
                    {sending ? "Sending…" : doc.kind === "quote" ? "Send quote" : "Send invoice"}
                  </button>
                )}
                {onMarkSent && (
                  <button
                    className="tvp-secondary"
                    onClick={onMarkSent}
                    disabled={!canMarkSent || markingSent || sending}
                    title={
                      canMarkSent
                        ? "Mark as sent without emailing the client"
                        : (markSentDisabledReason ?? "Save this draft first.")
                    }
                  >
                    {markingSent ? "Updating…" : "Mark as sent"}
                  </button>
                )}
                <button title="Close preview" className="tvp-mini-btn" onClick={onClose}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {notice && (
              <div
                className="billing-preview-notice"
                role="status"
                style={{
                  padding: "10px 16px",
                  borderBottom: "1px solid #eee",
                  fontSize: 13,
                  lineHeight: 1.45,
                  color: "#111",
                  background: "#fbf6ec",
                }}
              >
                {notice}
              </div>
            )}
          </div>
          {(sendFrom || (recipients && recipients.length > 0)) && (
            <div
              className="billing-preview-toolbar"
              style={{
                padding: "8px 16px",
                borderBottom: "1px solid #eee",
                fontSize: 12,
                color: "#5b5850",
              }}
            >
              {sendFrom && (
                <div>
                  <strong>From:</strong> {sendFrom}
                </div>
              )}
              <div>
                <strong>To:</strong>{" "}
                {recipients && recipients.length > 0
                  ? recipients.join(", ")
                  : "No recipients added yet"}
              </div>
            </div>
          )}
          <div className="billing-preview-body" style={{ padding: 20, background: "#f2f1ed" }}>
            <div style={{ background: "#fff", boxShadow: "0 2px 12px rgba(0,0,0,0.08)" }}>
              <BillingDocument doc={doc} lines={lines} agency={agency} />
            </div>
          </div>
        </div>
        <style>{`
        @media (max-width: 640px) {
          .billing-preview-overlay { padding: 8px !important; }
          .billing-preview-body { padding: 8px !important; overflow-x: auto; }
          .billing-preview-body > div { min-width: 600px; }
          .billing-preview-body .billing-doc { padding: 20px 16px !important; }
        }
        @media print {
          body * { visibility: hidden !important; }
          .billing-preview-overlay, .billing-preview-overlay * { visibility: visible !important; }
          .billing-preview-overlay { position: absolute !important; inset: 0 !important; background: #fff !important; padding: 0 !important; overflow: visible !important; }
          .billing-preview-toolbar { display: none !important; }
        }
      `}</style>
      </div>
    </AccessibleModal>
  );
}
