import { fmtLongDate } from "@/lib/notice-email";

const steps = (documents: boolean) =>
  [
    { key: "type", label: "1. Who are you inviting?" },
    { key: "details", label: documents ? "2. Details and documents" : "2. Details" },
    { key: "review", label: "3. Review email" },
  ] as const;

/** Step indicator for the Admin New invitation journey. */
export function InviteSteps({
  current,
  documents = true,
}: {
  current: "details" | "review";
  /** False for talent invitations, which have no document step. */
  documents?: boolean;
}) {
  return (
    <ol className="tvp-steps" aria-label="Invitation steps">
      {steps(documents).map((s) => (
        <li key={s.key} aria-current={s.key === current ? "step" : undefined}>
          {s.label}
        </li>
      ))}
    </ol>
  );
}

/** The expiry date the invitation will carry if sent today. */
export function previewExpiry(days: number) {
  return fmtLongDate(new Date(Date.now() + days * 86400000).toISOString());
}
