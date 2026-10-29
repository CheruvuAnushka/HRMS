import { PrismaClient } from '@prisma/client';

/**
 * Returns a UTC Date representing 00:00:00.000Z for the given date in IST (Asia/Kolkata).
 */
export function getISTDateMidnight(refDate?: Date): Date {
  const d = refDate ? new Date(refDate) : new Date();
  const istStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return new Date(`${istStr}T00:00:00.000Z`);
}

export interface EmployeeShiftContext {
  id: string;
  tenantId: string;
  primaryCompanyId?: string | null;
  officeId?: string | null;
  shiftAssignments?: Array<{
    endDate: Date | null;
    shift?: any;
    shiftId?: string;
  }>;
}

/**
 * Resolves the active shift for an employee using a robust 5-tier fallback hierarchy:
 * 1. Active ShiftAssignment (endDate: null, shift.isActive: true)
 * 2. Primary Company Default Shift (isDefault: true)
 * 3. Primary Company Any Active Shift (earliest created)
 * 4. Office Active Shift
 * 5. Tenant Default Shift (isDefault: true)
 * 6. Tenant Any Active Shift (fallback)
 */
export async function resolveEmployeeShift(
  prisma: any,
  employee: EmployeeShiftContext | null | undefined
): Promise<any | null> {
  if (!employee) return null;

  // 1. Check if an active shift assignment is already loaded on the employee object
  if (employee.shiftAssignments && employee.shiftAssignments.length > 0) {
    const activeAssignment = employee.shiftAssignments.find(
      (sa) => sa.endDate === null && sa.shift && sa.shift.isActive !== false
    );
    if (activeAssignment?.shift) {
      return activeAssignment.shift;
    }
  }

  // If not loaded on the object, query the database for active shift assignments
  const dbAssignment = await prisma.shiftAssignment.findFirst({
    where: {
      employeeId: employee.id,
      endDate: null,
      shift: { isActive: true },
    },
    orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
    include: { shift: true },
  });
  if (dbAssignment?.shift) {
    return dbAssignment.shift;
  }

  // 2. Fall back to Employee's Primary Company default or active shift
  if (employee.primaryCompanyId) {
    // 2a. Primary Company default shift
    const companyDefaultShift = await prisma.shift.findFirst({
      where: {
        tenantId: employee.tenantId,
        isActive: true,
        isDefault: true,
        companies: { some: { id: employee.primaryCompanyId } },
      },
    });
    if (companyDefaultShift) return companyDefaultShift;

    // 2b. Any active shift for this company
    const companyShift = await prisma.shift.findFirst({
      where: {
        tenantId: employee.tenantId,
        isActive: true,
        companies: { some: { id: employee.primaryCompanyId } },
      },
      orderBy: { createdAt: 'asc' },
    });
    if (companyShift) return companyShift;
  }

  // 3. Fall back to Office shift
  if (employee.officeId) {
    const officeShift = await prisma.shift.findFirst({
      where: {
        officeId: employee.officeId,
        isActive: true,
      },
    });
    if (officeShift) return officeShift;
  }

  // 4. Fall back to Tenant default shift
  const tenantDefaultShift = await prisma.shift.findFirst({
    where: {
      tenantId: employee.tenantId,
      isActive: true,
      isDefault: true,
    },
  });
  if (tenantDefaultShift) return tenantDefaultShift;

  // 5. Fall back to any active shift in the tenant
  return prisma.shift.findFirst({
    where: {
      tenantId: employee.tenantId,
      isActive: true,
    },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Calculates late arrival minutes in IST (Asia/Kolkata).
 * If check-in time exceeds shift start time + late threshold, returns minutes late from shift start.
 * Otherwise returns 0.
 */
export function calculateLateMinutes(
  checkInTime: Date | string | null | undefined,
  shift?: { startTime: string; lateThresholdMin?: number | null } | null
): number {
  if (!checkInTime || !shift?.startTime) return 0;

  const [shiftHr, shiftMin] = shift.startTime.split(':').map(Number);
  const shiftStartMinutes = shiftHr * 60 + shiftMin;
  const lateThresholdMin = shift.lateThresholdMin ?? 0;

  // Format check-in timestamp in IST
  const istTimeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(checkInTime));
  const [cHr, cMin] = istTimeStr.split(':').map(Number);
  const checkInMinutes = cHr * 60 + cMin;

  if (checkInMinutes > shiftStartMinutes + lateThresholdMin) {
    return checkInMinutes - shiftStartMinutes;
  }
  return 0;
}

/**
 * Calculates early departure minutes in IST (Asia/Kolkata).
 * If check-out time is earlier than shift end time - early exit threshold, returns minutes early.
 * Otherwise returns 0.
 */
export function calculateEarlyLeaveMinutes(
  checkOutTime: Date | string | null | undefined,
  shift?: { endTime: string; earlyExitThresholdMin?: number | null } | null
): number {
  if (!checkOutTime || !shift?.endTime) return 0;

  const [shiftHr, shiftMin] = shift.endTime.split(':').map(Number);
  const shiftEndMinutes = shiftHr * 60 + shiftMin;
  const earlyExitThresholdMin = shift.earlyExitThresholdMin ?? 0;

  // Format check-out timestamp in IST
  const istTimeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(checkOutTime));
  const [coHr, coMin] = istTimeStr.split(':').map(Number);
  const checkOutMinutes = coHr * 60 + coMin;

  if (checkOutMinutes < shiftEndMinutes - earlyExitThresholdMin) {
    return shiftEndMinutes - checkOutMinutes;
  }
  return 0;
}
