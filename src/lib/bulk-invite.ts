/**
 * Bulk invite ("Upload a list" under Invite). Pure and client-safe: the screen, the server check
 * and the tests share these columns, limits, row results and download files.
 */
import { AGENCY_INVITE_SLOTS, missingAgencyInviteSlots } from "./agency-invite-slots";
import type { AgencyBusinessType, AgencyInviteSlots } from "./agency-invite-slots";
import { isValidEmail } from "./email-validation";
import { decideInviteEmailConflict, type InviteFlow } from "./invite-email-check";
import { parseCsv } from "./launch-sheet";
import { isValidPhone, normalisePhone } from "./phone";

export type BulkPortal = "admin" | "agency";
export type BulkKind = "talent" | "agency";
export const BULK_ROW_LIMIT: Record<BulkKind, number> = { talent: 500, agency: 100 };

/** Agencies upload talent lists only; agency lists are for administrators. */
export function bulkInviteAllowed(portal: BulkPortal, kind: BulkKind): boolean {
  return portal === "admin" || kind === "talent";
}

type Column = { key: keyof BulkFields; label: string; aliases: string[] };
export type BulkFields = {
  first_name: string;
  surname: string;
  email: string;
  agency_name: string;
  business_type: string;
  phone: string;
};
export type BulkRow = BulkFields & { row_no: number };

const NAME_COLUMNS: Column[] = [
  { key: "first_name", label: "First name", aliases: ["firstname", "name"] },
  { key: "surname", label: "Surname", aliases: ["surname", "lastname"] },
];
/** No date of birth, ID or proof of talent is ever asked for in a list. */
export const BULK_COLUMNS: Record<BulkKind, Column[]> = {
  talent: [...NAME_COLUMNS, { key: "email", label: "Email", aliases: ["email", "emailaddress"] }],
  agency: [
    { key: "agency_name", label: "Agency name", aliases: ["agencyname", "agency"] },
    { key: "business_type", label: "Business type", aliases: ["businesstype", "type"] },
    {
      key: "first_name",
      label: "Main contact first name",
      aliases: ["maincontactfirstname", "contactfirstname", "firstname"],
    },
    {
      key: "surname",
      label: "Main contact surname",
      aliases: ["maincontactsurname", "contactsurname", "surname", "lastname"],
    },
    {
      key: "email",
      label: "Main contact email",
      aliases: ["maincontactemail", "contactemail", "email", "emailaddress"],
    },
    {
      key: "phone",
      label: "Registered contact number",
      aliases: ["registeredcontactnumber", "contactnumber", "registeredmobilenumber", "phone"],
    },
  ],
};
const TEMPLATE_EXAMPLE: Record<BulkKind, string[]> = {
  talent: ["Thandi", "Mokoena", "thandi@example.com"],
  agency: [
    "Example Talent Agency",
    "Formal",
    "Sipho",
    "Dlamini",
    "sipho@example.com",
    "+27 11 555 0100",
  ],
};

const headingKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export const BULK_FILE_TYPE_MESSAGE = "Choose a CSV or Excel (.xlsx) file.";
/** Only CSV and .xlsx are accepted; checked on the screen and again on the server. */
export function bulkFileProblem(fileName: string): string | null {
  return /\.(csv|xlsx)$/i.test(fileName.trim()) ? null : BULK_FILE_TYPE_MESSAGE;
}
export function bulkLimitProblem(kind: BulkKind, count: number): string | null {
  const max = BULK_ROW_LIMIT[kind];
  return count > max
    ? `This list has ${count} rows. The most you can upload at once is ${max}.`
    : null;
}

/** Matches the heading row (case and spaces ignored) and returns one row per line of the file. */
export function mapBulkRows(
  kind: BulkKind,
  cells: string[][],
): { rows: BulkRow[]; error: string | null } {
  const header = (cells[0] ?? []).map(headingKey);
  const at = new Map<keyof BulkFields, number>();
  const missing: string[] = [];
  for (const col of BULK_COLUMNS[kind]) {
    const i = header.findIndex((h) => h === headingKey(col.label) || col.aliases.includes(h));
    if (i < 0) missing.push(col.label);
    else at.set(col.key, i);
  }
  if (missing.length)
    return {
      rows: [],
      error: `The first row needs these headings: ${missing.join(", ")}. Download the template to see the layout.`,
    };
  const body = cells.slice(1).filter((line) => line.some((c) => String(c ?? "").trim() !== ""));
  if (!body.length) return { rows: [], error: "No rows were found under the headings." };
  const tooMany = bulkLimitProblem(kind, body.length);
  if (tooMany) return { rows: [], error: tooMany };
  const cell = (line: string[], key: keyof BulkFields) => {
    const i = at.get(key);
    return i === undefined
      ? ""
      : String(line[i] ?? "")
          .trim()
          .slice(0, 200);
  };
  return {
    rows: body.map((line, i) => ({
      row_no: i + 2,
      first_name: cell(line, "first_name"),
      surname: cell(line, "surname"),
      email: cell(line, "email"),
      agency_name: cell(line, "agency_name"),
      business_type: cell(line, "business_type"),
      phone: cell(line, "phone"),
    })),
    error: null,
  };
}

/** Reads a chosen file in the browser. */
export async function readBulkFile(kind: BulkKind, file: File) {
  const problem = bulkFileProblem(file.name);
  if (problem) return { rows: [] as BulkRow[], error: problem };
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    const cells = await readSheet(file);
    return mapBulkRows(
      kind,
      cells.map((r) => r.map((c) => (c === null ? "" : String(c)))),
    );
  }
  return mapBulkRows(kind, parseCsv(await file.text()));
}

/** Same person in the file twice: case, spaces and plus-addressing are ignored. */
export function bulkEmailKey(email: string): string {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  return `${e.slice(0, at).split("+")[0]}${e.slice(at)}`;
}
export const bulkLookupEmail = (email: string) => email.trim().toLowerCase();

export const BULK_RESULTS = [
  "ready",
  "test",
  "missing",
  "invalid",
  "duplicate",
  "invited",
  "account",
  "linked",
] as const;
export type BulkResult = (typeof BULK_RESULTS)[number];
/** What the database knows about an address; agencies never receive `account`. */
export type BulkFacts = { account: boolean; invited: boolean; linked: boolean; test: boolean };
export type CheckedRow = BulkRow & { result: BulkResult; reason: string };

export function bulkResultLabel(kind: BulkKind, result: BulkResult): string {
  switch (result) {
    case "ready":
      return "Ready";
    case "test":
      return "Test account";
    case "missing":
      return "Missing details";
    case "invalid":
      return kind === "agency" ? "Invalid business type or email" : "Invalid email";
    case "duplicate":
      return "Duplicate in this file";
    case "invited":
      return "Already invited";
    case "account":
      return "Already on TalVault";
    case "linked":
      return "Already linked to your agency";
  }
}
/** Ready rows and Test accounts are created; every other result is skipped. */
export const bulkCreates = (result: BulkResult) => result === "ready" || result === "test";

export function bulkFlow(portal: BulkPortal, kind: BulkKind): InviteFlow {
  if (portal === "agency") return "agency_talent";
  return kind === "agency" ? "admin_agency" : "admin_talent";
}
export function bulkBusinessType(value: string): AgencyBusinessType | null {
  const v = value.trim().toLowerCase();
  return v === "formal" || v === "informal" ? v : null;
}
/** A spreadsheet often drops the leading + (or adds an apostrophe); both are put right before the usual phone check. */
export function bulkPhone(raw: string): string {
  const v = normalisePhone(raw.replace(/^'/, ""));
  const full = /^[1-9]\d{7,14}$/.test(v) ? `+${v}` : v;
  return isValidPhone(full) ? full : "";
}
/** The documents a draft of this business type still needs before it can be sent. */
export function bulkNeedsDocuments(
  type: AgencyBusinessType,
  slots: AgencyInviteSlots = AGENCY_INVITE_SLOTS,
): boolean {
  return slots[type].length > 0;
}

/** One result per row. The same function runs for the preview and again before anything is created. */
export function classifyBulkRows(
  portal: BulkPortal,
  kind: BulkKind,
  rows: BulkRow[],
  facts: (email: string) => BulkFacts | undefined,
): CheckedRow[] {
  const seen = new Set<string>();
  const flow = bulkFlow(portal, kind);
  return rows.map((row) => {
    const done = (result: BulkResult, reason = "") => ({ ...row, result, reason });
    const needed: Array<keyof BulkFields> =
      kind === "agency"
        ? ["agency_name", "business_type", "first_name", "surname", "email", "phone"]
        : ["first_name", "surname", "email"];
    const blank = BULK_COLUMNS[kind].filter((c) => needed.includes(c.key) && !row[c.key].trim());
    if (blank.length) return done("missing", `Missing: ${blank.map((c) => c.label).join(", ")}.`);
    if (!isValidEmail(row.email)) return done("invalid", "The email address is not valid.");
    if (kind === "agency") {
      if (!bulkBusinessType(row.business_type))
        return done("invalid", "Business type must be Formal or Informal.");
      if (!bulkPhone(row.phone))
        return done(
          "missing",
          "The registered contact number needs its country code, for example +27 82 123 4567.",
        );
    }
    const key = bulkEmailKey(row.email);
    if (seen.has(key)) return done("duplicate", "This email address appears earlier in the file.");
    seen.add(key);
    const f = facts(bulkLookupEmail(row.email));
    if (f?.linked) return done("linked", "This person is already linked to your agency.");
    const conflict = decideInviteEmailConflict(flow, {
      hasAccount: !!f?.account,
      pendingLink: f?.invited ? null : false,
    });
    if (conflict?.code === "account")
      return done("account", "This email address already has a TalVault account.");
    if (conflict?.code === "pending")
      return done("invited", "An open invitation already exists for this email address.");
    if (f?.test) return done("test", "Created and flagged as a Test account.");
    return done("ready");
  });
}

export function bulkCounts(rows: Array<{ result: BulkResult }>) {
  const counts = Object.fromEntries(BULK_RESULTS.map((r) => [r, 0])) as Record<BulkResult, number>;
  for (const r of rows) counts[r.result] += 1;
  return counts;
}
export const bulkCreateCount = (rows: Array<{ result: BulkResult }>) =>
  rows.filter((r) => bulkCreates(r.result)).length;

export const BULK_OUTCOMES = ["sent", "documents_needed", "pending", "skipped", "failed"] as const;
export type BulkOutcome = (typeof BULK_OUTCOMES)[number];
export const BULK_OUTCOME_LABEL: Record<BulkOutcome, string> = {
  sent: "Sent",
  documents_needed: "Documents needed",
  pending: "Waiting to send",
  skipped: "Skipped",
  failed: "Failed",
};
export function bulkOutcomeCounts(items: Array<{ outcome: string }>) {
  const counts = Object.fromEntries(BULK_OUTCOMES.map((o) => [o, 0])) as Record<
    BulkOutcome,
    number
  >;
  for (const i of items) if (i.outcome in counts) counts[i.outcome as BulkOutcome] += 1;
  return counts;
}

/** "Send all ready": only drafts whose documents are complete are sent; the rest are listed with what is missing. */
export function splitReadyDrafts<T extends { business_type: string | null; slots: string[] }>(
  drafts: T[],
  slots: AgencyInviteSlots = AGENCY_INVITE_SLOTS,
): { ready: T[]; waiting: Array<T & { missing: string[] }> } {
  const ready: T[] = [];
  const waiting: Array<T & { missing: string[] }> = [];
  for (const d of drafts) {
    const type = bulkBusinessType(d.business_type ?? "");
    const missing = type ? missingAgencyInviteSlots(type, d.slots, slots) : ["Business type"];
    if (missing.length) waiting.push({ ...d, missing });
    else ready.push(d);
  }
  return { ready, waiting };
}

// Download files ---------------------------------------------------------------------------------
function cell(value: unknown): string {
  const text = String(value ?? "");
  // A leading =, +, - or @ would run as a formula when the file is opened in a spreadsheet.
  const safe = /^\s*[=+\-@]/.test(text) && !/^\+[\d ]+$/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
const csv = (lines: unknown[][]) => lines.map((l) => l.map(cell).join(",")).join("\n");
const fieldsOf = (kind: BulkKind, row: Partial<BulkFields>) =>
  BULK_COLUMNS[kind].map((c) => row[c.key] ?? "");

export const bulkTemplateName = (kind: BulkKind) => `talvault-${kind}-invite-template.csv`;
export function bulkTemplateCsv(kind: BulkKind): string {
  return csv([BULK_COLUMNS[kind].map((c) => c.label), TEMPLATE_EXAMPLE[kind]]);
}
export function bulkPreviewCsv(kind: BulkKind, rows: CheckedRow[]): string {
  return csv([
    ["Row", ...BULK_COLUMNS[kind].map((c) => c.label), "Result", "Note"],
    ...rows.map((r) => [r.row_no, ...fieldsOf(kind, r), bulkResultLabel(kind, r.result), r.reason]),
  ]);
}
export type BulkItem = {
  row_no: number;
  name: string;
  email: string;
  result: string;
  outcome: string;
  reason: string | null;
  invitation_id: string | null;
};
export function bulkResultsCsv(items: BulkItem[]): string {
  return csv([
    ["Row", "Name", "Email", "Outcome", "Reason"],
    ...items.map((i) => [
      i.row_no,
      i.name,
      i.email,
      BULK_OUTCOME_LABEL[i.outcome as BulkOutcome] ?? i.outcome,
      i.reason ?? "",
    ]),
  ]);
}
/** The name saved on a talent invitation, exactly as the single form would hold it. */
export const bulkFullName = (row: Pick<BulkFields, "first_name" | "surname">) =>
  `${row.first_name.trim()} ${row.surname.trim()}`.trim();
