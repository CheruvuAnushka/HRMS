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
        const todaySession = employee.attendances.find(a => a.date.getTime() === today.getTime());

        // 1. Missing Check-in -> Absent
        if (!todaySession || !todaySession.checkInTime) {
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
        }
      }

      // 2. Clean up abandoned sessions (checked in > 24 hours ago, never checked out)
      const abandonedCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const abandonedSessions = await prisma.attendance.findMany({
        where: {
          checkOutTime: null,
          checkInTime: { lt: abandonedCutoff },
        }
      });

      for (const session of abandonedSessions) {
        await prisma.attendance.update({
          where: { id: session.id },
          data: {
             status: 'ABSENT',
             checkOutTime: new Date(session.checkInTime!.getTime() + 10 * 60 * 60 * 1000), // Force close 10 hours later
             remarks: (session.remarks || '') + ' Auto-checkout. Abandoned session.',
             isManual: true 
          }
        });
      }
      
      console.log('EOD Attendance Cron completed successfully.');
    } catch (error) {
      console.error('Error during EOD Attendance Cron:', error);
    }
  });
};
