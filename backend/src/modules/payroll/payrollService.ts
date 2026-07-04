import prisma from '../../config/database';

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function isWeekend(date: Date) {
  const day = date.getDay();
  return day === 0 || day === 6; // Sunday or Saturday
}

export async function processPayrollForMonth(tenantId: string, monthStr: string, processedBy: string) {
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = parseInt(yearStr);
  const month = parseInt(monthNumStr);
  const daysInMonth = getDaysInMonth(year, month);
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month - 1, daysInMonth);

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
    include: { salaryStructure: true, employee: true }
  });

  let totalEarnings = 0;
  let totalDeductions = 0;

  for (const assign of assignments) {
    const emp = assign.employee;
    const baseNum = parseFloat(assign.baseSalary);
    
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
      // iterate from startDate to endDate
      let current = new Date(l.startDate);
      while (current <= l.endDate) {
        if (current >= startDate && current <= endDate) {
          const dateStr = current.toISOString().split('T')[0];
          leaveDaysMap.set(dateStr, { isPaid: l.leaveType.isPaid, unit: l.leaveUnit });
        }
        current.setDate(current.getDate() + 1);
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

    // 4. Calculate LOP
    let lopDays = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month - 1, d);
      const dateStr = dateObj.toISOString().split('T')[0];

      if (isWeekend(dateObj)) continue;
      if (holidayDates.has(dateStr)) continue;

      const leave = leaveDaysMap.get(dateStr);
      if (leave) {
        if (!leave.isPaid) {
          lopDays += (leave.unit === 'FULL_DAY' ? 1 : 0.5);
        }
        continue; // Handled by leave
      }

      const attStatus = attendanceMap.get(dateStr);
      if (attStatus === 'PRESENT') {
        // all good
      } else if (attStatus === 'HALF_DAY') {
        lopDays += 0.5;
      } else {
        // ABSENT or no record
        lopDays += 1;
      }
    }

    // Deduct LOP from Base linearly based on working days (or calendar days)
    // As per usual payroll, LOP is deducted from the Monthly Gross.
    // LOP Amount = (Base Salary / Total Calendar Days) * LOP Days
    const lopDeductionAmount = (baseNum / daysInMonth) * lopDays;
    const adjustedBaseNum = baseNum - lopDeductionAmount;

    // 5. Apply Allowances/Deductions
    const struct = assign.salaryStructure;
    let componentsList = struct.components as any[];
    if (!Array.isArray(componentsList)) {
      componentsList = [
        ...(struct.components as any).earnings?.map((c: any) => ({ ...c, type: 'earning' })) || [],
        ...(struct.components as any).deductions?.map((c: any) => ({ ...c, type: 'deduction' })) || []
      ];
    }

    const earningsMap: Record<string, number> = {};
    const deductionsMap: Record<string, number> = {};
    let empEarnings = 0;
    let empDeductions = 0;

    for (const comp of componentsList) {
      let amount = 0;
      if (comp.calcType === 'percentage') {
        amount = (adjustedBaseNum * parseFloat(comp.value)) / 100;
      } else if (comp.calcType === 'fixed') {
        amount = parseFloat(comp.value);
      } else if (comp.calcType === 'conditional_percentage') {
        if (adjustedBaseNum <= comp.conditionThreshold) {
          amount = (adjustedBaseNum * parseFloat(comp.value)) / 100;
        }
      }

      if (comp.type === 'earning') {
        earningsMap[comp.name] = amount;
        empEarnings += amount;
      } else {
        deductionsMap[comp.name] = amount;
        empDeductions += amount;
      }
    }

    // Log LOP Deduction
    if (lopDays > 0) {
      deductionsMap['Loss of Pay (LOP)'] = lopDeductionAmount;
      empDeductions += lopDeductionAmount;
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

    const perKmRate = emp.perKmRate ? parseFloat(emp.perKmRate.toString()) : 0;
    if (totalKm > 0 && perKmRate > 0) {
      const travelAllowance = totalKm * perKmRate;
      earningsMap['Travel Allowance'] = travelAllowance;
      empEarnings += travelAllowance;
    }

    // Upsert salary slip
    await prisma.salarySlip.upsert({
      where: { payrollRunId_employeeId: { payrollRunId: run.id, employeeId: assign.employeeId } },
      update: {
        earnings: JSON.stringify(earningsMap),
        deductions: JSON.stringify(deductionsMap),
        grossSalary: empEarnings.toFixed(2),
        totalDeductions: empDeductions.toFixed(2),
        netSalary: (empEarnings - empDeductions).toFixed(2),
      },
      create: {
        tenantId,
        payrollRunId: run.id,
        employeeId: assign.employeeId,
        month: monthStr,
        earnings: JSON.stringify(earningsMap),
        deductions: JSON.stringify(deductionsMap),
        grossSalary: empEarnings.toFixed(2),
        totalDeductions: empDeductions.toFixed(2),
        netSalary: (empEarnings - empDeductions).toFixed(2),
      }
    });

    totalEarnings += empEarnings;
    totalDeductions += empDeductions;
  }

  // Finalize run
  run = await prisma.payrollRun.update({
    where: { id: run.id },
    data: {
      status: 'COMPLETED',
      processedAt: new Date(),
      totalEarnings: totalEarnings.toFixed(2),
      totalDeductions: totalDeductions.toFixed(2),
      totalNetPay: (totalEarnings - totalDeductions).toFixed(2),
      employeeCount: assignments.length
    }
  });

  return run;
}
