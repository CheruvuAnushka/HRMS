const fs = require('fs');
const file = 'src/modules/attendance/attendance.routes.ts';
let code = fs.readFileSync(file, 'utf8');

const regex = /const updatedRequest = await prisma\.attendanceRequest\.update\(\{[\s\S]*?\}\);\n\n  \/\/ Automatically update Attendance record if approved\n  if \(status === 'HR_APPROVED' \|\| status === 'RM_APPROVED'\) \{[\s\S]*?sendSuccess\(res, updatedRequest\);\n\}\);/m;

const replacement = `const { updatedRequest } = await prisma.$transaction(async (tx) => {
    const updated = await tx.attendanceRequest.update({
      where: { id: req.params.id },
      data,
      include: { employee: { select: { id: true, firstName: true, lastName: true } } },
    });

    if (status === 'HR_APPROVED' || status === 'RM_APPROVED') {
      const existingAtt = await tx.attendance.findUnique({
         where: { employeeId_date: { employeeId: updated.employeeId, date: updated.date } }
      });
      
      const checkIn = updated.checkInTime || existingAtt?.checkInTime;
      const checkOut = updated.checkOutTime || existingAtt?.checkOutTime;
      
      let finalStatus = updated.requestedStatus || 'PRESENT';
      let workingHours = 0;
      let lateMinutes = 0;
      let earlyLeaveMin = 0;

      if (checkIn && checkOut) {
        const sessionSeconds = Math.floor((checkOut.getTime() - checkIn.getTime()) / 1000);
        workingHours = sessionSeconds / 3600;
        
        const tenant = await tx.tenant.findUnique({ where: { id: req.user!.tenantId }, select: { settings: true } });
        const settings = (tenant?.settings || {}) as any;
        const FULL_DAY_HOURS = settings.fullDayHours || 7;
        const HALF_DAY_HOURS = settings.halfDayHours || 4;

        if (workingHours >= FULL_DAY_HOURS) finalStatus = 'PRESENT';
        else if (workingHours >= HALF_DAY_HOURS) finalStatus = 'HALF_DAY';
        else finalStatus = 'ABSENT';

        const emp = await tx.employee.findUnique({
          where: { id: updated.employeeId },
          include: { shiftAssignments: { include: { shift: true } } }
        });
        const shift = emp?.shiftAssignments[0]?.shift;
        
        if (shift) {
          const [sHr, sMin] = shift.startTime.split(':').map(Number);
          const shiftStart = new Date(updated.date);
          shiftStart.setHours(sHr, sMin, 0, 0);
          
          const lateThresholdMin = shift.lateThresholdMin || 0;
          if (checkIn > new Date(shiftStart.getTime() + lateThresholdMin * 60000)) {
             lateMinutes = Math.floor((checkIn.getTime() - shiftStart.getTime()) / 60000);
          }
          
          const [eHr, eMin] = shift.endTime.split(':').map(Number);
          const shiftEnd = new Date(updated.date);
          shiftEnd.setHours(eHr, eMin, 0, 0);
          
          if (checkOut < shiftEnd) {
             earlyLeaveMin = Math.floor((shiftEnd.getTime() - checkOut.getTime()) / 60000);
          }
        }
      }

      const remarksMsg = \`Auto-updated via approved request: \${updated.requestType}\`;

      const updateData: any = {
        isManual: true,
        remarks: remarksMsg,
        status: finalStatus as any,
        workingHours: Math.round(workingHours * 100) / 100,
      };
      if (lateMinutes > 0) updateData.lateMinutes = lateMinutes;
      if (earlyLeaveMin > 0) updateData.earlyLeaveMin = earlyLeaveMin;
      if (checkIn) updateData.checkInTime = checkIn;
      if (checkOut) updateData.checkOutTime = checkOut;

      const createData = {
        tenantId: updated.tenantId,
        employeeId: updated.employeeId,
        date: updated.date,
        status: finalStatus as any,
        checkInTime: checkIn,
        checkOutTime: checkOut,
        workingHours: Math.round(workingHours * 100) / 100,
        lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
        earlyLeaveMin: earlyLeaveMin > 0 ? earlyLeaveMin : undefined,
        isManual: true,
        remarks: remarksMsg,
      };

      await tx.attendance.upsert({
        where: { 
          employeeId_date: { 
            employeeId: updated.employeeId, 
            date: updated.date 
          } 
        },
        create: createData,
        update: updateData,
      });

      if (updated.requestType === 'COMPENSATORY_OFF') {
        const compOffType = await tx.leaveType.findFirst({
          where: { tenantId: updated.tenantId, isCompOff: true }
        });
        
        if (compOffType) {
          const currentYear = new Date().getFullYear();
          await tx.leaveAllocation.upsert({
            where: {
              employeeId_leaveTypeId_year: {
                employeeId: updated.employeeId,
                leaveTypeId: compOffType.id,
                year: currentYear
              }
            },
            update: {
              allocated: { increment: 1 },
              balance: { increment: 1 }
            },
            create: {
              tenantId: updated.tenantId,
              employeeId: updated.employeeId,
              leaveTypeId: compOffType.id,
              year: currentYear,
              allocated: 1,
              balance: 1
            }
          });
        }
      }
    }

    return { updatedRequest: updated };
  });

  sendSuccess(res, updatedRequest);
});`;

if (regex.test(code)) {
    code = code.replace(regex, replacement);
    fs.writeFileSync(file, code);
    console.log('Success');
} else {
    console.log('Failed to match attendance');
}
