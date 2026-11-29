/** Reads the launch sign-up sheet in the browser: a name and an email address per row. */
export type SheetRow = { name: string; email: string };

/** Splits CSV text into cells, honouring quoted values and either comma or semicolon. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, ""),
    first = clean.split(/\r?\n/, 1)[0] ?? "",
    separator = first.split(";").length > first.split(",").length ? ";" : ",",
    rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === separator) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}
/**
 * Finds the name and email columns from the heading row (phone, type and other columns are
 * ignored) and returns one row per email address. Rows without an email are left out.
 */
export function sheetRows(cells: string[][]): { rows: SheetRow[]; error: string | null } {
  const header = (cells[0] ?? []).map((c) => c.trim().toLowerCase()),
    emailAt = header.findIndex((c) => c.includes("email") || c.includes("e-mail")),
    nameAt = header.findIndex((c) => c.includes("name"));
  if (emailAt < 0)
    return { rows: [], error: "The sheet needs a heading row with an “Email” column." };
  const seen = new Set<string>(),
    rows: SheetRow[] = [];
  for (const line of cells.slice(1)) {
    const email = (line[emailAt] ?? "").trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    rows.push({ name: nameAt < 0 ? "" : (line[nameAt] ?? "").trim().slice(0, 200), email });
  }
  if (!rows.length) return { rows, error: "No rows with an email address were found." };
  if (rows.length > 2000) return { rows: [], error: "The sheet has more than 2,000 rows." };
  return { rows, error: null };
}
/** Reads a CSV or Excel file chosen by the Owner. */
export async function readSheetFile(file: File) {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    const cells = await readSheet(file);
    return sheetRows(cells.map((r) => r.map((c) => (c === null ? "" : String(c)))));
  }
  if (!/\.(csv|txt)$/i.test(file.name))
    return { rows: [], error: "Choose a CSV or Excel (.xlsx) file." };
  return sheetRows(parseCsv(await file.text()));
}
