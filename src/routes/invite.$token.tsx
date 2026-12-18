import { NameFields } from "@/components/shared/name-fields";
import { joinName, nameComplete, splitName } from "@/lib/person-name";
import { recordPasswordSignIn } from "@/lib/completed-sign-in";
import { TalVaultIcon, TalVaultWordmark } from "@/components/brand/talvault-logo";
import { friendlyError } from "@/lib/friendly-error";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Lock, FolderLock, FileText, Users, Check, ArrowLeft, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PasswordInput } from "@/components/password-input";
import {
  MIN_PW_LENGTH,
  PW_POLICY_HINT,
  checkRequirements,
  scorePassword,
  validateNewPassword,
  friendlyAuthError,
  type PasswordStepProps,
} from "@/lib/password";
import {
  resolveAgencyInvitationToken,
  activateAgencyInvitation,
  type ResolvedInvitation,
} from "@/lib/agency-activation.functions";
import { AGENCY_ACTIVATION_STEPS, AGENCY_ACTIVATION_STEP_COUNT } from "@/lib/activation-steps";
import {
  InviteAccountGatePanel,
  useInviteAccountGate,
} from "@/components/shared/invite-account-gate";
import { LegalDocumentView } from "@/components/shared/legal-document-view";
import { formatTermsVersion } from "@/lib/terms-version";
import { getCurrentLegalDocument, type CurrentLegalDocument } from "@/lib/legal.functions";

export const Route = createFileRoute("/invite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Activate your Agency workspace · TalVault" },
      {
        name: "description",
        content: "Accept your TalVault agency invitation and set up your workspace.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const nav = useNavigate();

  const inviteQ = useQuery({
    queryKey: ["agency-invite-token", token],
    queryFn: () => resolveAgencyInvitationToken({ data: { token } }),
    staleTime: 30_000,
    retry: false,
  });

  return (
    <div className="tv-auth tv-auth--invite">
      <BrandingPanel />
      <section className="tv-auth-panel">
        <div className="tv-auth-card" style={{ maxWidth: 520 }}>
          {inviteQ.isLoading ? (
            <div className="tv-auth-tag">Loading your invitation…</div>
          ) : !inviteQ.data ? (
            <TerminalError
              title="Something went wrong"
              body="We couldn't load this invitation. Please try again or contact your administrator."
            />
          ) : inviteQ.data.ok === false ? (
            <TerminalError
              title={terminalTitle(inviteQ.data.reason)}
              body={terminalBody(inviteQ.data.reason)}
            />
          ) : (
            <InviteBody
              invite={inviteQ.data}
              token={token}
              onDone={() => {
                void nav({ to: "/agency" });
              }}
            />
          )}
        </div>
      </section>
    </div>
  );
}

function InviteBody({
  invite,
  token,
  onDone,
}: {
  invite: Extract<ResolvedInvitation, { ok: true }>;
  token: string;
  onDone: () => void;
}) {
  const gate = useInviteAccountGate({ token, kind: "agency", invitedEmail: invite.email });

  if (gate.state !== "new-account") {
    return (
      <InviteAccountGatePanel
        eyebrow="Agency Activation"
        token={token}
        kind="agency"
        invitedEmail={invite.email}
        state={gate.state}
        signedInEmail={gate.signedInEmail}
        error={gate.error}
        onUseDifferentAccount={async () => {
          await supabase.auth.signOut();
          window.location.reload();
        }}
      />
    );
  }

  return <Wizard invite={invite} token={token} onDone={onDone} />;
}

function terminalTitle(reason: Exclude<ResolvedInvitation, { ok: true }>["reason"]): string {
  switch (reason) {
    case "expired":
      return "This invitation has expired";
    case "accepted":
      return "Invitation already accepted";
    case "revoked":
      return "Invitation revoked";
    case "throttled":
      return "Too many attempts";
    case "unsupported":
      return "Unsupported invitation";
    default:
      return "Invitation not found";
  }
}
function terminalBody(reason: Exclude<ResolvedInvitation, { ok: true }>["reason"]): string {
  switch (reason) {
    case "expired":
      return "Contact your TalVault administrator to receive a fresh invitation link.";
    case "accepted":
      return "This invitation has already been used. Sign in to your account instead.";
    case "revoked":
      return "This invitation has been withdrawn. Contact your administrator for a new one.";
    case "throttled":
      return "We've paused this link for a few minutes after too many attempts. Please wait and try again, or contact your administrator.";
    case "unsupported":
      return "This link isn't handled by the Agency Activation flow.";
    default:
      return "The link you followed doesn't match any active invitation. Double-check the URL or contact your administrator.";
  }
}

function TerminalError({ title, body }: { title: string; body: string }) {
  return (
    <>
      <div className="tv-auth-eyebrow">Agency Activation</div>
      <h2 className="tv-auth-title">{title}</h2>
      <p className="tv-auth-tag">{body}</p>
      <div className="tv-auth-back" style={{ marginTop: 24 }}>
        <Link to="/auth" className="tv-auth-link">
          Go to sign in →
        </Link>
      </div>
    </>
  );
}

/* --------------------------------- Wizard --------------------------------- */

type StepKey = number;

function Wizard({
  invite,
  token,
  onDone,
}: {
  invite: Extract<ResolvedInvitation, { ok: true }>;
  token: string;
  onDone: () => void;
}) {
  const [step, setStep] = useState<StepKey>(1);
  const [firstName, setFirstName] = useState(() => splitName(invite.contact_person ?? "").first);
  const [surname, setSurname] = useState(() => splitName(invite.contact_person ?? "").surname);
  // Stored as one full name, as before.
  const displayName = joinName(firstName, surname);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = useMemo(() => scorePassword(password), [password]);
  const req = useMemo(() => checkRequirements(password), [password]);

  const legalQ = useQuery({
    queryKey: ["legal-doc", "agency"],
    queryFn: () => getCurrentLegalDocument({ data: { doc_type: "agency" } }),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const legal = legalQ.data ?? null;

  const activate = useMutation({
    mutationFn: () =>
      activateAgencyInvitation({
        data: {
          token,
          email: invite.email,
          display_name: displayName.trim(),
          phone: phone.trim() || undefined,
          password,
          terms_accepted: true as const,
          terms_document_id: legal!.id,
          terms_body_sha256: legal!.body_sha256,
        },
      }),
    onSuccess: async (res) => {
      if (!res.ok) {
        setError(res.message);
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: res.email,
        password,
      });
      if (error) {
        setError(friendlyAuthError(error));
        return;
      }
      await recordPasswordSignIn();
      onDone();
    },
    onError: (e: Error) => setError(friendlyError(e, "Activation failed.")),
  });

  const goNext = () => {
    setError(null);
    if (step === 2) {
      if (!nameComplete(firstName, surname)) {
        setError("Please enter your first name and your surname.");
        return;
      }
    }
    if (step === 3) {
      const v = validateNewPassword(password);
      if (v) {
        setError(v);
        return;
      }
      if (password !== confirmPw) {
        setError("Passwords do not match.");
        return;
      }
    }
    setStep((s) => (s < AGENCY_ACTIVATION_STEP_COUNT ? s + 1 : s));
  };
  const goBack = () => {
    setError(null);
    setStep((s) => (s > 1 ? s - 1 : s));
  };

  const submit = () => {
    setError(null);
    if (!legal) {
      setError("The Terms & Conditions are still loading. Please try again in a moment.");
      return;
    }
    if (!terms) {
      setError("You must accept the Terms & Conditions to continue.");
      return;
    }
    activate.mutate();
  };

  return (
    <>
      <ProgressBar step={step} />
      <div className="tv-auth-eyebrow" style={{ marginTop: 4 }}>
        Agency Activation · Step {step} of {AGENCY_ACTIVATION_STEP_COUNT}
      </div>

      {step === 1 && <Step1 invite={invite} onContinue={goNext} />}
      {step === 2 && (
        <Step2
          firstName={firstName}
          surname={surname}
          setFirstName={setFirstName}
          setSurname={setSurname}
          phone={phone}
          setPhone={setPhone}
          onBack={goBack}
          onContinue={goNext}
          error={error}
        />
      )}
      {step === 3 && (
        <Step3
          password={password}
          setPassword={setPassword}
          confirmPw={confirmPw}
          setConfirmPw={setConfirmPw}
          strength={strength}
          req={req}
          onBack={goBack}
          onContinue={goNext}
          error={error}
        />
      )}
      {step === 4 && (
        <Step4
          agencyName={invite.agency_name}
          terms={terms}
          setTerms={setTerms}
          onBack={goBack}
          onSubmit={submit}
          busy={activate.isPending}
          error={error}
          legal={legal}
          legalLoading={legalQ.isLoading}
        />
      )}
    </>
  );
}

function ProgressBar({ step }: { step: number }) {
  return (
    <div
      style={{ display: "flex", gap: 6, marginBottom: 20 }}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={AGENCY_ACTIVATION_STEP_COUNT}
      aria-valuenow={step}
    >
      {AGENCY_ACTIVATION_STEPS.map((s) => (
        <div
          key={s.key}
          aria-label={s.title}
          style={{
            flex: 1,
            height: 6,
            borderRadius: "var(--r-sm)",
            background: s.num <= step ? "var(--teal-700)" : "var(--line-200)",
            transition: "background 200ms ease",
          }}
        />
      ))}
    </div>
  );
}

/* ------------------------------- Steps ------------------------------------ */

function Step1({
  invite,
  onContinue,
}: {
  invite: Extract<ResolvedInvitation, { ok: true }>;
  onContinue: () => void;
}) {
  return (
    <>
      <h2 className="tv-auth-title">Accept Agency Invite</h2>
      <p className="tv-auth-tag">
        You've been invited to activate the workspace for{" "}
        <strong style={{ color: "var(--ink-900)" }}>{invite.agency_name}</strong>.
        {invite.kind === "staff" && invite.role ? (
          <>
            {" "}
            Role: <strong style={{ color: "var(--ink-900)" }}>{invite.role}</strong>.
          </>
        ) : null}
      </p>
      <div className="tv-auth-field" style={{ marginTop: 20 }}>
        <label htmlFor="invited-email" style={{ fontWeight: 700, color: "var(--ink-900)" }}>
          Email address used for invite
        </label>
        <input
          id="invited-email"
          type="email"
          value={invite.email}
          readOnly
          disabled
          aria-readonly="true"
          style={{
            background: "var(--surface-soft)",
            color: "var(--ink-900)",
            cursor: "not-allowed",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "flex-start",
          background: "var(--st-info-bg)",
          color: "var(--st-info-fg)",
          padding: "12px 14px",
          borderRadius: "var(--r-sm)",
          marginTop: 12,
          fontSize: 13,
          lineHeight: 1.5,
        }}
      >
        <Info className="h-4 w-4" style={{ flex: "0 0 auto", marginTop: 2 }} aria-hidden="true" />
        <p style={{ margin: 0 }}>
          <strong>Email must match the invite.</strong>{" "}
          <span style={{ color: "var(--ink-500)" }}>
            The Agency user must register with the same email address used in the invitation.
          </span>
        </p>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24 }}>
        <button
          type="button"
          className="tv-auth-submit"
          onClick={onContinue}
          style={{
            width: "auto",
            marginTop: 0,
            padding: "0 28px",
            height: 46,
            borderRadius: "var(--r-sm)",
          }}
        >
          Continue
        </button>
      </div>
    </>
  );
}

function Step2({
  firstName,
  surname,
  setFirstName,
  setSurname,
  phone,
  setPhone,
  onBack,
  onContinue,
  error,
}: {
  firstName: string;
  surname: string;
  setFirstName: (v: string) => void;
  setSurname: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  onBack: () => void;
  onContinue: () => void;
  error: string | null;
}) {
  return (
    <>
      <h2 className="tv-auth-title">Confirm your details</h2>
      <p className="tv-auth-tag">
        Tell us who you are. You can update this later from Account Settings.
      </p>
      <NameFields
        signUp
        required
        first={firstName}
        surname={surname}
        onFirst={setFirstName}
        onSurname={setSurname}
      />
      <div className="tv-auth-field">
        <label htmlFor="phone">Phone (optional)</label>
        <input
          id="phone"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+27 71 234 5678"
          autoComplete="tel"
        />
      </div>
      {error && <div className="tv-auth-alert">{error}</div>}
      <StepButtons onBack={onBack} onContinue={onContinue} />
    </>
  );
}

function Step3({
  password,
  setPassword,
  confirmPw,
  setConfirmPw,
  strength,
  req,
  onBack,
  onContinue,
  error,
}: PasswordStepProps) {
  return (
    <>
      <h2 className="tv-auth-title">Create your password</h2>
      <p className="tv-auth-tag">
        Choose a strong password. You'll use this to sign in from now on.
      </p>
      <div className="tv-auth-field">
        <label htmlFor="password">Password</label>
        <PasswordInput
          id="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder={`At least ${MIN_PW_LENGTH} characters`}
          minLength={MIN_PW_LENGTH}
        />
        <div className="tv-auth-hint">{PW_POLICY_HINT}</div>
        {password.length > 0 && (
          <>
            <ul className="tv-auth-reqs" aria-live="polite">
              <li className={req.length ? "ok" : ""}>
                {req.length ? "✓" : "•"} At least {MIN_PW_LENGTH} characters
              </li>
              <li className={req.upper ? "ok" : ""}>{req.upper ? "✓" : "•"} An uppercase letter</li>
              <li className={req.lower ? "ok" : ""}>{req.lower ? "✓" : "•"} A lowercase letter</li>
              <li className={req.number ? "ok" : ""}>{req.number ? "✓" : "•"} A number</li>
              <li className={req.special ? "ok" : ""}>
                {req.special ? "✓" : "•"} A special character
              </li>
            </ul>
            <div className="tv-auth-strength" aria-live="polite">
              <div className="tv-auth-strength-bar">
                <div
                  className="tv-auth-strength-fill"
                  style={{ width: `${strength.pct}%`, background: strength.color }}
                />
              </div>
              <div className="tv-auth-strength-row">
                <span className="tv-auth-strength-label">Strength</span>
                <span className={`tv-auth-strength-value ${strength.tier}`}>{strength.label}</span>
              </div>
            </div>
          </>
        )}
      </div>
      <div className="tv-auth-field">
        <label htmlFor="confirm">Confirm password</label>
        <PasswordInput
          id="confirm"
          value={confirmPw}
          onChange={setConfirmPw}
          autoComplete="new-password"
          placeholder="Re-enter your password"
          minLength={MIN_PW_LENGTH}
        />
      </div>
      {error && <div className="tv-auth-alert">{error}</div>}
      <StepButtons onBack={onBack} onContinue={onContinue} />
    </>
  );
}

function Step4({
  agencyName,
  terms,
  setTerms,
  onBack,
  onSubmit,
  busy,
  error,
  legal,
  legalLoading,
}: {
  agencyName: string;
  terms: boolean;
  setTerms: (v: boolean) => void;
  onBack: () => void;
  onSubmit: () => void;
  busy: boolean;
  error: string | null;
  legal: CurrentLegalDocument;
  legalLoading: boolean;
}) {
  return (
    <>
      <h2 className="tv-auth-title">Terms &amp; Conditions</h2>
      <p className="tv-auth-tag">
        Please read and accept our terms to complete setup for <strong>{agencyName}</strong>.
      </p>
      {legal ? (
        <>
          <p style={{ margin: "12px 0 0", fontWeight: 650, fontSize: 15 }}>
            TalVault Terms &amp; Conditions (Summary)
          </p>
          <div className="tv-auth-hint" style={{ marginTop: 4 }}>
            {formatTermsVersion(legal.version)} ·{" "}
            <a
              href="/legal/terms/agency"
              target="_blank"
              rel="noopener noreferrer"
              className="tv-auth-link"
            >
              Read the full terms
            </a>
          </div>
          <LegalDocumentView body={legal.body} />
        </>
      ) : (
        <div className="tv-auth-hint" style={{ marginTop: 12 }}>
          {legalLoading
            ? "Loading the latest Terms & Conditions…"
            : "We couldn't load the Terms & Conditions just now. Please refresh the page and try again."}
        </div>
      )}
      <label
        style={{
          display: "flex",
          gap: 10,
          alignItems: "flex-start",
          marginTop: 16,
          cursor: "pointer",
          fontSize: 14,
        }}
      >
        <input
          type="checkbox"
          required
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          style={{ marginTop: 3, width: 16, height: 16 }}
        />
        <span>I have read and accept the TalVault Terms &amp; Conditions</span>
      </label>
      {!terms && (
        <div className="tv-auth-hint" style={{ marginTop: 8 }}>
          Please read the terms above and tick the box to enable activation.
        </div>
      )}
      {error && (
        <div className="tv-auth-alert" style={{ marginTop: 12 }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", gap: 10, marginTop: 20, alignItems: "stretch" }}>
        <button
          type="button"
          className="tv-auth-google"
          onClick={onBack}
          disabled={busy}
          style={{ width: "auto", flex: "0 0 auto", padding: "0 18px", height: 46 }}
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <button
          type="button"
          className="tv-auth-submit"
          onClick={onSubmit}
          disabled={!terms || busy || !legal}
          style={{
            flex: 1,
            marginTop: 0,
            height: 46,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          {busy ? (
            "Setting up your workspace…"
          ) : (
            <>
              <Check className="h-4 w-4" />
              <span>Complete setup</span>
            </>
          )}
        </button>
      </div>
    </>
  );
}

function StepButtons({ onBack, onContinue }: { onBack: () => void; onContinue: () => void }) {
  return (
    <div style={{ display: "flex", gap: 10, marginTop: 20, alignItems: "stretch" }}>
      <button
        type="button"
        className="tv-auth-google"
        onClick={onBack}
        style={{ width: "auto", flex: "0 0 auto", padding: "0 18px", height: 46 }}
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <button
        type="button"
        className="tv-auth-submit"
        onClick={onContinue}
        style={{ flex: 1, marginTop: 0, height: 46 }}
      >
        Continue
      </button>
    </div>
  );
}

/* ----------------------------- Branding panel ----------------------------- */

function BrandingPanel() {
  return (
    <aside className="tv-auth-hero">
      <div className="tv-auth-brand">
        <div className="tv-auth-mark">
          <TalVaultIcon variant="white" style={{ height: 24, width: 24 }} />
        </div>
        <div>
          <TalVaultWordmark variant="white" style={{ height: 20 }} />
          <div className="tv-auth-brand-sub">AGENCY PORTAL</div>
        </div>
      </div>
      <div>
        <h1 className="tv-auth-headline">Set up your Agency workspace</h1>
        <p className="tv-auth-sub">
          Accept your invite, confirm your details, create a password and complete your Agency setup
          before entering the portal.
        </p>
        <ul className="tv-auth-points">
          <li className="tv-auth-point">
            <span className="tv-auth-point-dot">
              <Lock className="h-4 w-4 text-white" />
            </span>
            Secure onboarding
          </li>
          <li className="tv-auth-point">
            <span className="tv-auth-point-dot">
              <FolderLock className="h-4 w-4 text-white" />
            </span>
            Agency Shared Folders
          </li>
          <li className="tv-auth-point">
            <span className="tv-auth-point-dot">
              <FileText className="h-4 w-4 text-white" />
            </span>
            Quotes &amp; Invoices
          </li>
          <li className="tv-auth-point">
            <span className="tv-auth-point-dot">
              <Users className="h-4 w-4 text-white" />
            </span>
            Talent invitations
          </li>
        </ul>
      </div>
      <div className="tv-auth-footnote">TalVault Platform</div>
    </aside>
  );
}
