import prisma from '../config/database';
import cron from 'node-cron';

export const startAttendanceCron = () => {
  // Run daily at 11:59:59 PM
  cron.schedule('59 59 23 * * *', async () => {
    try {
      console.log('Running End of Day Attendance Cron Task...');
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Get all active employees with their current shift
      const employees = await prisma.employee.findMany({
        where: { isActive: true },
        include: {
          shiftAssignments: { include: { shift: true } },
          attendances: { where: { date: today } }
        }
      });

      for (const employee of employees) {
        const assignment = employee.shiftAssignments[0];
        if (!assignment || !assignment.shift) continue; // Skip if no shift

        const shift = assignment.shift;
        const [startHr, startMin] = shift.startTime.split(':').map(Number);
        const [endHr, endMin] = shift.endTime.split(':').map(Number);
        
        const shiftStart = new Date(today);
        shiftStart.setHours(startHr, startMin, 0, 0);

        const shiftEnd = new Date(today);
        shiftEnd.setHours(endHr, endMin, 0, 0);

        const attendance = employee.attendances[0];

        // 1. Missing Check-in -> Absent
        if (!attendance || !attendance.checkInTime) {
          // No attendance initialized or check-in missing
          await prisma.attendance.upsert({
            where: { employeeId_date: { employeeId: employee.id, date: today } },
            create: {
              tenantId: employee.tenantId,
              employeeId: employee.id,
              date: today,
              status: 'ABSENT',
              remarks: 'Auto-marked: Missing Check-in'
            },
            update: {
              status: 'ABSENT',
              remarks: 'Auto-marked: Missing Check-in'
            }
          });
          continue;
        }

        let newStatus = attendance.status;
        let remarks = attendance.remarks || '';
        let missingOut = false;

        // 2. First check-in AFTER shift starts -> Half Day
        if (attendance.checkInTime > shiftStart) {
          newStatus = 'HALF_DAY';
          remarks += ' Check-in late. ';
        }

        // 3. Missing checkout or Auto checkout
        if (!attendance.checkOutTime) {
          // Force checkout at 2 hrs post shift
          missingOut = true;
          const twoHrsPostShift = new Date(shiftEnd.getTime() + 2 * 60 * 60 * 1000);
          
          await prisma.attendance.update({
            where: { id: attendance.id },
            data: {
               status: 'ABSENT',
               checkOutTime: twoHrsPostShift,
               remarks: remarks + ' Auto-checkout. Absent due to missing checkout.',
               isManual: true // flag as auto/manual action
            }
          });
          continue;
        }

        // 4. Last checkout BEFORE shift ends -> Half day
        if (!missingOut && attendance.checkOutTime < shiftEnd) {
           newStatus = 'HALF_DAY';
           remarks += ' Early checkout. ';
        }

        // Apply half day if flagged
        if (newStatus === 'HALF_DAY' && attendance.status !== 'HALF_DAY' && attendance.status !== 'ABSENT') {
           await prisma.attendance.update({
             where: { id: attendance.id },
             data: { status: 'HALF_DAY', remarks }
           });
        }
      }
      console.log('EOD Attendance Cron completed successfully.');
    } catch (error) {
      console.error('Error during EOD Attendance Cron:', error);
    }
  });
};
