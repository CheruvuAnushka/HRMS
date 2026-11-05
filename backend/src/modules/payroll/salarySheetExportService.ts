import * as ExcelJS from 'exceljs';
import prisma from '../../config/database';
import { decrypt, decryptJson } from '../../utils/encryption';
import { resolveEmployeePerKmRate } from '../../utils/india-geo';
import { Response } from 'express';

export interface SalarySheetExportOptions {
  tenantId?: string;
  runId?: string;
  month?: string; // "YYYY-MM"
  companyId?: string;
  officeId?: string;
  res: Response;
}

const formatExcelDate = (date: Date | string | null | undefined): string => {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getUTCFullYear()}`;
};

const formatDisplayTime = (date: Date | string | null | undefined): string => {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

/**
 * Calculates calendar days, week-offs, and holidays for a given month.
 * Overlap rule: If a week-off falls on a holiday date, it is counted once as a week-off.
 */
export function computeMonthCalendar(
  year: number,
  monthNum: number,
  holidays: { date: Date; officeId?: string | null; companyId?: string | null }[],
  empOfficeId?: string | null,
  empCompanyId?: string | null,
  shiftWorkingDays?: number[] | null
) {
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const empHolidays = holidays.filter(h =>
    (!h.officeId && !h.companyId) ||
    (h.officeId && h.officeId === empOfficeId) ||
    (h.companyId && h.companyId === empCompanyId)
  );

  const holidayDateSet = new Set(
    empHolidays.map(h => {
      const d = new Date(h.date);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    })
  );

  let weekOffDays = 0;
  let nonOverlappingHolidayDays = 0;
  const offDayDateSet = new Set<string>();

  for (let d = 1; d <= daysInMonth; d++) {
    const dObj = new Date(Date.UTC(year, monthNum - 1, d));
    const dStr = `${year}-${String(monthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayOfWeek = dObj.getUTCDay(); // 0 = Sunday

    const isWeekOff = shiftWorkingDays && shiftWorkingDays.length > 0
      ? !shiftWorkingDays.includes(dayOfWeek)
      : dayOfWeek === 0; // Default: Sunday is week off

    const isHoliday = holidayDateSet.has(dStr);

    if (isWeekOff) {
      weekOffDays++;
      offDayDateSet.add(dStr);
    } else if (isHoliday) {
      // Overlap rule: if it falls on week-off, it is already counted as week-off.
      // If it is on a working day, count as holiday.
      nonOverlappingHolidayDays++;
      offDayDateSet.add(dStr);
    }
  }

  const sundayAndHolidays = weekOffDays + nonOverlappingHolidayDays;
  const workingDaysInMonth = Math.max(0, daysInMonth - sundayAndHolidays);

  return {
    daysInMonth,
    weekOffDays,
    nonOverlappingHolidayDays,
    sundayAndHolidays,
    workingDaysInMonth,
    offDayDateSet,
    holidayDateSet
  };
}

export async function exportSalarySheet(
  optionsOrTenantId: string | SalarySheetExportOptions,
  maybeRunIdOrRes?: string | Response,
  maybeRes?: Response
): Promise<void> {
  let tenantId: string | undefined;
  let runId: string | undefined;
  let monthStr: string | undefined;
  let companyId: string | undefined;
  let officeId: string | undefined;
  let res: Response;

  if (typeof optionsOrTenantId === 'string') {
    tenantId = optionsOrTenantId;
    if (typeof maybeRunIdOrRes === 'string') {
      runId = maybeRunIdOrRes;
      res = maybeRes as Response;
    } else {
      res = maybeRunIdOrRes as Response;
    }
  } else {
    tenantId = optionsOrTenantId.tenantId;
    runId = optionsOrTenantId.runId;
    monthStr = optionsOrTenantId.month;
    companyId = optionsOrTenantId.companyId;
    officeId = optionsOrTenantId.officeId;
    res = optionsOrTenantId.res;
  }

  // 1. Resolve Month and Run if runId is supplied
  let payrollRun: any = null;
  if (runId) {
    payrollRun = await prisma.payrollRun.findUnique({
      where: { id: runId },
      include: {
        salarySlips: {
          include: {
            employee: {
              include: {
                office: { include: { company: true } },
                department: true,
                designation: true,
                salaryAssignments: {
                  where: { isActive: true },
                  take: 1,
                  include: { salaryStructure: true }
                }
              }
            }
          }
        }
      }
    });

    if (payrollRun) {
      monthStr = payrollRun.month;
      if (!tenantId) tenantId = payrollRun.tenantId;
    }
  }

  if (!monthStr) {
    monthStr = new Date().toISOString().slice(0, 7);
  }

  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10);
  const monthNum = parseInt(monthNumStr, 10);
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const startDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0));
  const endDate = new Date(Date.UTC(year, monthNum - 1, daysInMonth, 23, 59, 59, 999));

  // 2. Fetch Employees
  const employeeWhere: any = {
    status: 'ACTIVE',
    ...(tenantId ? { tenantId } : {}),
    ...(companyId && companyId !== '' ? { primaryCompanyId: companyId } : {}),
    ...(officeId && officeId !== '' ? { officeId: officeId } : {})
  };

  const employees = await prisma.employee.findMany({
    where: employeeWhere,
    include: {
      office: { include: { company: true } },
      department: true,
      designation: true,
      salaryAssignments: {
        where: { isActive: true },
        take: 1,
        include: { salaryStructure: true }
      },
      shiftAssignments: {
        where: {
          startDate: { lte: endDate },
          OR: [{ endDate: null }, { endDate: { gte: startDate } }]
        },
        include: { shift: true },
        take: 1
      }
    },
    orderBy: [{ employeeCode: 'asc' }, { firstName: 'asc' }]
  });

  const empIds = employees.map(e => e.id);

  // 3. Fetch Related Entities in Parallel
  const [
    holidays,
    attendances,
    leaves,
    travelLogs,
    expenseClaims,
    travelRequests,
    advanceSalaries,
    salarySlips
  ] = await Promise.all([
    prisma.holiday.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        date: { gte: startDate, lte: endDate }
      }
    }),
    prisma.attendance.findMany({
      where: {
        employeeId: { in: empIds },
        date: { gte: startDate, lte: endDate }
      },
      include: { employee: true },
      orderBy: { date: 'asc' }
    }),
    prisma.leaveApplication.findMany({
      where: {
        employeeId: { in: empIds },
        startDate: { lte: endDate },
        endDate: { gte: startDate }
      },
      include: { employee: true, leaveType: true },
      orderBy: { startDate: 'asc' }
    }),
    prisma.travelLog.findMany({
      where: {
        employeeId: { in: empIds },
        date: { gte: startDate, lte: endDate }
      },
      include: { employee: true },
      orderBy: { date: 'asc' }
    }),
    prisma.expenseClaim.findMany({
      where: {
        employeeId: { in: empIds },
        createdAt: { gte: startDate, lte: endDate }
      },
      include: { employee: true },
      orderBy: { createdAt: 'asc' }
    }),
    prisma.travelRequest.findMany({
      where: {
        employeeId: { in: empIds },
        travelStartDate: { gte: startDate, lte: endDate }
      },
      include: { employee: true },
      orderBy: { travelStartDate: 'asc' }
    }),
    prisma.advanceSalary.findMany({
      where: {
        employeeId: { in: empIds }
      },
      orderBy: { createdAt: 'asc' }
    }),
    prisma.salarySlip.findMany({
      where: {
        employeeId: { in: empIds },
        month: monthStr
      }
    })
  ]);

  // 4. Create Workbook
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Cityscene HRMS';
  workbook.created = new Date();

  // ─────────────────────────────────────────────────────────────
  // TAB 1: Monthly Summary (41 Columns matching client structure + Overtime)
  // ─────────────────────────────────────────────────────────────
  const summarySheet = workbook.addWorksheet('Monthly Summary', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  const headers = [
    'Sr. No.',
    'Emp. ID.',
    'Employee Name',
    'Department',
    'Designation',
    'Working Office',
    'DOB',
    'DOJ',
    'Address',
    'PF Number',
    'ESI Number',
    'Account No',
    'IFSC Code',
    'KM Rate (₹)',
    'Gross Salary (₹)',
    'Basic (₹)',
    'HRA (₹)',
    'Conveyance (₹)',
    'Total Month Days',
    'Sunday & Holidays',
    'Working Day',
    'Actual Present Days',
    'Salary Calculation Days',
    'Earned Gross Salary (₹)',
    'Basic (₹)',
    'HRA (₹)',
    'Conveyance (₹)',
    'Deductions PF (₹)',
    'Deduction ESI (₹)',
    'Total Earned Salary (₹)',
    'Overtime Days',
    'Overtime Salary (₹)',
    'Approved (KM)',
    'KM Amount (₹)',
    'Travel Amount Approved (₹)',
    'Expense Claims Amount Approved (₹)',
    'Total Payment (₹)',
    'Advance Deduction (₹)',
    'Final Bank Transfer (₹)',
    'Advance Received (₹)',
    'Balance Advance Next Month'
  ];

  const headerRow = summarySheet.addRow(headers);
  headerRow.height = 45;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF000000' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };

    // 1. Contractual Gross, Basic, HRA, Conveyance (Cols 15-18) & Earned Basic, HRA, Conveyance (Cols 25-27)
    // Client Sheet: Soft Ice Blue (#DCE6F2)
    if ((colNumber >= 15 && colNumber <= 18) || (colNumber >= 25 && colNumber <= 27)) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFDCE6F2' }
      };
    }
    // 2. Salary Calculation Days Header (Col 23 / W) -> Soft highlighted sky blue (#C5D9F1)
    else if (colNumber === 23) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFC5D9F1' }
      };
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E40AF' } };
    }
    // 3. Earned Gross Salary (Col 24 / X) -> Client Sheet: Warm Ivory / Cream (#FCFBF9)
    else if (colNumber === 24) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFCFBF9' }
      };
    }
    // 4. Total Earned Salary (Col 30 / AD), Overtime Salary (Col 32 / AF), KM Amount, Travel, Expenses (Cols 34-36 / AH-AJ)
    // Client Sheet: Soft Peach / Rose (#F2DCDB)
    else if (colNumber === 30 || colNumber === 32 || (colNumber >= 34 && colNumber <= 36)) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF2DCDB' }
      };
    }
    // 5. Overtime Days (Col 31 / AE) -> Warm Light Amber (#FDE68A)
    else if (colNumber === 31) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFDE68A' }
      };
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF92400E' } };
    }
    // 6. Final Bank Transfer Header (Col 39 / AM) -> Client Sheet: Vibrant Green (#00B050) with White Text
    else if (colNumber === 39) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF00B050' }
      };
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    }
    // Neutral headers
    else {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF8FAFC' }
      };
    }
  });

  // Populate Employee Rows (Row 2 onwards)
  let rowIndex = 2;
  for (let idx = 0; idx < employees.length; idx++) {
    const emp = employees[idx];
    const r = rowIndex;

    // Shift working days if assigned
    const shiftWorkingDays = emp.shiftAssignments?.[0]?.shift?.workingDays || null;

    // Calendar calculation
    const cal = computeMonthCalendar(
      year,
      monthNum,
      holidays,
      emp.officeId,
      emp.primaryCompanyId,
      shiftWorkingDays
    );

    // Attendance calculation
    const empAtts = attendances.filter(a => a.employeeId === emp.id);
    const attMap = new Map<string, string>();
    empAtts.forEach(a => {
      const d = new Date(a.date);
      const dStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      attMap.set(dStr, a.status);
    });

    // Approved leaves map
    const empLeaves = leaves.filter(l =>
      l.employeeId === emp.id &&
      (l.workflowStatus === 'COMPLETED' || l.workflowStatus === 'HR_APPROVED')
    );
    const paidLeaveDayMap = new Map<string, number>();
    empLeaves.forEach(l => {
      if (l.leaveType?.isPaid) {
        const unitVal = (l.leaveUnit === 'FIRST_HALF' || l.leaveUnit === 'SECOND_HALF') ? 0.5 : 1.0;
        let cur = new Date(Math.max(new Date(l.startDate).getTime(), startDate.getTime()));
        const endL = new Date(Math.min(new Date(l.endDate).getTime(), endDate.getTime()));
        while (cur <= endL) {
          const dStr = `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, '0')}-${String(cur.getUTCDate()).padStart(2, '0')}`;
          paidLeaveDayMap.set(dStr, Math.min(1.0, (paidLeaveDayMap.get(dStr) || 0) + unitVal));
          cur.setUTCDate(cur.getUTCDate() + 1);
        }
      }
    });

    let actualPresentDays = 0;
    let overtimeDays = 0; // Off-days (Sundays / holidays) attended
    if (emp.ignoreAttendance) {
      actualPresentDays = cal.workingDaysInMonth;
    } else {
      for (let d = 1; d <= daysInMonth; d++) {
        const dStr = `${year}-${String(monthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const status = attMap.get(dStr);
        const paidLeaveVal = paidLeaveDayMap.get(dStr) || 0;
        const isOffDay = cal.offDayDateSet.has(dStr);

        if (isOffDay) {
          if (status === 'PRESENT') {
            overtimeDays += 1;
            actualPresentDays += 1;
          } else if (status === 'HALF_DAY') {
            overtimeDays += 0.5;
            actualPresentDays += 0.5;
          }
        } else {
          if (status === 'PRESENT') {
            actualPresentDays += 1;
          } else if (status === 'HALF_DAY') {
            actualPresentDays += (0.5 + Math.min(0.5, paidLeaveVal));
          } else if (paidLeaveVal > 0) {
            // Only approved PAID leave counts towards actual present / payable days
            actualPresentDays += Math.min(1.0, paidLeaveVal);
          }
          // NOTE: If status === 'ON_LEAVE' but not in paidLeaveDayMap (or isPaid is false),
          // it is an UNPAID leave (Leave without pay / LOP). It must NOT be added to actualPresentDays!
        }
      }
    }

    // Salary Structure base
    let assignedGross = 0;
    if (emp.salaryAssignments && emp.salaryAssignments.length > 0) {
      try {
        const raw = emp.salaryAssignments[0].baseSalary || '0';
        assignedGross = Math.round(parseFloat(decrypt(raw) || raw) || 0);
      } catch (e) {
        assignedGross = 0;
      }
    }

    // Standard Salary Calculation Days (Capped at total month days so normal components are calculated on month days)
    const regularWorkingDaysAttended = Math.max(0, actualPresentDays - overtimeDays);
    const standardSalaryCalculationDays = Math.min(daysInMonth, regularWorkingDaysAttended + cal.sundayAndHolidays);
    const earnedGross = daysInMonth > 0 ? Math.round((assignedGross / daysInMonth) * standardSalaryCalculationDays) : 0;
    const earnedBasic = Math.round(earnedGross * 0.5);
    const earnedHra = Math.round(earnedGross * 0.35);
    const earnedConv = Math.round(earnedGross * 0.15);

    // Overtime Salary for Sunday/Holiday working days
    const overtimeSalary = daysInMonth > 0 ? Math.round((assignedGross / daysInMonth) * overtimeDays) : 0;

    // Check Salary Structure for dynamic capping & eligibility rules
    const struct = emp.salaryAssignments?.[0]?.salaryStructure;
    let rawComps: any[] = [];
    if (struct?.components) {
      rawComps = typeof struct.components === 'string' ? JSON.parse(struct.components) : (Array.isArray(struct.components) ? struct.components : []);
    }
    const pfComp = rawComps.find(c => c.name?.toUpperCase() === 'PF');
    const esiComp = rawComps.find(c => c.name?.toUpperCase() === 'ESI');

    // ── PF Statutory & Capping / Eligibility ──
    const isPfEligible = emp.pfEligible !== false;
    let pfRate = isPfEligible ? (emp.pfPercentage != null ? emp.pfPercentage : (pfComp?.value ? parseFloat(pfComp.value) : 24)) : 0;
    let pfDeduction = 0;
    let pfFormula = '0';

    if (isPfEligible && pfRate > 0) {
      let isPfEligibleByRule = true;
      if (pfComp?.hasEligibility && pfComp?.eligibilityThreshold != null && pfComp?.eligibilityThreshold > 0) {
        const eligBaseVal = (!pfComp.eligibilityBase || pfComp.eligibilityBase === 'Gross') ? earnedGross : earnedBasic;
        const op = pfComp.eligibilityOperator || 'lte';
        isPfEligibleByRule = (op === 'lte') ? (eligBaseVal <= pfComp.eligibilityThreshold) : (eligBaseVal >= pfComp.eligibilityThreshold);
      }

      if (isPfEligibleByRule) {
        let pfBaseVal = (!pfComp?.baseComponent || pfComp?.baseComponent === 'Basic') ? earnedBasic : earnedGross;
        const pfCapVal = pfComp?.capLimit || pfComp?.conditionThreshold || null;
        if (pfCapVal != null && pfCapVal > 0) {
          pfBaseVal = Math.min(pfBaseVal, pfCapVal);
        }
        pfDeduction = Math.round((pfBaseVal * pfRate) / 100);
      } else {
        pfDeduction = 0;
      }

      // Build Excel PF Formula
      const pfBaseCol = (pfComp?.baseComponent === 'Gross') ? `X${r}` : `Y${r}`;
      const pfCapVal = pfComp?.capLimit || pfComp?.conditionThreshold || null;
      const innerPfFormula = pfCapVal && pfCapVal > 0 ? `MIN(${pfBaseCol},${pfCapVal})*${pfRate}%` : `${pfBaseCol}*${pfRate}%`;
      
      if (pfComp?.hasEligibility && pfComp?.eligibilityThreshold != null && pfComp?.eligibilityThreshold > 0) {
        const eligCol = (!pfComp.eligibilityBase || pfComp.eligibilityBase === 'Gross') ? `X${r}` : `Y${r}`;
        const opSym = pfComp.eligibilityOperator === 'gte' ? '>=' : '<=';
        pfFormula = `IF(${eligCol}${opSym}${pfComp.eligibilityThreshold},${innerPfFormula},0)`;
      } else {
        pfFormula = innerPfFormula;
      }
    }

    // ── ESI Statutory & Capping / Eligibility ──
    const isEsiEligible = emp.esiEligible !== false;
    let esiRate = isEsiEligible ? (emp.esiPercentage != null ? emp.esiPercentage : (esiComp?.value ? parseFloat(esiComp.value) : 4)) : 0;
    let esiDeduction = 0;
    let esiFormula = '0';

    if (isEsiEligible && esiRate > 0) {
      let isEsiEligibleByRule = true;
      if (esiComp?.hasEligibility && esiComp?.eligibilityThreshold != null && esiComp?.eligibilityThreshold > 0) {
        const eligBaseVal = (!esiComp.eligibilityBase || esiComp.eligibilityBase === 'Gross') ? earnedGross : earnedBasic;
        const op = esiComp.eligibilityOperator || 'lte';
        isEsiEligibleByRule = (op === 'lte') ? (eligBaseVal <= esiComp.eligibilityThreshold) : (eligBaseVal >= esiComp.eligibilityThreshold);
      }

      if (isEsiEligibleByRule) {
        let esiBaseVal = (esiComp?.baseComponent === 'Gross') ? earnedGross : earnedBasic;
        const esiCapVal = esiComp?.capLimit || esiComp?.conditionThreshold || null;
        if (esiCapVal != null && esiCapVal > 0) {
          esiBaseVal = Math.min(esiBaseVal, esiCapVal);
        }
        esiDeduction = Math.round((esiBaseVal * esiRate) / 100);
      } else {
        esiDeduction = 0;
      }

      // Build Excel ESI Formula
      const esiBaseCol = (esiComp?.baseComponent === 'Gross') ? `X${r}` : `Y${r}`;
      const esiCapVal = esiComp?.capLimit || esiComp?.conditionThreshold || null;
      const innerEsiFormula = esiCapVal && esiCapVal > 0 ? `MIN(${esiBaseCol},${esiCapVal})*${esiRate}%` : `${esiBaseCol}*${esiRate}%`;
      
      if (esiComp?.hasEligibility && esiComp?.eligibilityThreshold != null && esiComp?.eligibilityThreshold > 0) {
        const eligCol = (!esiComp.eligibilityBase || esiComp.eligibilityBase === 'Gross') ? `X${r}` : `Y${r}`;
        const opSym = esiComp.eligibilityOperator === 'gte' ? '>=' : '<=';
        esiFormula = `IF(${eligCol}${opSym}${esiComp.eligibilityThreshold},${innerEsiFormula},0)`;
      } else {
        esiFormula = innerEsiFormula;
      }
    }

    const totalEarnedSalary = Math.max(0, earnedGross - pfDeduction - esiDeduction);

    // Travel Logs (Approved KM)
    const empTravel = travelLogs.filter(t =>
      t.employeeId === emp.id &&
      (t.workflowStatus === 'COMPLETED' || t.workflowStatus === 'HR_APPROVED')
    );
    const approvedKm = parseFloat(empTravel.reduce((sum, t) => sum + (t.totalKm || 0), 0).toFixed(2));
    const perKmRate = resolveEmployeePerKmRate(emp);
    const kmAmount = Math.round(approvedKm * perKmRate);

    // Travel Requests (Approved Amount)
    const empTravelReqs = travelRequests.filter(t =>
      t.employeeId === emp.id &&
      (t.workflowStatus === 'COMPLETED' || t.workflowStatus === 'HR_APPROVED')
    );
    const travelAmountApproved = Math.round(empTravelReqs.reduce((sum, t) => sum + (t.approvedAmount || 0), 0));

    // Expense Claims (Approved Amount)
    const empExpenses = expenseClaims.filter(e =>
      e.employeeId === emp.id &&
      (e.workflowStatus === 'COMPLETED' || e.workflowStatus === 'HR_APPROVED')
    );
    const expenseClaimsApproved = Math.round(empExpenses.reduce((sum, e) => sum + (e.approvedAmount || e.totalAmount || 0), 0));

    // Total Payment (Includes Earned Salary + Overtime Salary + KM + Travel + Expenses)
    const totalPayment = totalEarnedSalary + overtimeSalary + kmAmount + travelAmountApproved + expenseClaimsApproved;

    // Advance Salary tracking
    const empAdvances = advanceSalaries.filter(a => a.employeeId === emp.id);
    let advanceReceived = 0;
    let advanceDeduction = 0;

    for (const adv of empAdvances) {
      if (adv.workflowStatus === 'COMPLETED') {
        let appAmt = 0;
        let emiAmt = 0;
        let recAmt = 0;
        try { appAmt = adv.approvedAmount ? parseFloat(decryptJson(adv.approvedAmount) || decrypt(adv.approvedAmount) || '0') : 0; } catch (e) {}
        try { emiAmt = adv.finalEmiAmount ? parseFloat(decryptJson(adv.finalEmiAmount) || decrypt(adv.finalEmiAmount) || '0') : appAmt; } catch (e) {}
        try { recAmt = adv.recoveredAmount ? parseFloat(decryptJson(adv.recoveredAmount) || decrypt(adv.recoveredAmount) || '0') : 0; } catch (e) {}

        const remaining = Math.max(0, appAmt - recAmt);
        advanceReceived += remaining;
        if (!adv.isSettled && remaining > 0) {
          advanceDeduction += Math.min(emiAmt, remaining);
        }
      }
    }
    advanceReceived = Math.round(advanceReceived);
    advanceDeduction = Math.round(advanceDeduction);
    const finalBankTransfer = Math.max(0, totalPayment - advanceDeduction);
    const balanceAdvanceNextMonth = Math.max(0, advanceReceived - advanceDeduction);

    // Decrypt Bank Info
    let decryptedAccountNo = 'N/A';
    let decryptedIfsc = 'N/A';
    try { decryptedAccountNo = emp.bankAccountNumber ? (decrypt(emp.bankAccountNumber) || emp.bankAccountNumber) : 'N/A'; } catch (e) { decryptedAccountNo = emp.bankAccountNumber || 'N/A'; }
    try { decryptedIfsc = emp.bankIfsc ? (decrypt(emp.bankIfsc) || emp.bankIfsc) : 'N/A'; } catch (e) { decryptedIfsc = emp.bankIfsc || 'N/A'; }

    // ── Row Values (41 Columns exact sequence) ──
    const rowValues = [
      idx + 1, // 1: A: Sr. No.
      emp.employeeCode || 'N/A', // 2: B: Emp. ID.
      `${emp.firstName} ${emp.lastName}`.trim(), // 3: C: Employee Name
      emp.department?.name || 'N/A', // 4: D: Department
      emp.designation?.name || 'N/A', // 5: E: Designation
      emp.office?.name || emp.office?.company?.name || 'N/A', // 6: F: Working Office
      formatExcelDate(emp.dateOfBirth) || 'N/A', // 7: G: DOB
      formatExcelDate(emp.joiningDate) || 'N/A', // 8: H: DOJ
      emp.currentAddress || emp.permanentAddress || 'N/A', // 9: I: Address
      emp.pfNumber || 'N/A', // 10: J: PF Number
      emp.esiNumber || 'N/A', // 11: K: ESI Number
      decryptedAccountNo, // 12: L: Account No
      decryptedIfsc, // 13: M: IFSC Code
      perKmRate, // 14: N: KM Rate (₹)
      assignedGross, // 15: O: Gross Salary (₹)
      { formula: `O${r}*50%`, result: Math.round(assignedGross * 0.5) }, // 16: P: Basic (₹)
      { formula: `O${r}*35%`, result: Math.round(assignedGross * 0.35) }, // 17: Q: HRA (₹)
      { formula: `O${r}*15%`, result: Math.round(assignedGross * 0.15) }, // 18: R: Conveyance (₹)
      daysInMonth, // 19: S: Total Month Days
      cal.sundayAndHolidays, // 20: T: Sunday & Holidays
      { formula: `S${r}-T${r}`, result: cal.workingDaysInMonth }, // 21: U: Working Day
      actualPresentDays, // 22: V: Actual Present Days
      { formula: `MIN(S${r},T${r}+V${r}-AE${r})`, result: standardSalaryCalculationDays }, // 23: W: Salary Calculation Days
      { formula: `(O${r}/S${r})*W${r}`, result: earnedGross }, // 24: X: Earned Gross Salary (₹)
      { formula: `X${r}*50%`, result: earnedBasic }, // 25: Y: Basic (₹)
      { formula: `X${r}*35%`, result: earnedHra }, // 26: Z: HRA (₹)
      { formula: `X${r}*15%`, result: earnedConv }, // 27: AA: Conveyance (₹)
      { formula: pfFormula, result: pfDeduction }, // 28: AB: Deductions PF (₹)
      { formula: esiFormula, result: esiDeduction }, // 29: AC: Deduction ESI (₹)
      { formula: `X${r}-AB${r}-AC${r}`, result: totalEarnedSalary }, // 30: AD: Total Earned Salary (₹)
      overtimeDays, // 31: AE: Overtime Days (Worked on Sunday/Holidays)
      { formula: `(O${r}/S${r})*AE${r}`, result: overtimeSalary }, // 32: AF: Overtime Salary (₹)
      approvedKm, // 33: AG: Approved (KM)
      { formula: `N${r}*AG${r}`, result: kmAmount }, // 34: AH: KM Amount (₹)
      travelAmountApproved, // 35: AI: Travel Amount Approved (₹)
      expenseClaimsApproved, // 36: AJ: Expense Claims Amount Approved (₹)
      { formula: `AD${r}+AF${r}+AH${r}+AI${r}+AJ${r}`, result: totalPayment }, // 37: AK: Total Payment (₹)
      advanceDeduction, // 38: AL: Advance Deduction (₹)
      { formula: `AK${r}-AL${r}`, result: finalBankTransfer }, // 39: AM: Final Bank Transfer (₹)
      advanceReceived, // 40: AN: Advance Received (₹)
      { formula: `AN${r}-AL${r}`, result: balanceAdvanceNextMonth } // 41: AO: Balance Advance Next Month
    ];

    const dataRow = summarySheet.addRow(rowValues);
    dataRow.height = 22;
    dataRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF000000' } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };

      // Numbers alignment and formatting
      if (colNumber === 1 || colNumber === 2 || colNumber === 7 || colNumber === 8) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (colNumber >= 14 && colNumber <= 41) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        if (colNumber >= 19 && colNumber <= 23) {
          cell.numFmt = '#,##0.0';
        } else if (colNumber === 31) {
          cell.numFmt = '#,##0.0';
        } else if (colNumber === 33) {
          cell.numFmt = '#,##0.00';
        } else {
          cell.numFmt = '#,##0';
        }
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }

      // ── Client Sheet Data Cell Color Matching ──
      // 1. Contractual Gross, Basic, HRA, Conveyance (Cols 15-18) & Earned Basic, HRA, Conveyance (Cols 25-27)
      // Client Sheet: Soft Ice Blue (#DCE6F2)
      if ((colNumber >= 15 && colNumber <= 18) || (colNumber >= 25 && colNumber <= 27)) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDCE6F2' }
        };
      }
      // 2. Actual Present Days (Col 22 / V) -> Client Sheet: Vibrant Green (#00B050) with White Text
      else if (colNumber === 22) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF00B050' }
        };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      }
      // 3. Salary Calculation Days (Col 23 / W) -> Soft highlighted sky blue (#C5D9F1)
      else if (colNumber === 23) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFC5D9F1' }
        };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E40AF' } };
      }
      // 4. Earned Gross Salary (Col 24 / X) -> Client Sheet: Warm Ivory / Cream (#FCFBF9)
      else if (colNumber === 24) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFCFBF9' }
        };
      }
      // 5. Total Earned Salary (Col 30 / AD), Overtime Salary (Col 32 / AF), KM Amount, Travel, Expenses (Cols 34-36 / AH-AJ)
      // Client Sheet: Soft Peach / Rose (#F2DCDB)
      else if (colNumber === 30 || colNumber === 32 || (colNumber >= 34 && colNumber <= 36)) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF2DCDB' }
        };
      }
      // 6. Overtime Days (Col 31 / AE) -> Warm Light Amber (#FDE68A)
      else if (colNumber === 31) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFDE68A' }
        };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF92400E' } };
      }
      // 7. Final Bank Transfer (Col 39 / AM) -> Client Sheet: Vibrant Green (#00B050) with White Text
      else if (colNumber === 39) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF00B050' }
        };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      }
    });

    rowIndex++;
  }

  // Auto-fit column widths
  summarySheet.columns.forEach((col, idx) => {
    let maxLen = 0;
    col.eachCell?.({ includeEmpty: true }, (cell, rowNum) => {
      if (rowNum === 1) {
        const hText = cell.value ? cell.value.toString() : '';
        maxLen = Math.max(maxLen, Math.min(hText.length, 18));
      } else {
        const val = cell.value;
        const text = val && typeof val === 'object' && 'result' in val ? String(val.result) : (val ? val.toString() : '');
        maxLen = Math.max(maxLen, text.length);
      }
    });
    col.width = Math.max(maxLen + 3, 11);
  });

  // ─────────────────────────────────────────────────────────────
  // TAB 2: Attendance Details
  // ─────────────────────────────────────────────────────────────
  const attSheet = workbook.addWorksheet('Attendance Details', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  const attHeaders = ['Date', 'Employee', 'Status', 'Check In', 'Check Out', 'Hours', 'Remarks'];
  const attHeaderRow = attSheet.addRow(attHeaders);
  attHeaderRow.height = 30;
  attHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  for (const a of attendances) {
    const empName = `${a.employee?.firstName || ''} ${a.employee?.lastName || ''}`.trim();
    attSheet.addRow([
      formatExcelDate(a.date),
      empName,
      a.status,
      a.checkInTime ? formatDisplayTime(a.checkInTime) : '',
      a.checkOutTime ? formatDisplayTime(a.checkOutTime) : '',
      a.workingHours ? parseFloat(a.workingHours.toFixed(2)) : '',
      a.checkInRemarks || a.checkOutRemarks || ''
    ]);
  }

  attSheet.columns.forEach(col => { col.width = 18; });

  // ─────────────────────────────────────────────────────────────
  // TAB 3: Leaves Details
  // ─────────────────────────────────────────────────────────────
  const leaveSheet = workbook.addWorksheet('Leaves Details', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  const leaveHeaders = ['Employee', 'Type', 'Start Date', 'End Date', 'Days', 'Status', 'Reason'];
  const leaveHeaderRow = leaveSheet.addRow(leaveHeaders);
  leaveHeaderRow.height = 30;
  leaveHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  for (const l of leaves) {
    const empName = `${l.employee?.firstName || ''} ${l.employee?.lastName || ''}`.trim();
    const lStart = new Date(l.startDate);
    const lEnd = new Date(l.endDate);
    const days = Math.max(1, Math.ceil((lEnd.getTime() - lStart.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const isHalf = l.leaveUnit === 'FIRST_HALF' || l.leaveUnit === 'SECOND_HALF';
    const effectiveDays = isHalf ? days * 0.5 : days;

    leaveSheet.addRow([
      empName,
      l.leaveType?.name || 'Leave',
      formatExcelDate(l.startDate),
      formatExcelDate(l.endDate),
      effectiveDays,
      l.workflowStatus,
      l.reason || ''
    ]);
  }

  leaveSheet.columns.forEach(col => { col.width = 18; });

  // ─────────────────────────────────────────────────────────────
  // TAB 4: Travel KM
  // ─────────────────────────────────────────────────────────────
  const travelSheet = workbook.addWorksheet('Travel KM', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  const travelHeaders = ['Employee', 'Date', 'From', 'To', 'Distance (km)', 'Status'];
  const travelHeaderRow = travelSheet.addRow(travelHeaders);
  travelHeaderRow.height = 30;
  travelHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  for (const t of travelLogs) {
    const empName = `${t.employee?.firstName || ''} ${t.employee?.lastName || ''}`.trim();
    travelSheet.addRow([
      empName,
      formatExcelDate(t.date),
      t.fromLocation || '',
      t.toLocation || '',
      t.totalKm || 0,
      t.workflowStatus
    ]);
  }

  travelSheet.columns.forEach(col => { col.width = 20; });

  // ─────────────────────────────────────────────────────────────
  // TAB 5: Expense Claims
  // ─────────────────────────────────────────────────────────────
  const expenseSheet = workbook.addWorksheet('Expense Claims', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  const expHeaders = ['Employee', 'Date', 'Title', 'Project / Lead', 'Amount (₹)', 'Approved Amount (₹)', 'Status'];
  const expHeaderRow = expenseSheet.addRow(expHeaders);
  expHeaderRow.height = 30;
  expHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  for (const e of expenseClaims) {
    const empName = `${e.employee?.firstName || ''} ${e.employee?.lastName || ''}`.trim();
    expenseSheet.addRow([
      empName,
      formatExcelDate(e.createdAt),
      e.title || '',
      e.projectLead || '',
      e.totalAmount || 0,
      e.approvedAmount || e.totalAmount || 0,
      e.workflowStatus
    ]);
  }

  expenseSheet.columns.forEach(col => { col.width = 20; });

  // ─────────────────────────────────────────────────────────────
  // Final Response Stream
  // ─────────────────────────────────────────────────────────────
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename=Monthly_Employee_Summary_${monthStr}.xlsx`
  );

  await workbook.xlsx.write(res);
  res.end();
}
