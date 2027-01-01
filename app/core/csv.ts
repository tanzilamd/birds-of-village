/** RFC 4180 reader that also copes with Excel's byte-order mark and semicolon or tab separators. */
export function parseCsv(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = text.split("\n", 1)[0] ?? "";
  const count = (char: string) => firstLine.split(char).length;
  const delimiter = [",", ";", "\t"].reduce((best, char) => (count(char) > count(best) ? char : best), ",");

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export interface CsvRecord {
  /** Row number as the spreadsheet shows it, counting empty rows too. */
  row: number;
  values: Record<string, string>;
}

const isFilled = (cells: string[]) => cells.some((value) => value.trim() !== "");
/** Removes the protecting quote that `csvCell` adds, so an exported file reads back unchanged. */
const readCell = (value: string) => value.trim().replace(/^'(?=[=+\-@])/, "");

/** The first filled row becomes the keys. Header names are matched without case or surrounding spaces. */
export function csvRecords(source: string): { headers: string[]; records: CsvRecord[] } {
  const rows = parseCsv(source);
  const top = rows.findIndex(isFilled);
  const headers = (rows[top] ?? []).map((value) => value.trim().toLowerCase());
  const records = rows.flatMap((cells, index) =>
    index > top && isFilled(cells) ? [{ row: index + 1, values: Object.fromEntries(headers.map((name, column) => [name, readCell(cells[column] ?? "")])) }] : [],
  );
  return { headers, records };
}

function csvCell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  // Spreadsheets run cells that start with these characters as formulas. A leading quote stops that.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The byte-order mark makes Excel open Bengali text correctly. */
export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
