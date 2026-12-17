import { describe, expect, it } from "vitest";
import { paymentInstructionsToShow, paymentReferenceLine } from "./billing-payment-reference";

describe("payment reference on an invoice", () => {
  it("names the invoice number in the one reference line", () => {
    expect(paymentReferenceLine("INV-2026-0003")).toBe(
      "Please use INV-2026-0003 as your payment reference.",
    );
  });
  it("leaves out a generic copy of the reference line from the sender's instructions", () => {
    expect(
      paymentInstructionsToShow("Please use the invoice number as your reference."),
    ).toBeNull();
    expect(
      paymentInstructionsToShow(
        "Email proof of payment to accounts@example.co.za\nUse the invoice number as your payment reference",
      ),
    ).toBe("Email proof of payment to accounts@example.co.za");
  });
  it("keeps every other instruction exactly as written", () => {
    const text = "Payment within 30 days.\nEFT only; no cash deposits.";
    expect(paymentInstructionsToShow(text)).toBe(text);
    expect(paymentInstructionsToShow("  ")).toBeNull();
    expect(paymentInstructionsToShow(null)).toBeNull();
  });
});
