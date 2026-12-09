/** Reads uploaded files (Excel, CSV, JSON, JSON Lines) into header + rows. */
import ExcelJS from "exceljs";
import Papa from "papaparse";
import type { RawRow } from "./types";

export interface ParsedFile {
  headers: string[];
  rows: RawRow[];
  kind: "xlsx" | "csv" | "json" | "jsonl";
  sheet?: string;
}

function cellValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return (v as { result: unknown }).result ?? "";
    if ("text" in v) return (v as { text: string }).text;
    if ("hyperlink" in v) return (v as { text?: string }).text ?? "";
  }
  return v;
}

export async function parseFile(name: string, buf: Buffer | ArrayBuffer): Promise<ParsedFile> {
  const lower = name.toLowerCase();
  const data = Buffer.isBuffer(buf) ? buf : Buffer.from(buf as ArrayBuffer);
  if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(data as unknown as ArrayBuffer);
    const ws = wb.worksheets.find((w) => w.rowCount > 1) ?? wb.worksheets[0];
    const headers: string[] = [];
    ws.getRow(1).eachCell({ includeEmpty: false }, (cell, col) => {
      headers[col - 1] = String(cellValue(cell.value)).trim();
    });
    const rows: RawRow[] = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n === 1) return;
      const obj: RawRow = {};
      let any = false;
      headers.forEach((h, i) => {
        if (!h) return;
        const v = cellValue(row.getCell(i + 1).value);
        obj[h] = v;
        if (v !== "" && v !== null) any = true;
      });
      if (any) rows.push(obj);
    });
    return { headers: headers.filter(Boolean), rows, kind: "xlsx", sheet: ws.name };
  }
  const text = data.toString("utf8").replace(/^﻿/, "");
  if (lower.endsWith(".json")) {
    const j = JSON.parse(text);
    const arr: RawRow[] = Array.isArray(j) ? j : (Object.values(j).find((v) => Array.isArray(v)) as RawRow[]) ?? [];
    const headers = [...new Set(arr.slice(0, 200).flatMap((r) => Object.keys(r)))];
    return { headers, rows: arr, kind: "json" };
  }
  if (lower.endsWith(".jsonl") || lower.endsWith(".ndjson")) {
    const arr = text.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l) as RawRow);
    const headers = [...new Set(arr.slice(0, 200).flatMap((r) => Object.keys(r)))];
    return { headers, rows: arr, kind: "jsonl" };
  }
  const res = Papa.parse<RawRow>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
  return { headers: res.meta.fields ?? [], rows: res.data, kind: "csv" };
}
