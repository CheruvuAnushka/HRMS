import prisma from '../config/database';
import cron from 'node-cron';

export const startAttendanceCron = () => {
  // Run daily at 11:59:59 PM IST
  cron.schedule('59 59 23 * * *', async () => {
    try {
      console.log('Running End of Day Attendance Cron Task...');
      const now = new Date();
      const istTime = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
      const todayStr = `${istTime.getFullYear()}-${String(istTime.getMonth() + 1).padStart(2, '0')}-${String(istTime.getDate()).padStart(2, '0')}`;
      const today = new Date(todayStr + "T00:00:00Z");

      // Get all active employees with their current shift
      const employees = await prisma.employee.findMany({
        where: { isActive: true },
        include: {
          shiftAssignments: {
            where: { endDate: null },
            orderBy: { startDate: 'desc' },
            take: 1,
            include: { shift: true }
          },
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

      // 2. Clean up abandoned sessions (checked in > 14 hours ago, never checked out)
      // This is now moved to an hourly cron below, but we can leave a safety net here or just remove it from EOD cron.
      
      console.log('EOD Attendance Cron completed successfully.');
    } catch (error) {
      console.error('Error during EOD Attendance Cron:', error);
    }
  }, { timezone: "Asia/Kolkata" });

  // Run abandoned session cleanup every hour
  cron.schedule('0 * * * *', async () => {
    try {
      console.log('Running Hourly Abandoned Session Cleanup...');
      const abandonedSessions = await prisma.attendance.findMany({
        where: {
          checkOutTime: null,
          checkInTime: { not: null },
        },
        include: {
          employee: { 
            include: { 
              shiftAssignments: {
            where: { endDate: null },
            orderBy: { startDate: 'desc' },
            take: 1,
            include: { shift: true }
          },
              tenant: { select: { settings: true } }
            } 
          }
        }
      });

      for (const session of abandonedSessions) {
        const assignment = session.employee?.shiftAssignments?.[0];
        let expectedHours = 9; // default 9 hours if no shift found
        
        if (assignment?.shift) {
          const startParts = assignment.shift.startTime.split(':').map(Number);
          const endParts = assignment.shift.endTime.split(':').map(Number);
          
          let startMin = startParts[0] * 60 + startParts[1];
          let endMin = endParts[0] * 60 + endParts[1];
          if (endMin < startMin) { // overnight shift
             endMin += 24 * 60;
          }
          expectedHours = (endMin - startMin) / 60;
        }

        const maxAllowedHours = expectedHours + 2; // 2 hours grace period before auto-checkout
        const sessionActiveHours = (Date.now() - session.checkInTime!.getTime()) / (1000 * 60 * 60);

        if (sessionActiveHours > maxAllowedHours) {
          const calculatedCheckOutTime = new Date(session.checkInTime!.getTime() + expectedHours * 60 * 60 * 1000);
          
          const settings = (session.employee?.tenant?.settings || {}) as any;
          const FULL_DAY_HOURS = settings.fullDayHours || 7;
          const HALF_DAY_HOURS = settings.halfDayHours || 4;

          let newStatus = 'ABSENT';
          if (expectedHours >= FULL_DAY_HOURS) {
            newStatus = 'PRESENT';
          } else if (expectedHours >= HALF_DAY_HOURS) {
            newStatus = 'HALF_DAY';
          }

          await prisma.attendance.update({
            where: { id: session.id },
            data: {
               status: newStatus as any,
               checkOutTime: calculatedCheckOutTime,
               workingHours: expectedHours,
               totalTimerSec: expectedHours * 3600,
               remarks: ((session.remarks ? session.remarks + ' ' : '') + 'System Auto-checkout due to missing manual checkout.').trim(),
               isManual: true 
            }
          });

          // Ensure underlying active session is closed
          await prisma.attendanceSession.updateMany({
             where: { attendanceId: session.id, checkOutTime: null },
             data: { checkOutTime: calculatedCheckOutTime, checkOutRemarks: 'System Auto-checkout' }
          });
          console.log(`Auto-checked out employee ${session.employeeId} for date ${session.date.toISOString().split('T')[0]}`);
        }
      }
      
      console.log('Hourly Abandoned Session Cleanup completed successfully.');
    } catch (error) {
      console.error('Error during Hourly Abandoned Session Cleanup:', error);
    }
  });
};
