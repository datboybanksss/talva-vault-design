import { NameFields } from "@/components/shared/name-fields";
import { joinName, nameComplete, splitName } from "@/lib/person-name";
import { useId } from "react";
import { InviteEmailFieldError, useInviteEmailCheck } from "@/components/shared/invite-email-check";
import { useFolderCatalogue, resolveSubfolders, talentTypesFrom } from "@/lib/folder-catalogue";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Send, Check, Settings2, ShieldCheck, Lock } from "lucide-react";
import {
  agencyWhoami,
  listAgencyTalent,
  listAgencyFolderSettings,
  createTalentInvitationMine,
} from "@/lib/agency.functions";
import { friendlyError } from "@/lib/friendly-error";
import { isValidEmail } from "@/lib/email-validation";
import { isUuid } from "@/lib/ids";
import { BulkInvitePanel, InviteModeChoice } from "@/components/shared/bulk-invite-panel";

export const Route = createFileRoute("/agency/talent/invite")({
  validateSearch: (raw: Record<string, unknown>): { mode?: "bulk"; batch?: string } => ({
    ...(raw.mode === "bulk" ? { mode: "bulk" as const } : {}),
    ...(typeof raw.batch === "string" && isUuid(raw.batch) ? { batch: raw.batch } : {}),
  }),
  head: () => ({ meta: [{ title: "Invite talent · TalVault" }] }),
  component: InviteTalent,
});

/**
 * Two panels only. Manager assignment is deliberately NOT part of inviting —
 * it is a post-acceptance action from the talent roster.
 */
const steps = [
  { num: 1, title: "Talent details", sub: "Create basic profile" },
  { num: 2, title: "Shared folder", sub: "Choose professional folders" },
];

function InviteTalent() {
  const a11yId = useId();
  const { mode, batch } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const whoamiFn = useServerFn(agencyWhoami);
  const rosterFn = useServerFn(listAgencyTalent);
  const folderSettingsFn = useServerFn(listAgencyFolderSettings);
  const createFn = useServerFn(createTalentInvitationMine);

  const who = useQuery({ queryKey: ["agency", "whoami"], queryFn: () => whoamiFn() });
  const roster = useQuery({ queryKey: ["agency", "talent"], queryFn: () => rosterFn() });
  const folderSettings = useQuery({
    queryKey: ["agency", "folder-settings"],
    queryFn: () => folderSettingsFn(),
  });
  const isOwner = who.data?.role === "owner";

  // Folder options come from this agency's own configuration (Manage folders);
  // the platform taxonomy is only the baseline before anything is configured.
  const catalogue = useFolderCatalogue();
  const { defaultFolders, allFolders } = useMemo(() => {
    const configured = (folderSettings.data?.settings ?? []) as Array<{
      folder_name: string;
      applied_by_default: boolean;
    }>;
    if (configured.length > 0) {
      const all = configured.map((s) => s.folder_name).sort((a, b) => a.localeCompare(b));
      return {
        defaultFolders: configured.filter((s) => s.applied_by_default).map((s) => s.folder_name),
        allFolders: all,
      };
    }
    return {
      defaultFolders: catalogue.categories.filter((f) => f.recommended).map((f) => f.name),
      allFolders: catalogue.categories.map((f) => f.name),
    };
  }, [folderSettings.data, catalogue.categories]);

  // Talent types the agency already uses, so the list grows with real data.
  const talentTypeOptions = useMemo(() => {
    const live = ((roster.data ?? []) as Array<{ talentType: string | null }>)
      .map((r) => r.talentType)
      .filter((t): t is string => !!t && t.trim().length > 0);
    return Array.from(new Set([...live, ...talentTypesFrom(catalogue)])).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [roster.data, catalogue]);

  const [step, setStep] = useState(1);
  const [folderMode, setFolderMode] = useState<"standard" | "custom">("standard");
  const [selected, setSelected] = useState<string[] | null>(null);

  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  // Stored as one full name, as before.
  const fullName = joinName(firstName, surname);
  const [email, setEmail] = useState("");
  const [talentType, setTalentType] = useState("");
  const [expiryDays, setExpiryDays] = useState(14);

  const customSelection = selected ?? defaultFolders;

  const toggle = (f: string) =>
    setSelected((s) => {
      const base = s ?? defaultFolders;
      return base.includes(f) ? base.filter((x) => x !== f) : [...base, f];
    });

  const activeFolders = folderMode === "standard" ? defaultFolders : customSelection;

  /** Subfolders this category will provision, given the chosen talent type. */
  const subfolderPreview = (categoryName: string) => {
    const cat = catalogue.categories.find((c) => c.name === categoryName);
    if (!cat) return "";
    const subs = resolveSubfolders(catalogue, cat.slug, talentType || null).filter(
      (x) => x.enabled && x.kind === "default",
    );
    if (subs.length === 0) return "";
    return `${subs.length} subfolder${subs.length === 1 ? "" : "s"}: ${subs
      .slice(0, 4)
      .map((x) => x.name)
      .join(", ")}${subs.length > 4 ? "…" : ""}`;
  };

  const detailsValid = nameComplete(firstName, surname) && isValidEmail(email, "agency");

  const emailCheck = useInviteEmailCheck("agency_talent");

  const sendMut = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          talent_name: fullName.trim(),
          email: email.trim(),
          expiry_days: expiryDays,
          folder_mode: folderMode,
          folder_selection: activeFolders.map((name, i) => ({ name, sort_order: i })),
          talent_type: talentType || null,
        },
      }),
    onSuccess: async (res) => {
      qc.invalidateQueries({ queryKey: ["agency", "invitations"] });
      qc.invalidateQueries({ queryKey: ["agency", "talent"] });
      // Deliberately the same reply whether or not this person already has a
      // TalVault account.
      toast.success(
        res?.message ??
          "If this person is on TalVault they'll receive a request to connect; otherwise they'll receive an invitation.",
        { duration: 9000 },
      );
      navigate({ to: "/agency/invitations" });
    },
    onError: (e) => toast.error(friendlyError(e, "The invitation could not be sent.")),
  });

  const canContinue = step !== 1 || detailsValid;

  return (
    <>
      <div className="tvp-topbar">
        <div>
          <Link to="/agency/talent" className="tvp-link inline-flex items-center gap-1">
            <ArrowLeft className="h-4 w-4" />
            Back to talent
          </Link>
          <h1 className="tvp-h1 mt-2">Invite talent</h1>
          <div className="tvp-subtitle">Create a talent profile and send a secure invitation.</div>
        </div>
      </div>

      {isOwner && (
        <div className="tvp-card tvp-panel" style={{ marginBottom: 16 }}>
          <InviteModeChoice
            value={mode === "bulk" ? "bulk" : "one"}
            onChange={(m) =>
              void navigate({
                to: "/agency/talent/invite",
                search: m === "bulk" ? { mode: "bulk" } : {},
                replace: true,
              })
            }
          />
          {mode === "bulk" && (
            <BulkInvitePanel
              portal="agency"
              kind="talent"
              batchId={batch}
              onBatch={(id) =>
                void navigate({
                  to: "/agency/talent/invite",
                  search: id ? { mode: "bulk", batch: id } : { mode: "bulk" },
                  replace: true,
                })
              }
              extra={{
                folder_mode: "standard",
                folder_selection: defaultFolders.map((name, i) => ({ name, sort_order: i })),
              }}
            />
          )}
        </div>
      )}

      <div className="tvp-card tvp-panel" hidden={isOwner && mode === "bulk"}>
        <div className="tvp-stepper">
          {steps.map((s) => (
            <div
              key={s.num}
              className={`tvp-step${step === s.num ? " tvp-active" : step > s.num ? " tvp-done" : ""}`}
            >
              <div className="tvp-step-num">{s.num}</div>
              <div>
                <div className="tvp-step-title">{s.title}</div>
                <div className="tvp-step-sub">{s.sub}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="tvp-form-layout">
          <div>
            {step === 1 && (
              <div className="tvp-sub-card" style={{ marginTop: 0 }}>
                <h3 className="tvp-h3">Talent details</h3>
                <div className="tvp-form-grid">
                  <NameFields
                    first={firstName}
                    surname={surname}
                    onFirst={setFirstName}
                    onSurname={setSurname}
                    required
                  />
                  <div className="tvp-form-group">
                    <label htmlFor={`${a11yId}-field-1`}>Email address *</label>
                    <input
                      id={`${a11yId}-field-1`}
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        emailCheck.clear();
                      }}
                      onBlur={() => void emailCheck.check(email)}
                      aria-invalid={!!emailCheck.conflict}
                      placeholder="name@email.com"
                    />
                    <InviteEmailFieldError conflict={emailCheck.conflict} />
                  </div>
                  <div className="tvp-form-group">
                    <label htmlFor={`${a11yId}-field-2`}>Talent type</label>
                    <select
                      id={`${a11yId}-field-2`}
                      value={talentType}
                      onChange={(e) => setTalentType(e.target.value)}
                    >
                      <option value="">Not specified</option>
                      {talentTypeOptions.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="tvp-form-group">
                    <label htmlFor={`${a11yId}-field-3`}>Invitation expiry (days)</label>
                    <input
                      id={`${a11yId}-field-3`}
                      type="number"
                      min={1}
                      max={60}
                      value={expiryDays}
                      onChange={(e) =>
                        setExpiryDays(Math.max(1, Math.min(60, Number(e.target.value) || 14)))
                      }
                    />
                  </div>
                </div>
                {!detailsValid && (
                  <div className="tvp-small tvp-muted" style={{ marginTop: 8 }}>
                    A first name, a surname and a valid email address are needed before you can
                    continue.
                  </div>
                )}
              </div>
            )}
            {step === 2 && (
              <div className="tvp-sub-card" style={{ marginTop: 0 }}>
                <h3 className="tvp-h3">Roster shared folder setup</h3>
                <div
                  className="tvp-ai-box"
                  style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "flex-start" }}
                >
                  <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="tvp-small">
                    Roster Shared Folder is visible to both you and the talent. It is separate from
                    the talent's Private Vault, which only they can see.
                  </div>
                </div>

                <div
                  className="tvp-onboard-choice"
                  style={{
                    display: "grid",
                    gap: 12,
                    gridTemplateColumns: "1fr 1fr",
                    marginTop: 16,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setFolderMode("standard")}
                    className={`tvp-rule-card ${folderMode === "standard" ? "tvp-active" : ""}`}
                    style={{
                      textAlign: "left",
                      flexDirection: "column",
                      alignItems: "stretch",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <Check className="h-4 w-4" /> Use my standard set
                      </strong>
                      <span className="tvp-small tvp-muted">Recommended</span>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                      {defaultFolders.map((f) => (
                        <span key={f} className="tvp-badge">
                          {f}
                        </span>
                      ))}
                    </div>
                    <div className="tvp-small tvp-muted" style={{ marginTop: 8 }}>
                      One click. The same {defaultFolders.length} folder
                      {defaultFolders.length === 1 ? "" : "s"} you use across the roster.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFolderMode("custom")}
                    className={`tvp-rule-card ${folderMode === "custom" ? "tvp-active" : ""}`}
                    style={{
                      textAlign: "left",
                      flexDirection: "column",
                      alignItems: "stretch",
                      cursor: "pointer",
                    }}
                  >
                    <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Settings2 className="h-4 w-4" /> Customise for this talent
                    </strong>
                    <div className="tvp-small tvp-muted" style={{ marginTop: 8 }}>
                      Pick and choose folders. Useful for atypical engagements.
                    </div>
                  </button>
                </div>

                <div
                  className="tvp-ai-box"
                  style={{ marginTop: 16, display: "flex", gap: 10, alignItems: "flex-start" }}
                >
                  <Lock className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="tvp-small">
                    The talent's Private Vault stays private — nothing you configure here grants
                    access to it. You can assign an agency manager from the roster once they accept.
                  </div>
                </div>

                {folderMode === "custom" && (
                  <div className="tvp-rule-grid" style={{ marginTop: 16 }}>
                    {allFolders.map((f) => {
                      const on = customSelection.includes(f);
                      const rec = defaultFolders.includes(f);
                      return (
                        <label key={f} className="tvp-rule-card" style={{ height: "100%" }}>
                          <span>
                            <input type="checkbox" checked={on} onChange={() => toggle(f)} /> {f}
                            <span
                              className="tvp-small tvp-muted"
                              style={{
                                display: "block",
                                marginTop: 4,
                                minHeight: "2.6em",
                                visibility: on ? "visible" : "hidden",
                              }}
                              aria-hidden={!on}
                            >
                              {on ? subfolderPreview(f) : " "}
                            </span>
                          </span>
                          <span className="tvp-small">{rec ? "Recommended" : "Optional"}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <div className="tvp-footer-actions" style={{ flexWrap: "wrap", alignItems: "center" }}>
              {step > 1 && (
                <button className="tvp-secondary" onClick={() => setStep(step - 1)}>
                  Back
                </button>
              )}
              {step < 2 ? (
                <button
                  className="tvp-primary"
                  disabled={!canContinue}
                  onClick={async () => {
                    if (!canContinue) return;
                    if (step === 1 && (await emailCheck.check(email))) return;
                    setStep(step + 1);
                  }}
                >
                  Continue
                </button>
              ) : (
                <>
                  {!isOwner && (
                    <span className="tvp-small tvp-muted">
                      Only the agency owner can send invitations.
                    </span>
                  )}
                  <button
                    className="tvp-primary"
                    disabled={!detailsValid || !isOwner || sendMut.isPending}
                    onClick={() => sendMut.mutate()}
                  >
                    <Send className="h-4 w-4" />
                    {sendMut.isPending ? "Sending…" : "Send invitation"}
                  </button>
                </>
              )}
            </div>
          </div>

          <div>
            <div className="tvp-help-note">
              The talent must register with the same email used in the invitation.
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
