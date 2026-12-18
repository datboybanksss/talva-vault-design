import { describe, expect, it } from "vitest";
import { quotedCsvCell, safeCsvCell, spreadsheetSafe } from "./csv-safe";

describe("CSV downloads never carry a live formula", () => {
  it.each(["=1+1", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1)", '  =HYPERLINK("x")', "\t=1", "\r=1"])(
    "turns %j into text",
    (value) => {
      expect(spreadsheetSafe(value).startsWith("'")).toBe(true);
    },
  );
  it.each(["-12.50", "+27 82 000 0000", "1,200.00", "-5%", "Thandi Mokoena", "", "a=b"])(
    "leaves %j alone",
    (value) => {
      expect(spreadsheetSafe(value)).toBe(value);
    },
  );
  it("quotes and escapes after neutralising", () => {
    expect(safeCsvCell('=A1,"x"')).toBe(`"'=A1,""x"""`);
    expect(quotedCsvCell("@name")).toBe(`"'@name"`);
    expect(safeCsvCell(null)).toBe("");
  });
});
