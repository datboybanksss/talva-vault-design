import { describe, expect, it } from "vitest";
import {
  BULK_FILE_TYPE_MESSAGE,
  bulkCounts,
  bulkCreates,
  bulkEmailKey,
  bulkFileProblem,
  bulkInviteAllowed,
  bulkLimitProblem,
  bulkNeedsDocuments,
  bulkPreviewCsv,
  bulkResultLabel,
  bulkTemplateCsv,
  classifyBulkRows,
  mapBulkRows,
  splitReadyDrafts,
  type BulkFacts,
  type BulkRow,
} from "./bulk-invite";
import type { AgencyInviteSlots } from "./agency-invite-slots";

const row = (n: number, extra: Partial<BulkRow> = {}): BulkRow => ({
  row_no: n,
  first_name: "Thandi",
  surname: "Mokoena",
  email: `person${n}@example.com`,
  agency_name: "",
  business_type: "",
  phone: "",
  ...extra,
});
const none: BulkFacts = { account: false, invited: false, linked: false, test: false };
const facts = (map: Record<string, Partial<BulkFacts>>) => (email: string) => ({
  ...none,
  ...map[email],
});
const results = (rows: ReturnType<typeof classifyBulkRows>) => rows.map((r) => r.result);

describe("bulk invite: reading the file", () => {
  it("matches headings ignoring case and spaces, and ignores extra columns", () => {
    const { rows, error } = mapBulkRows("talent", [
      [" EMAIL ", "first  name", "Date of birth", "SURNAME"],
      ["a@example.com", "Ann", "1990-01-01", "Abel"],
      ["", "", "", ""],
    ]);
    expect(error).toBeNull();
    expect(rows).toEqual([row(2, { first_name: "Ann", surname: "Abel", email: "a@example.com" })]);
  });
  it("names the headings that are missing", () => {
    expect(
      mapBulkRows("talent", [
        ["First name", "Email"],
        ["A", "a@example.com"],
      ]).error,
    ).toContain("Surname");
  });
  it("refuses 501 talent rows and 101 agency rows, and accepts the limit", () => {
    const head = ["First name", "Surname", "Email"];
    const lines = (n: number) => [
      head,
      ...Array.from({ length: n }, (_, i) => ["A", "B", `p${i}@example.com`]),
    ];
    expect(mapBulkRows("talent", lines(501)).error).toBe(
      "This list has 501 rows. The most you can upload at once is 500.",
    );
    expect(mapBulkRows("talent", lines(500)).rows).toHaveLength(500);
    expect(bulkLimitProblem("agency", 101)).toContain("100");
    expect(bulkLimitProblem("agency", 100)).toBeNull();
  });
  it("refuses any file that is not CSV or .xlsx", () => {
    for (const name of ["list.pdf", "list.xls", "list.txt", "list"])
      expect(bulkFileProblem(name)).toBe(BULK_FILE_TYPE_MESSAGE);
    expect(bulkFileProblem("List.CSV")).toBeNull();
    expect(bulkFileProblem("list.xlsx")).toBeNull();
  });
  it("the template asks for no date of birth, ID or proof of talent", () => {
    for (const kind of ["talent", "agency"] as const)
      expect(bulkTemplateCsv(kind)).not.toMatch(/birth|\bid\b|identity|proof/i);
    expect(bulkTemplateCsv("talent").split("\n")[0]).toBe("First name,Surname,Email");
  });
});

describe("bulk invite: row results", () => {
  it("treats case, spaces and plus-addressing as the same person in a file", () => {
    expect(bulkEmailKey(" Ann+agency@Example.com ")).toBe("ann@example.com");
    const out = classifyBulkRows(
      "admin",
      "talent",
      [row(2, { email: "ann@example.com" }), row(3, { email: "ANN+work@example.com " }), row(4)],
      facts({}),
    );
    expect(results(out)).toEqual(["ready", "duplicate", "ready"]);
  });
  it("admin talent list: every result", () => {
    const out = classifyBulkRows(
      "admin",
      "talent",
      [
        row(2),
        row(3, { surname: "" }),
        row(4, { email: "not-an-email" }),
        row(5, { email: "open@example.com" }),
        row(6, { email: "member@example.com" }),
        row(7, { email: "qa@example.com" }),
      ],
      facts({
        "open@example.com": { invited: true },
        "member@example.com": { account: true },
        "qa@example.com": { test: true },
      }),
    );
    expect(results(out)).toEqual(["ready", "missing", "invalid", "invited", "account", "test"]);
    expect(out[4].reason).toContain("already has a TalVault account");
    expect(bulkCounts(out)).toMatchObject({
      ready: 1,
      missing: 1,
      invalid: 1,
      invited: 1,
      account: 1,
      test: 1,
    });
    expect(out.filter((r) => bulkCreates(r.result)).map((r) => r.row_no)).toEqual([2, 7]);
  });
  it("agency talent list: never reports an account, and skips people already linked", () => {
    const out = classifyBulkRows(
      "agency",
      "talent",
      [
        row(2, { email: "member@example.com" }),
        row(3, { email: "roster@example.com" }),
        row(4, { email: "open@example.com" }),
      ],
      // Even if an account fact were passed in, an agency row never turns into "Already on TalVault".
      facts({
        "member@example.com": { account: true },
        "roster@example.com": { linked: true },
        "open@example.com": { invited: true },
      }),
    );
    expect(results(out)).toEqual(["ready", "linked", "invited"]);
    expect(bulkResultLabel("talent", "linked")).toBe("Already linked to your agency");
  });
  it("agency list: business type, contact number and email are checked like the single form", () => {
    const agency = (n: number, extra: Partial<BulkRow> = {}) =>
      row(n, {
        agency_name: `Agency ${n}`,
        business_type: "Formal",
        phone: "+27 11 555 0100",
        ...extra,
      });
    const out = classifyBulkRows(
      "admin",
      "agency",
      [
        agency(2),
        // A spreadsheet that dropped the leading + is still accepted.
        agency(3, { business_type: "informal", phone: "27821234567" }),
        agency(4, { business_type: "Company" }),
        agency(5, { agency_name: "" }),
        agency(6, { phone: "011 555 0100" }),
        agency(7, { email: "taken@example.com" }),
      ],
      facts({ "taken@example.com": { account: true } }),
    );
    expect(results(out)).toEqual(["ready", "ready", "invalid", "missing", "missing", "account"]);
    expect(bulkResultLabel("agency", "invalid")).toBe("Invalid business type or email");
  });
  it("the preview file lists every row with its result", () => {
    const out = classifyBulkRows("admin", "talent", [row(2), row(3, { email: "x" })], facts({}));
    const lines = bulkPreviewCsv("talent", out).split("\n");
    expect(lines[0]).toBe("Row,First name,Surname,Email,Result,Note");
    expect(lines[2]).toContain("Invalid email");
  });
});

describe("bulk invite: who may upload what", () => {
  it("agency staff cannot upload a list of agencies", () => {
    expect(bulkInviteAllowed("agency", "agency")).toBe(false);
    expect(bulkInviteAllowed("agency", "talent")).toBe(true);
    expect(bulkInviteAllowed("admin", "agency")).toBe(true);
  });
});

describe("bulk invite: agency documents", () => {
  const drafts = [
    { id: "a", business_type: "formal", slots: ["cipc", "proof_of_address"] },
    { id: "b", business_type: "formal", slots: ["cipc"] },
    { id: "c", business_type: "informal", slots: ["proof_of_address"] },
    { id: "d", business_type: "informal", slots: [] },
    // An identity document uploaded earlier never makes a draft complete.
    { id: "e", business_type: "formal", slots: ["director_id", "sa_id"] },
  ];
  it("no documents are needed, so every Ready agency row is invited on confirm", () => {
    expect(bulkNeedsDocuments("formal")).toBe(false);
    expect(bulkNeedsDocuments("informal")).toBe(false);
    const { ready, waiting } = splitReadyDrafts(drafts);
    expect(ready.map((d) => d.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(waiting).toEqual([]);
  });
  it("if documents are switched back on, Send all ready sends only complete drafts and lists what the others need", () => {
    const again: AgencyInviteSlots = {
      formal: [
        { key: "cipc", label: "CIPC registration document" },
        { key: "proof_of_address", label: "Proof of business address" },
      ],
      informal: [{ key: "proof_of_address", label: "Proof of residential address" }],
    };
    expect(bulkNeedsDocuments("formal", again)).toBe(true);
    const { ready, waiting } = splitReadyDrafts(drafts, again);
    expect(ready.map((d) => d.id)).toEqual(["a", "c"]);
    expect(waiting.map((d) => [d.id, d.missing])).toEqual([
      ["b", ["Proof of business address"]],
      ["d", ["Proof of residential address"]],
      ["e", ["CIPC registration document", "Proof of business address"]],
    ]);
  });
});
