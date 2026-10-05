import * as ExcelJS from 'exceljs';
import prisma from '../../config/database';
import { decrypt, decryptJson } from '../../utils/encryption';
import { Response } from 'express';

export async function exportSalarySheet(tenantId: string, runId: string, res: Response) {
  const run = await prisma.payrollRun.findUnique({
    where: { id: runId, tenantId },
    include: {
      salarySlips: {
        include: {
          employee: {
            include: {
              office: true,
              designation: true,
            }
          }
        }
      }
    }
  });

  if (!run) {
    throw new Error('Payroll run not found.');
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Cityscene HRMS';
  const sheet = workbook.addWorksheet('Salary Sheet');

  // Parse Month
  // run.month is "YYYY-MM"
  const [year, m] = run.month.split('-');
  const date = new Date(parseInt(year), parseInt(m) - 1);
  const monthName = date.toLocaleString('default', { month: 'long' }).toUpperCase();
  const yearName = date.getFullYear();

  // Top Headers
  sheet.addRow(['S.K. Solar Energy Pvt. Ltd.']);
  sheet.addRow([`FOR THE MONTH OF - ${monthName} - ${yearName}`]);
  
  // Merge top headers
  sheet.mergeCells('A1:AL1');
  sheet.mergeCells('A2:AL2');

  const titleRow1 = sheet.getRow(1);
  titleRow1.font = { bold: true, size: 16 };
  titleRow1.alignment = { horizontal: 'center' };

  const titleRow2 = sheet.getRow(2);
  titleRow2.font = { bold: true, size: 14 };
  titleRow2.alignment = { horizontal: 'center' };

  // Define Columns and Sub-headers
  const headersRow3 = [
    "Sr.No.",
    "Emp. ID.",
    "NAME",
    "Designation",
    "Account No",
    "IFSC Code",
    "Working Office",
    "DOB",
    "DOJ",
    "PF Number",
    "ESI Number",
    "Address",
    "Expenses Head",
    "Month Days",
    "Salary FY 2026-27",
    "Working Days",
    "Basic Salary", // Usually 50% but we will just write the label
    "HRA", // Usually 35%
    "Conveyance", // Usually 15%
    "BASIC / GROSS SALARY Amount",
    "Overtime",
    "Total Salary",
    "PF Eligible",
    "ESIC Eligible",
    "EMPLOYEE / EMPLOYER SHARE", // Will span P.F and ESI
    "", // Placeholder for ESI under share
    "TOTAL DEDUCTION (CONTRIBUTION)",
    "Gross Total For Payment",
    "OT AMOUNT Staff Walefare",
    "Leaves By Company",
    "OT ( Leave )",
    "Advance Payment This Month",
    "Total Advance",
    "Monthly Km",
    "Monthly Exp.",
    "Total Deduction This Month",
    "Final Transfer",
    "Balance Advance Next Month"
  ];
  sheet.addRow(headersRow3);

  const subHeadersRow4 = [
    "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "",
    "P.F", "ESI", "", "", "", "", "", "", "", "", "", "", "", ""
  ];
  sheet.addRow(subHeadersRow4);

  // Merge headers for "EMPLOYEE / EMPLOYER SHARE"
  sheet.mergeCells('Y3:Z3'); // Columns Y to Z (25 to 26)

  // Merge other cells in rows 3 and 4 vertically
  const columnsToMergeVertically = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 
    27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38
  ];
  columnsToMergeVertically.forEach(col => {
    const colLetter = sheet.getColumn(col).letter;
    sheet.mergeCells(`${colLetter}3:${colLetter}4`);
  });

  // Apply styling to headers
  ['A3:AL3', 'A4:AL4'].forEach(range => {
    const r = sheet.getRow(range.includes('3') ? 3 : 4);
    r.font = { bold: true };
    r.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  
  sheet.getRow(3).height = 30;

  // Add Data
  let srNo = 1;
  for (const slip of run.salarySlips) {
    const emp = slip.employee;
    let dob = '';
    let doj = '';
    if (emp.dateOfBirth) dob = new Date(emp.dateOfBirth).toLocaleDateString();
    if (emp.joiningDate) doj = new Date(emp.joiningDate).toLocaleDateString();

    let accountNo = '';
    let ifscCode = '';
    try { accountNo = decrypt(emp.bankAccountNumber || ''); } catch (e) {}
    try { ifscCode = decrypt(emp.bankIfsc || ''); } catch (e) {}

    // Decrypt Salary Slip info
    let earnings: Record<string, number> = {};
    let deductions: Record<string, number> = {};
    let metadata: any = {};
    try { earnings = typeof slip.earnings === 'object' ? slip.earnings : (decryptJson(slip.earnings || '') || {}); } catch(e) {}
    try { deductions = typeof slip.deductions === 'object' ? slip.deductions : (decryptJson(slip.deductions || '') || {}); } catch(e) {}
    try { metadata = slip.metadata ? (typeof slip.metadata === 'object' ? slip.metadata : decryptJson(slip.metadata)) : {}; } catch(e) {}
    if (!metadata || typeof metadata !== 'object') metadata = {};
    if (!earnings || typeof earnings !== 'object') earnings = {};
    if (!deductions || typeof deductions !== 'object') deductions = {};

    let grossSalary = 0;
    try { grossSalary = parseFloat(decrypt(slip.grossSalary || '0')) || 0; } catch (e) {}
    let netSalary = 0;
    try { netSalary = parseFloat(decrypt(slip.netSalary || '0')) || 0; } catch (e) {}
    let totalDeductions = 0;
    try { totalDeductions = parseFloat(decrypt(slip.totalDeductions || '0')) || 0; } catch (e) {}

    const totalDays = metadata.totalDays || 0;
    const workingDays = slip.workingDays || slip.paidDays || 0;
    const pfDeduction = deductions['PF'] || 0;
    const esiDeduction = deductions['ESI'] || 0;
    const advanceDeduction = deductions['Advance Deduction'] || 0;

    // Determine Base Salary (usually gross without allowances)
    // We can try to sum Basic, HRA, Conveyance from earnings
    const basicEarned = earnings['Basic'] || 0;
    const hraEarned = earnings['HRA'] || 0;
    const convEarned = earnings['Conveyance'] || 0;

    const pfEligible = pfDeduction > 0 || (emp as any).pfEligible === true ? "YES" : "NO";
    const esiEligible = esiDeduction > 0 || (emp as any).esiEligible === true ? "YES" : "NO";

    // Build Row
    const row = [
      srNo++, // Sr.No.
      emp.employeeCode || '', // Emp. ID.
      `${emp.firstName} ${emp.lastName}`, // NAME
      emp.designation?.name || '', // Designation
      accountNo, // Account No
      ifscCode, // IFSC Code
      emp.office?.name || '', // Working Office
      dob, // DOB
      doj, // DOJ
      '', // PF Number (Schema might not have it yet, leave blank)
      '', // ESI Number (Leave blank)
      emp.currentAddress || '', // Address
      '', // Expenses Head
      totalDays, // Month Days
      grossSalary, // Salary FY (Using gross as base)
      workingDays, // Working Days
      basicEarned, // Basic Salary
      hraEarned, // HRA
      convEarned, // Conveyance
      grossSalary, // BASIC / GROSS SALARY Amount
      0, // Overtime
      grossSalary, // Total Salary
      pfEligible, // PF Eligible
      esiEligible, // ESIC Eligible
      pfDeduction, // P.F
      esiDeduction, // ESI
      pfDeduction + esiDeduction, // TOTAL DEDUCTION (CONTRIBUTION)
      grossSalary, // Gross Total For Payment
      0, // OT AMOUNT
      metadata.lopDays || 0, // Leaves By Company (Could be unpaid leaves)
      0, // OT ( Leave )
      advanceDeduction, // Advance Payment This Month
      0, // Total Advance (Need to compute from advances table if needed)
      metadata.travelKm || 0, // Monthly Km
      metadata.travelCost || 0, // Monthly Exp.
      totalDeductions, // Total Deduction This Month
      netSalary, // Final Transfer
      0 // Balance Advance Next Month
    ];

    sheet.addRow(row);
  }

  // Adjust Column Widths
  sheet.columns.forEach((column) => {
    if (column.number) {
        let maxColumnLength = 0;
      if (column && column.eachCell) {
        column.eachCell({ includeEmpty: true }, (cell, rowNumber) => {
            if (rowNumber > 4) { // Don't check headers for width
              const columnLength = cell.value ? cell.value.toString().length : 10;
              if (columnLength > maxColumnLength) {
                  maxColumnLength = columnLength;
              }
            }
        });
      }
        column.width = maxColumnLength < 10 ? 10 : Math.min(maxColumnLength + 2, 40);
    }
  });

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename=Salary_Sheet_${monthName}_${yearName}.xlsx`
  );

  await workbook.xlsx.write(res);
  res.end();
}
