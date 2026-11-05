import prisma from '../../config/database';
import { encrypt, decrypt, decryptJson } from '../../utils/encryption';
import { resolveEmployeePerKmRate } from '../../utils/india-geo';
import { computeMonthCalendar } from './salarySheetExportService';

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function isWeekend(date: Date) {
  const day = date.getDay();
  return day === 0 || day === 6; // Sunday or Saturday
}

export async function processPayrollForMonth(tenantId: string, monthStr: string, processedBy: string) {
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthNumStr, 10);
  const daysInMonth = getDaysInMonth(year, month);
  const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const endDate = new Date(Date.UTC(year, month - 1, daysInMonth, 23, 59, 59, 999));

  // Check if run exists
  let run = await prisma.payrollRun.findFirst({
    where: { tenantId, month: monthStr }
  });

  if (!run) {
    run = await prisma.payrollRun.create({
      data: { tenantId, month: monthStr, status: 'PROCESSING', processedBy }
    });
  } else if (run.status === 'COMPLETED') {
    throw new Error('Payroll for this month is already completed.');
  }

  // Get active assignments
  const assignments = await prisma.salaryStructureAssignment.findMany({
    where: { 
      employee: { tenantId },
      isActive: true 
    },
    include: {
      salaryStructure: true,
      employee: {
        include: {
          office: { include: { company: true } },
          shiftAssignments: {
            where: {
              startDate: { lte: endDate },
              OR: [{ endDate: null }, { endDate: { gte: startDate } }]
            },
            include: { shift: true },
            take: 1
          }
        }
      }
    }
  });

  let totalEarnings = 0;
  let totalDeductions = 0;

  for (const assign of assignments) {
    const emp = assign.employee;
    let decryptedBase = assign.baseSalary;
    try {
      decryptedBase = decrypt(assign.baseSalary);
    } catch (e) {}
    const baseNum = parseFloat(decryptedBase || '0') || 0;
    
    // 1. Fetch Holidays
    const holidays = await prisma.holiday.findMany({
      where: {
        tenantId,
        date: { gte: startDate, lte: endDate },
        OR: [
          { officeId: emp.officeId },
          { companyId: emp.primaryCompanyId },
          { officeId: null, companyId: null }
        ]
      }
    });
    const holidayDates = new Set(holidays.map(h => h.date.toISOString().split('T')[0]));

    // 2. Fetch Approved Leaves
    const leaves = await prisma.leaveApplication.findMany({
      where: {
        employeeId: emp.id,
        workflowStatus: { in: ['COMPLETED', 'HR_APPROVED'] },
        startDate: { lte: endDate },
        endDate: { gte: startDate }
      },
      include: { leaveType: true }
    });

    const leaveDaysMap = new Map<string, { isPaid: boolean, unit: string }>();
    for (const l of leaves) {
      let current = new Date(Math.max(new Date(l.startDate).getTime(), startDate.getTime()));
      const endL = new Date(Math.min(new Date(l.endDate).getTime(), endDate.getTime()));
      while (current <= endL) {
        const dateStr = current.toISOString().split('T')[0];
        leaveDaysMap.set(dateStr, { isPaid: l.leaveType.isPaid, unit: l.leaveUnit });
        current.setUTCDate(current.getUTCDate() + 1);
      }
    }

    // 3. Fetch Attendance
    const attendances = await prisma.attendance.findMany({
      where: {
        employeeId: emp.id,
        date: { gte: startDate, lte: endDate }
      }
    });
    const attendanceMap = new Map(attendances.map(a => [a.date.toISOString().split('T')[0], a.status]));

    // 4. Calculate Attendance and Calendar
    const shiftWorkingDays = (emp as any).shiftAssignments?.[0]?.shift?.workingDays || null;
    const cal = computeMonthCalendar(
      year,
      month,
      holidays,
      emp.officeId,
      emp.primaryCompanyId,
      shiftWorkingDays
    );

    let actualPresentDays = 0;
    let lopDays = 0;
    let overtimeDays = 0; // Sundays / Holidays worked

    if ((emp as any).ignoreAttendance) {
      actualPresentDays = cal.workingDaysInMonth;
    } else {
      for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(Date.UTC(year, month - 1, d));
        const dateStr = dateObj.toISOString().split('T')[0];
        const attStatus = attendanceMap.get(dateStr);
        const leave = leaveDaysMap.get(dateStr);
        const isOffDay = cal.offDayDateSet.has(dateStr);

        if (isOffDay) {
          if (attStatus === 'PRESENT') {
            overtimeDays += 1;
            actualPresentDays += 1;
          } else if (attStatus === 'HALF_DAY') {
            overtimeDays += 0.5;
            actualPresentDays += 0.5;
          }
        } else {
          if (attStatus === 'PRESENT') {
            actualPresentDays += 1;
          } else if (attStatus === 'HALF_DAY') {
            const paidPart = leave?.isPaid ? (leave.unit === 'FULL_DAY' ? 0.5 : 0.5) : 0;
            actualPresentDays += (0.5 + paidPart);
            if (paidPart === 0) lopDays += 0.5;
          } else if (leave) {
            if (leave.isPaid) {
              actualPresentDays += (leave.unit === 'FULL_DAY' ? 1 : 0.5);
              if (leave.unit !== 'FULL_DAY') lopDays += 0.5;
            } else {
              lopDays += (leave.unit === 'FULL_DAY' ? 1 : 0.5);
            }
          } else {
            lopDays += 1;
          }
        }
      }
    }

    // Standard Salary Calculation Days (Capped at daysInMonth so normal components are calculated on month days)
    const regularWorkingDaysAttended = Math.max(0, actualPresentDays - overtimeDays);
    const standardSalaryCalculationDays = Math.min(daysInMonth, regularWorkingDaysAttended + cal.sundayAndHolidays);
    const earnedGrossSalary = daysInMonth > 0 ? Math.round((baseNum / daysInMonth) * standardSalaryCalculationDays) : 0;
    const adjustedBaseNum = earnedGrossSalary;

    // Overtime Salary for Sunday/Holiday working days
    const overtimeSalary = daysInMonth > 0 ? Math.round((baseNum / daysInMonth) * overtimeDays) : 0;

    // 5. Apply Allowances/Deductions
    const struct = assign.salaryStructure;
    let componentsList = struct?.components as any[];
    if (!Array.isArray(componentsList)) {
      componentsList = [
        ...(struct?.components as any)?.earnings?.map((c: any) => ({ ...c, type: 'earning' })) || [],
        ...(struct?.components as any)?.deductions?.map((c: any) => ({ ...c, type: 'deduction' })) || []
      ];
    }

    const earningsMap: Record<string, number> = {};
    const deductionsMap: Record<string, number> = {};
    let empEarnings = 0;
    let empDeductions = 0;

    const earningsComps = componentsList.filter(c => c.type === 'earning');
    const deductionsComps = componentsList.filter(c => c.type === 'deduction');

    // 5a. Calculate Earnings first
    if (earningsComps.length === 0) {
      // Standard corporate breakdown: 50% Basic, 35% HRA, 15% Conveyance
      const basicAmt = Math.round(earnedGrossSalary * 0.50);
      const hraAmt = Math.round(earnedGrossSalary * 0.35);
      const convAmt = Math.round(earnedGrossSalary * 0.15);
      earningsMap['Basic'] = basicAmt;
      earningsMap['HRA'] = hraAmt;
      earningsMap['Conveyance'] = convAmt;
      empEarnings = basicAmt + hraAmt + convAmt;
    } else {
      for (const comp of earningsComps) {
        // Dynamic Eligibility Check
        if (comp.hasEligibility && comp.eligibilityThreshold != null && comp.eligibilityThreshold > 0) {
          const eligBase = (!comp.eligibilityBase || comp.eligibilityBase === 'Gross') ? adjustedBaseNum : (earningsMap[comp.eligibilityBase] || 0);
          const op = comp.eligibilityOperator || 'lte';
          const isEligible = (op === 'lte') ? (eligBase <= comp.eligibilityThreshold) : (eligBase >= comp.eligibilityThreshold);
          if (!isEligible) {
            earningsMap[comp.name] = 0;
            continue;
          }
        }

        let amount = 0;
        const compVal = parseFloat(comp.value) || 0;
        let baseForCalc = (!comp.baseComponent || comp.baseComponent === 'Gross') ? adjustedBaseNum : (earningsMap[comp.baseComponent] || 0);

        // Dynamic Capping Check
        const capVal = comp.capLimit || comp.conditionThreshold || null;
        if (capVal != null && capVal > 0) {
          baseForCalc = Math.min(baseForCalc, capVal);
        }

        if (comp.calcType === 'percentage' || comp.calcType === 'capped_percentage' || comp.calcType === 'conditional_percentage') {
          amount = (baseForCalc * compVal) / 100;
        } else if (comp.calcType === 'fixed') {
          const proRateFactor = daysInMonth > 0 ? Math.max(0, standardSalaryCalculationDays / daysInMonth) : 1;
          amount = compVal * proRateFactor;
        }

        const roundedAmount = Math.round(amount || 0);
        earningsMap[comp.name] = roundedAmount;
        empEarnings += roundedAmount;
      }
    }

    // 5b. Calculate Deductions
    for (const comp of deductionsComps) {
      // Respect Statutory Toggles
      if (comp.name.toUpperCase() === 'PF' && (emp as any).pfEligible === false) continue;
      if (comp.name.toUpperCase() === 'ESI' && (emp as any).esiEligible === false) continue;

      // Dynamic Eligibility Check
      if (comp.hasEligibility && comp.eligibilityThreshold != null && comp.eligibilityThreshold > 0) {
        const eligBase = (!comp.eligibilityBase || comp.eligibilityBase === 'Gross') ? adjustedBaseNum : (earningsMap[comp.eligibilityBase] || 0);
        const op = comp.eligibilityOperator || 'lte';
        const isEligible = (op === 'lte') ? (eligBase <= comp.eligibilityThreshold) : (eligBase >= comp.eligibilityThreshold);
        if (!isEligible) {
          deductionsMap[comp.name] = 0;
          continue;
        }
      }

      let amount = 0;
      let percentageToUse = parseFloat(comp.value) || 0;

      if (comp.name.toUpperCase() === 'PF') {
        percentageToUse = (emp as any).pfPercentage != null ? parseFloat((emp as any).pfPercentage) : (percentageToUse || 24);
      }
      if (comp.name.toUpperCase() === 'ESI') {
        percentageToUse = (emp as any).esiPercentage != null ? parseFloat((emp as any).esiPercentage) : (percentageToUse || 4);
      }

      const isStatutory = comp.name.toUpperCase() === 'PF' || comp.name.toUpperCase() === 'ESI';
      const isCtcOverride = isStatutory && (emp as any).salaryBasis === 'CTC';

      let baseForCalc = (!comp.baseComponent || comp.baseComponent === 'Gross') ? adjustedBaseNum : (earningsMap[comp.baseComponent] || 0);
      if (isCtcOverride) baseForCalc = adjustedBaseNum;

      // Dynamic Capping Check
      const capVal = comp.capLimit || comp.conditionThreshold || null;
      if (capVal != null && capVal > 0) {
        baseForCalc = Math.min(baseForCalc, capVal);
      }

      if (comp.calcType === 'percentage' || comp.calcType === 'capped_percentage' || comp.calcType === 'conditional_percentage') {
        amount = (baseForCalc * percentageToUse) / 100;
      } else if (comp.calcType === 'fixed') {
        amount = parseFloat(comp.value) || 0;
      }

      const roundedDeduction = Math.round(amount || 0);
      deductionsMap[comp.name] = roundedDeduction;
      empDeductions += roundedDeduction;
    }

    // Default statutory fallback if no deductions specified in structure
    if (deductionsComps.length === 0) {
      const basicBase = earningsMap['Basic'] || Math.round(earnedGrossSalary * 0.5);
      if ((emp as any).pfEligible !== false) {
        const pfRate = (emp as any).pfPercentage != null ? (emp as any).pfPercentage : 24;
        const pfAmt = Math.round((basicBase * pfRate) / 100);
        deductionsMap['PF'] = pfAmt;
        empDeductions += pfAmt;
      }
      if ((emp as any).esiEligible !== false) {
        const esiRate = (emp as any).esiPercentage != null ? (emp as any).esiPercentage : 4;
        const esiAmt = Math.round((basicBase * esiRate) / 100);
        deductionsMap['ESI'] = esiAmt;
        empDeductions += esiAmt;
      }
    }

    // We do NOT add LOP to deductionsMap because the earnings are already calculated on the adjustedBaseNum (pro-rated). 
    // Doing so would double-penalize the employee. We just keep lopDays stored for the slip metadata.

    // 5.5 Advance Salary Deductions
    const activeAdvances = await prisma.advanceSalary.findMany({
      where: {
        employeeId: emp.id,
        workflowStatus: 'COMPLETED',
        isSettled: false
      },
      orderBy: { createdAt: 'asc' }
    });

    for (const advance of activeAdvances) {
      const approvedAmt = advance.approvedAmount ? parseFloat(decryptJson(advance.approvedAmount) || decrypt(advance.approvedAmount)) : 0;
      const emiAmt = advance.finalEmiAmount ? parseFloat(decryptJson(advance.finalEmiAmount) || decrypt(advance.finalEmiAmount)) : approvedAmt;
      const recoveredAmt = advance.recoveredAmount ? parseFloat(decryptJson(advance.recoveredAmount) || decrypt(advance.recoveredAmount)) : 0;
      
      const remainingBalance = approvedAmt - recoveredAmt;
      // Deduct either the EMI amount or the remaining balance, whichever is smaller
      const toDeduct = Math.round(Math.min(emiAmt, remainingBalance));
      
      if (toDeduct > 0) {
        deductionsMap['Advance Deduction'] = (deductionsMap['Advance Deduction'] || 0) + toDeduct;
        empDeductions += toDeduct;

        const newRecoveredAmt = Math.round(recoveredAmt + toDeduct);
        const isNowSettled = newRecoveredAmt >= approvedAmt;

        // Update the Advance record
        await prisma.advanceSalary.update({
          where: { id: advance.id },
          data: {
            recoveredAmount: encrypt(String(newRecoveredAmt)),
            ...(isNowSettled ? {
              isSettled: true,
              settledAt: new Date()
            } : {})
          }
        });
      }
    }

    // 6. Travel Allowance
    const travelLogs = await prisma.travelLog.findMany({
      where: {
        employeeId: emp.id,
        workflowStatus: 'COMPLETED',
        date: { gte: startDate, lte: endDate }
      }
    });
    let totalKm = 0;
    for (const t of travelLogs) totalKm += (t.totalKm || 0);

    const perKmRate = resolveEmployeePerKmRate(emp);
    let travelCost = 0;
    if (totalKm > 0 && perKmRate > 0) {
      travelCost = Math.round(totalKm * perKmRate);
      // Intentionally NOT adding to earningsMap or empEarnings to decouple from fixed salary
    }

    // Upsert salary slip
    const slipMetadata = {
      salaryCalculationDays: standardSalaryCalculationDays,
      standardSalaryCalculationDays,
      overtimeDays,
      overtimeSalary,
      sundayAndHolidays: cal.sundayAndHolidays,
      actualPresentDays,
      workingDays: cal.workingDaysInMonth,
      totalDays: daysInMonth,
      lopDays,
      absentDays: lopDays,
      travelKm: Math.round(totalKm * 100) / 100,
      travelCost: Math.round(travelCost),
      assignedGross: baseNum,
      earnedGross: earnedGrossSalary
    };

    const safeEmpEarnings = Math.round(isNaN(empEarnings) ? 0 : empEarnings);
    const safeEmpDeductions = Math.round(isNaN(empDeductions) ? 0 : empDeductions);
    const safeEmpNet = Math.max(0, safeEmpEarnings - safeEmpDeductions);

    await prisma.salarySlip.upsert({
      where: { payrollRunId_employeeId: { payrollRunId: run.id, employeeId: assign.employeeId } },
      update: {
        earnings: JSON.stringify(earningsMap),
        deductions: JSON.stringify(deductionsMap),
        metadata: JSON.stringify(slipMetadata),
        grossSalary: safeEmpEarnings.toString(),
        totalDeductions: safeEmpDeductions.toString(),
        netSalary: safeEmpNet.toString(),
        lopDays,
        workingDays: cal.workingDaysInMonth,
        paidDays: standardSalaryCalculationDays,
      } as any,
      create: {
        tenantId,
        payrollRunId: run.id,
        employeeId: assign.employeeId,
        month: monthStr,
        earnings: JSON.stringify(earningsMap),
        deductions: JSON.stringify(deductionsMap),
        metadata: JSON.stringify(slipMetadata),
        grossSalary: safeEmpEarnings.toString(),
        totalDeductions: safeEmpDeductions.toString(),
        netSalary: safeEmpNet.toString(),
        lopDays,
        workingDays: cal.workingDaysInMonth,
        paidDays: standardSalaryCalculationDays,
      } as any
    });

    totalEarnings += safeEmpEarnings;
    totalDeductions += safeEmpDeductions;
  }

  // Finalize run
  const safeTotalEarnings = Math.round(isNaN(totalEarnings) ? 0 : totalEarnings);
  const safeTotalDeductions = Math.round(isNaN(totalDeductions) ? 0 : totalDeductions);
  const safeTotalNet = Math.max(0, safeTotalEarnings - safeTotalDeductions);

  run = await prisma.payrollRun.update({
    where: { id: run.id },
    data: {
      status: 'COMPLETED',
      processedAt: new Date(),
      totalEarnings: safeTotalEarnings.toString(),
      totalDeductions: safeTotalDeductions.toString(),
      totalNetPay: safeTotalNet.toString(),
      employeeCount: assignments.length
    }
  });

  return run;
}

export async function reversePayroll(tenantId: string, runId: string) {
  const run = await prisma.payrollRun.findUnique({
    where: { id: runId, tenantId },
    include: { salarySlips: true }
  });

  if (!run) {
    throw new Error('Payroll run not found.');
  }

  for (const slip of run.salarySlips) {
    let deductionsMap: Record<string, number> = {};
    try {
      // First try plain JSON parse, fallback to decryptJson
      deductionsMap = JSON.parse(slip.deductions);
    } catch (e) {
      try {
        deductionsMap = decryptJson(slip.deductions) || {};
      } catch (err) {}
    }

    const advanceDeduction = deductionsMap['Advance Deduction'] || 0;
    if (advanceDeduction > 0) {
      // Find advances for this employee that have recoveredAmount > 0
      const advances = await prisma.advanceSalary.findMany({
        where: { employeeId: slip.employeeId },
        orderBy: { createdAt: 'desc' } // Most recently settled/recovered first
      });

      let amountToReverse = advanceDeduction;
      for (const advance of advances) {
        if (amountToReverse <= 0) break;
        let recoveredSoFar = 0;
        try {
          recoveredSoFar = parseFloat(decryptJson(advance.recoveredAmount || '') || decrypt(advance.recoveredAmount || '') || '0');
        } catch (e) {
          recoveredSoFar = parseFloat(advance.recoveredAmount || '0');
        }
        
        if (recoveredSoFar > 0) {
          const toReverseFromThis = Math.min(amountToReverse, recoveredSoFar);
          recoveredSoFar -= toReverseFromThis;
          amountToReverse -= toReverseFromThis;

          await prisma.advanceSalary.update({
            where: { id: advance.id },
            data: {
              recoveredAmount: encrypt(recoveredSoFar.toString()),
              isSettled: false,
              settledAt: null
            }
          });
        }
      }
    }
  }

  // Delete all salary slips
  await prisma.salarySlip.deleteMany({
    where: { payrollRunId: run.id }
  });

  // Delete the run
  await prisma.payrollRun.delete({
    where: { id: run.id }
  });
}
