/**
 * Seed script for dummy attendance data.
 * Run: npx tsx prisma/seed-attendance.ts
 */
import { PrismaClient, AttendanceStatus } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding attendance data...');

  // Get tenant
  const tenant = await prisma.tenant.findFirst({ where: { domain: 'mksolar.local' } });
  if (!tenant) { console.error('No tenant found!'); return; }

  // Get all active employees
  const employees = await prisma.employee.findMany({
    where: { tenantId: tenant.id, isActive: true },
    select: { id: true, firstName: true, lastName: true },
  });

  if (employees.length === 0) { console.error('No employees found!'); return; }
  console.log(`  Found ${employees.length} employees`);

  const today = new Date();
  const statuses: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE'];

  // Generate attendance for the past 30 days
  for (let dayOffset = 1; dayOffset <= 30; dayOffset++) {
    const date = new Date(today);
    date.setDate(date.getDate() - dayOffset);
    date.setHours(0, 0, 0, 0);

    const dayOfWeek = date.getDay(); // 0=Sun, 6=Sat
    if (dayOfWeek === 0) continue; // Skip Sundays

    for (const emp of employees) {
      // Skip randomly to make data realistic (80% present, 5% absent, 5% half day, 5% leave, 5% skip)
      const rand = Math.random();
      let status: AttendanceStatus;
      if (rand < 0.75) status = 'PRESENT';
      else if (rand < 0.85) status = 'HALF_DAY';
      else if (rand < 0.92) status = 'ABSENT';
      else if (rand < 0.97) status = 'ON_LEAVE';
      else continue; // Skip (no record)

      // Generate check-in/check-out times
      const checkInHour = 8 + Math.floor(Math.random() * 2); // 8-9 AM
      const checkInMin = Math.floor(Math.random() * 60);
      const checkIn = new Date(date);
      checkIn.setHours(checkInHour, checkInMin, 0, 0);

      let checkOut: Date | null = null;
      let workingHours: number | null = null;
      let totalTimerSec: number | null = null;

      if (status === 'PRESENT') {
        const checkOutHour = 17 + Math.floor(Math.random() * 2); // 5-6 PM
        const checkOutMin = Math.floor(Math.random() * 60);
        checkOut = new Date(date);
        checkOut.setHours(checkOutHour, checkOutMin, 0, 0);
        totalTimerSec = Math.floor((checkOut.getTime() - checkIn.getTime()) / 1000);
        workingHours = Math.round((totalTimerSec / 3600) * 100) / 100;
      } else if (status === 'HALF_DAY') {
        const checkOutHour = 13 + Math.floor(Math.random() * 1);
        const checkOutMin = Math.floor(Math.random() * 60);
        checkOut = new Date(date);
        checkOut.setHours(checkOutHour, checkOutMin, 0, 0);
        totalTimerSec = Math.floor((checkOut.getTime() - checkIn.getTime()) / 1000);
        workingHours = Math.round((totalTimerSec / 3600) * 100) / 100;
      }

      try {
        await prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: emp.id, date } },
          create: {
            tenantId: tenant.id,
            employeeId: emp.id,
            date,
            status,
            checkInTime: status !== 'ABSENT' && status !== 'ON_LEAVE' ? checkIn : null,
            checkOutTime: checkOut,
            workingHours,
            totalTimerSec: totalTimerSec || 0,
            lateMinutes: checkInHour >= 10 ? (checkInHour - 9) * 60 + checkInMin : null,
          },
          update: {},
        });
      } catch {
        // Skip duplicate errors
      }
    }
  }

  // Create some attendance requests
  const requestTypes = ['CORRECTION', 'REGULARIZATION', 'WORK_FROM_HOME'];
  const workflowStatuses = ['SUBMITTED', 'MANAGER_APPROVED', 'HR_APPROVED', 'REJECTED'];

  for (const emp of employees) {
    const numRequests = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < numRequests; i++) {
      const dayOffset = 1 + Math.floor(Math.random() * 20);
      const date = new Date(today);
      date.setDate(date.getDate() - dayOffset);
      date.setHours(0, 0, 0, 0);

      const reqType = requestTypes[Math.floor(Math.random() * requestTypes.length)];
      const wfStatus = workflowStatuses[Math.floor(Math.random() * workflowStatuses.length)];

      const checkIn = new Date(date);
      checkIn.setHours(9, 0, 0, 0);
      const checkOut = new Date(date);
      checkOut.setHours(18, 0, 0, 0);

      try {
        await prisma.attendanceRequest.create({
          data: {
            tenantId: tenant.id,
            employeeId: emp.id,
            date,
            requestType: reqType,
            requestedStatus: 'PRESENT',
            checkInTime: checkIn,
            checkOutTime: checkOut,
            reason: reqType === 'CORRECTION' ? 'Forgot to check out'
              : reqType === 'REGULARIZATION' ? 'Was on client visit, forgot to mark attendance'
              : 'Working from home due to personal reason',
            workflowStatus: wfStatus as any,
          },
        });
      } catch {
        // Skip errors
      }
    }
  }

  console.log('  ✅ Attendance records created for 30 days');
  console.log('  ✅ Attendance requests created');
  console.log('🎉 Done!');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
