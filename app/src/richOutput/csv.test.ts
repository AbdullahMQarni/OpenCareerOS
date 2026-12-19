import { describe, expect, test } from "vitest";
import { formatCsvCell, tableToCsv, tableToMarkdown } from "./csv";

describe("csv export", () => {
  test("quotes commas and newlines", () => {
    expect(formatCsvCell("a,b")).toBe('"a,b"');
    expect(formatCsvCell('say "hi"')).toBe('"say ""hi"""');
  });

  test("formula injection prefix", () => {
    expect(formatCsvCell("=1+1")).toBe("'=1+1");
    expect(formatCsvCell("+123")).toBe("'+123");
    expect(formatCsvCell("-99")).toBe("'-99");
    expect(formatCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });

  test("tableToCsv and markdown", () => {
    const csv = tableToCsv(["Name"], [["Alice"]]);
    expect(csv).toBe("Name\nAlice");
    const md = tableToMarkdown(["C"], [[1]]);
    expect(md).toContain("| C |");
    expect(md).toContain("| 1 |");
  });
});
