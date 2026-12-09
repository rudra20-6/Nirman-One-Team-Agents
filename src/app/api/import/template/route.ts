import ExcelJS from "exceljs";
import { apiStaff } from "@/lib/session";

/** The Nirmaan One bulk-upload template: one sheet of columns with a worked example and notes. */
export async function GET() {
  const staff = await apiStaff(["admin", "manager", "steward"]);
  if (staff instanceof Response) return staff;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Applicants");
  const cols: [string, string, number][] = [
    ["Portal ID (old)", "leave empty for new people", 22],
    ["N1 ID (if known)", "N1-XXXX-XXXX from their ID card", 18],
    ["Full Name", "as on the application", 26],
    ["Gender", "F / M / O", 9],
    ["Date of Birth", "dd/mm/yyyy", 14],
    ["Mobile", "10 digits, own number", 14],
    ["Guardian Name", "required under 18", 22],
    ["Guardian Mobile", "required under 18", 16],
    ["Email", "", 26],
    ["District", "", 16],
    ["Education", "Class 10 / Intermediate / Diploma / Graduate", 18],
    ["Degree", "for graduates", 12],
    ["Passout Year", "", 12],
    ["Course", "", 24],
    ["Batch Code", "e.g. NSK-NLG-CRM-27Q1", 22],
    ["Status", "applied / active / completed / dropped", 14],
  ];
  ws.columns = cols.map(([header, , width]) => ({ header, key: header, width }));
  ws.addRow(["", "", "Lakshmi Prasanna", "F", "14/05/2005", "9848012345", "Venkat Reddy", "9440123456", "lakshmi@example.com", "Nalgonda", "Class 12", "", 2023, "Customer Relationship Mgmt", "NSK-NLG-CRM-27Q1", "applied"]);
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFDF8" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF17453A" } };
  cols.forEach(([, note], i) => {
    if (note) ws.getCell(1, i + 1).note = note;
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const help = wb.addWorksheet("Read me");
  help.addRows([
    ["Nirmaan One bulk upload"],
    ["One row per person per program. Old portal IDs keep working; new applicants can leave it empty."],
    ["If a person already exists under any portal, their row is linked to the same N1 ID (matched on name, date of birth, phone, guardian)."],
    ["You see a preview first: who is new, who matched someone, who is not eligible, and which rows have problems. Nothing is saved until you confirm."],
  ]);
  help.getColumn(1).width = 120;
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="nirmaan-one-upload-template.xlsx"',
    },
  });
}
