/** Escape a cell for CSV (RFC-style) and mitigate spreadsheet formula injection. */
export function formatCsvCell(raw: string): string {
  let value = raw;
  if (/^[=+\-@]/.test(value)) {
    value = `'${value}`;
  }
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function cellToDisplayString(
  cell: string | number | boolean | null,
): string {
  if (cell === null) return "";
  if (typeof cell === "boolean") return cell ? "true" : "false";
  return String(cell);
}

export function tableToCsv(
  columns: string[],
  rows: (string | number | boolean | null)[][],
): string {
  const header = columns.map((c) => formatCsvCell(c)).join(",");
  const body = rows
    .map((row) =>
      row.map((cell) => formatCsvCell(cellToDisplayString(cell))).join(","),
    )
    .join("\n");
  return `${header}\n${body}`;
}

export function tableToMarkdown(
  columns: string[],
  rows: (string | number | boolean | null)[][],
): string {
  const header = `| ${columns.join(" | ")} |`;
  const sep = `| ${columns.map(() => "---").join(" | ")} |`;
  const body = rows
    .map(
      (row) =>
        `| ${row.map((c) => cellToDisplayString(c).replace(/\|/g, "\\|")).join(" | ")} |`,
    )
    .join("\n");
  return `${header}\n${sep}\n${body}`;
}
