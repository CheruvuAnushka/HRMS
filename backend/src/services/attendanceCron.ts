import prisma from '../config/database';
import cron from 'node-cron';

export const startAttendanceCron = () => {
  // Run daily at 11:59:59 PM
  cron.schedule('59 59 23 * * *', async () => {
    try {
      console.log('Running End of Day Attendance Cron Task...');
      const now = new Date();
      const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

      // Get all active employees with their current shift
      const employees = await prisma.employee.findMany({
        where: { isActive: true },
        include: {
          shiftAssignments: { include: { shift: true } },
          attendances: { where: { date: today } },
          leaveApplications: {
            where: {
              workflowStatus: { in: ['HR_APPROVED', 'COMPLETED'] },
              startDate: { lte: today },
              endDate: { gte: today },
              leaveType: { isCompOff: false }
            }
          }
        }
      });

      for (const employee of employees) {
        const todaySession = employee.attendances.find(a => a.date.getTime() === today.getTime());

        const isOnLeave = employee.leaveApplications.length > 0;

        // 1. Missing Check-in -> Absent or On Leave
        if (!todaySession || !todaySession.checkInTime) {
          const status = isOnLeave ? 'ON_LEAVE' : 'ABSENT';
          const remarks = isOnLeave ? 'Auto-marked: On Leave' : 'Auto-marked: Missing Check-in';

          await prisma.attendance.upsert({
            where: { employeeId_date: { employeeId: employee.id, date: today } },
            create: {
              tenantId: employee.tenantId,
              employeeId: employee.id,
              date: today,
              status: status,
              remarks: remarks
            },
            update: {
              status: status,
              remarks: remarks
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
