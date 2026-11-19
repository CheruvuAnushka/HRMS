import prisma from '../../config/database';
import { NotFoundError, ConflictError } from '../../utils/errors';
import { PaginationParams } from '../../utils/pagination';
import { EmployeeStatus } from '@prisma/client';
import { getISTDateMidnight, calculateLateMinutes, calculateEarlyLeaveMinutes } from '../attendance/shift.utils';

const employeeIncludes = {
  office: { select: { id: true, name: true, companyId: true, company: { select: { id: true, name: true } } } },
  department: { select: { id: true, name: true } },
  designation: { select: { id: true, name: true } },
  reportingManager: { select: { id: true, firstName: true, lastName: true, employeeCode: true, status: true, isActive: true } },
  employeeCompanies: { select: { companyId: true, isPrimary: true } },
};

export const employeeService = {
  async create(tenantId: string, data: any) {
    const { shiftId, roleId, ...employeeData } = data;

    try {
      const employee = await prisma.employee.create({
        data: {
        tenantId,
        ...employeeData,
        joiningDate: employeeData.joiningDate ? new Date(employeeData.joiningDate) : undefined,
        dateOfBirth: employeeData.dateOfBirth ? new Date(employeeData.dateOfBirth) : undefined,
      },
      include: employeeIncludes,
    });

    // If primaryCompanyId, create EmployeeCompany junction
    if (employeeData.primaryCompanyId) {
      await prisma.employeeCompany.create({
        data: {
          employeeId: employee.id,
          companyId: employeeData.primaryCompanyId,
          isPrimary: true,
        },
      });
    }

    // Assign shift if provided, or fall back to company default/active shift
    let effectiveShiftId = shiftId;
    if (!effectiveShiftId && employeeData.primaryCompanyId) {
      const companyDefaultShift = await prisma.shift.findFirst({
        where: {
          tenantId,
          isActive: true,
          companies: { some: { id: employeeData.primaryCompanyId } },
          isDefault: true,
        },
      });
      if (companyDefaultShift) {
        effectiveShiftId = companyDefaultShift.id;
      } else {
        const anyCompanyShift = await prisma.shift.findFirst({
          where: {
            tenantId,
            isActive: true,
            companies: { some: { id: employeeData.primaryCompanyId } },
          },
          orderBy: { createdAt: 'asc' },
        });
        if (anyCompanyShift) effectiveShiftId = anyCompanyShift.id;
      }
    }

    if (effectiveShiftId) {
       await prisma.shiftAssignment.create({
         data: {
           employeeId: employee.id,
           shiftId: effectiveShiftId,
           startDate: new Date(),
         }
       });
    }

    // Create initial history record
    await prisma.employeeHistory.create({
      data: {
        employeeId: employee.id,
        fieldChanged: 'CREATED',
        newValue: JSON.stringify({ status: 'ACTIVE' }),
        effectiveDate: new Date(),
      },
    });

    if (roleId && employeeData.userId) {
      await prisma.userRole.create({
        data: {
          userId: employeeData.userId,
          roleId: roleId,
          companyId: employeeData.primaryCompanyId || null,
          officeId: employeeData.officeId || null,
        }
      });
    }

    return employee;
  } catch (error: any) {
    if (error.code === 'P2002') {
      const target = error.meta?.target || [];
      if (target.includes('userId')) {
        throw new ConflictError('This user account is already linked to an employee profile.');
      }
      if (target.includes('employeeCode')) {
        throw new ConflictError('This Employee Code is already in use.');
      }
      if (target.includes('email')) {
        throw new ConflictError('This Email is already in use by another employee.');
      }
      throw new ConflictError('A record with these details already exists.');
    }
    throw error;
  }
  },

  async getAll(
    tenantId: string,
    pagination: PaginationParams,
    filters: {
      search?: string;
      companyId?: string;
      officeId?: string;
      departmentId?: string;
      status?: EmployeeStatus;
      currentUserId?: string;
      isSuperHR?: boolean;
      hasEmployeeView?: boolean;
      scopedCompanyIds?: string[];
      scopedOfficeIds?: string[];
    }
  ) {
    const where: any = { tenantId };
    if (filters.status === 'EXITED') {
      where.status = 'EXITED';
    } else {
      where.isActive = true;
    }

    if (filters.search) {
      where.OR = [
        { firstName: { contains: filters.search, mode: 'insensitive' } },
        { lastName: { contains: filters.search, mode: 'insensitive' } },
        { employeeCode: { contains: filters.search, mode: 'insensitive' } },
        { email: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    if (filters.companyId) where.primaryCompanyId = filters.companyId;
    if (filters.officeId) where.officeId = filters.officeId;
    if (filters.departmentId) where.departmentId = filters.departmentId;
    if (filters.status) where.status = filters.status;

    // RBAC Security Fencing
    const isSuperOrTenant = Boolean(filters.isSuperHR);
    const canView = Boolean(filters.hasEmployeeView || isSuperOrTenant);

    if (canView) {
      // User has administrative or explicit employee:view permission.
      // If not tenant-wide, constrain by their scoped company/office if not explicitly filtered.
      if (!isSuperOrTenant) {
        if (filters.scopedCompanyIds && filters.scopedCompanyIds.length > 0 && !filters.companyId) {
          where.primaryCompanyId = { in: filters.scopedCompanyIds };
        }
        if (filters.scopedOfficeIds && filters.scopedOfficeIds.length > 0 && !filters.officeId) {
          where.officeId = { in: filters.scopedOfficeIds };
        }
      }
    } else if (filters.currentUserId) {
      // Standard employee / line-worker without employee:view permission:
      // Can only see themselves and their direct reportees.
      const currentUserEmployee = await prisma.employee.findUnique({
        where: { userId: filters.currentUserId },
        select: { id: true }
      });
      if (currentUserEmployee) {
        if (where.OR) {
          where.AND = [
            { OR: where.OR },
            { OR: [{ id: currentUserEmployee.id }, { reportingManagerId: currentUserEmployee.id }] }
          ];
          delete where.OR;
        } else {
          where.OR = [
            { id: currentUserEmployee.id },
            { reportingManagerId: currentUserEmployee.id }
          ];
        }
      } else {
        // Non-administrative user without an employee profile has no employee data to view
        where.id = 'NO_ACCESS';
      }
    }

    const currentYear = new Date().getFullYear();
    const [data, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
        include: {
          ...employeeIncludes,
          monthlyRatingsReceived: {
            where: { year: currentYear },
            select: { averageScore: true }
          }
        },
      }),
      prisma.employee.count({ where }),
    ]);

    const formattedData = data.map((emp: any) => {
      const ratings = emp.monthlyRatingsReceived || [];
      const avg =
        ratings.length > 0
          ? Math.round((ratings.reduce((sum: number, r: any) => sum + r.averageScore, 0) / ratings.length) * 10) / 10
          : null;
      return {
        ...emp,
        annualRating: avg,
        monthsRated: ratings.length,
      };
    });

    return { data: formattedData, total };
  },

  async getById(tenantId: string, id: string) {
    const employee = await prisma.employee.findFirst({
      where: { id, tenantId },
      include: {
        ...employeeIncludes,
        directReports: { select: { id: true, firstName: true, lastName: true, employeeCode: true, designationId: true, status: true, isActive: true } },
        employeeCompanies: { include: { company: { select: { id: true, name: true } } } },
        user: { select: { id: true, email: true } },
        holidayGroup: { select: { id: true, name: true } },
        shiftAssignments: {
          where: { endDate: null },
          orderBy: { startDate: 'desc' },
          take: 1,
          select: { id: true, shiftId: true, startDate: true, shift: { select: { id: true, name: true, startTime: true, endTime: true } } },
        },
      },
    });
    if (!employee) throw new NotFoundError('Employee');
    return employee;
  },

  async update(tenantId: string, id: string, data: any, changedBy?: string) {
    const { shiftId, roleId, ...validData } = data;
    const existing = await this.getById(tenantId, id);

    // Check for reporting hierarchy cycles
    if (validData.reportingManagerId && validData.reportingManagerId !== existing.reportingManagerId) {
      if (validData.reportingManagerId === id) {
        throw new Error('Employee cannot report to themselves.');
      }
      let currentManagerId: string | null = validData.reportingManagerId;
      while (currentManagerId) {
        if (currentManagerId === id) {
          throw new Error('Circular reporting hierarchy detected. This would create a loop in the organization chart.');
        }
        const manager = await prisma.employee.findUnique({
          where: { id: currentManagerId },
          select: { reportingManagerId: true }
        });
        if (!manager) break;
        currentManagerId = manager.reportingManagerId;
      }
    }

    // Track changes for history
    const changes: Array<{ field: string; oldValue: any; newValue: any }> = [];
    for (const [key, value] of Object.entries(validData)) {
      if ((existing as any)[key] !== value && value !== undefined) {
        changes.push({ field: key, oldValue: (existing as any)[key], newValue: value });
      }
    }

    let updated;
    try {
      updated = await prisma.employee.update({
        where: { id },
        data: {
          ...validData,
          joiningDate: validData.joiningDate ? new Date(validData.joiningDate) : undefined,
          dateOfBirth: validData.dateOfBirth ? new Date(validData.dateOfBirth) : undefined,
        },
        include: employeeIncludes,
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        const target = error.meta?.target || [];
        if (target.includes('userId')) throw new ConflictError('This user account is already linked to an employee profile.');
        if (target.includes('employeeCode')) throw new ConflictError('This Employee Code is already in use.');
        if (target.includes('email')) throw new ConflictError('This Email is already in use by another employee.');
        throw new ConflictError('A record with these details already exists.');
      }
      throw error;
    }

    // Handle shift assignment update
    if (shiftId) {
      // Find the current active shift assignment (no endDate = currently active)
      const currentShiftAssignment = await prisma.shiftAssignment.findFirst({
        where: { employeeId: id, endDate: null },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      });

      const currentShiftId = currentShiftAssignment?.shiftId;

      // Only update if the shift has actually changed
      if (currentShiftId !== shiftId) {
        // End ALL previous active shift assignments for this employee
        await prisma.shiftAssignment.updateMany({
          where: { employeeId: id, endDate: null },
          data: { endDate: new Date() },
        });

        // Create the new shift assignment
        await prisma.shiftAssignment.create({
          data: {
            employeeId: id,
            shiftId,
            startDate: new Date(),
          },
        });

        // Record shift change in history
        await prisma.employeeHistory.create({
          data: {
            employeeId: id,
            fieldChanged: 'shiftId',
            oldValue: currentShiftId || '',
            newValue: shiftId,
            changedBy,
          },
        });
      }

      // Automatically recalculate today's attendance if employee checked in today
      try {
        const today = getISTDateMidnight();
        const todayAtt = await prisma.attendance.findUnique({
          where: { employeeId_date: { employeeId: id, date: today } },
        });

        if (todayAtt && todayAtt.checkInTime && !todayAtt.isManual) {
          const newShift = await prisma.shift.findUnique({ where: { id: shiftId } });
          if (newShift) {
            const newLateMinutes = calculateLateMinutes(todayAtt.checkInTime, newShift);
            const newEarlyLeaveMin = todayAtt.checkOutTime
              ? calculateEarlyLeaveMinutes(todayAtt.checkOutTime, newShift)
              : (todayAtt.earlyLeaveMin || 0);

            await prisma.attendance.update({
              where: { id: todayAtt.id },
              data: {
                lateMinutes: newLateMinutes,
                earlyLeaveMin: newEarlyLeaveMin > 0 ? newEarlyLeaveMin : null,
              },
            });
          }
        }
      } catch (attRecalcErr) {
        console.error('Error auto-recalculating today attendance upon shift change:', attRecalcErr);
      }
    }

    // Handle EmployeeCompany junction sync when primaryCompanyId changes
    if (validData.primaryCompanyId && validData.primaryCompanyId !== existing.primaryCompanyId) {
      // End old primary company assignment
      if (existing.primaryCompanyId) {
        await prisma.employeeCompany.updateMany({
          where: { employeeId: id, companyId: existing.primaryCompanyId },
          data: { isPrimary: false, endDate: new Date() },
        });
      }
      // Upsert new primary company assignment
      await prisma.employeeCompany.upsert({
        where: { employeeId_companyId: { employeeId: id, companyId: validData.primaryCompanyId } },
        create: { employeeId: id, companyId: validData.primaryCompanyId, isPrimary: true },
        update: { isPrimary: true, endDate: null },
      });
    }

    // Record in history
    for (const change of changes) {
      await prisma.employeeHistory.create({
        data: {
          employeeId: id,
          fieldChanged: change.field,
          oldValue: String(change.oldValue ?? ''),
          newValue: String(change.newValue ?? ''),
          changedBy,
        },
      });
    }

    if (roleId && validData.userId) {
      await prisma.userRole.upsert({
        where: {
          userId_roleId_companyId_officeId: {
            userId: validData.userId,
            roleId: roleId,
            companyId: validData.primaryCompanyId || existing.primaryCompanyId || '',
            officeId: validData.officeId || existing.officeId || '',
          }
        },
        create: {
          userId: validData.userId,
          roleId: roleId,
          companyId: validData.primaryCompanyId || existing.primaryCompanyId || null,
          officeId: validData.officeId || existing.officeId || null,
        },
        update: {}
      });
    }

    return updated;
  },

  async transfer(tenantId: string, id: string, data: any, changedBy?: string) {
    const employee = await this.getById(tenantId, id);
    const transferFields = ['officeId', 'departmentId', 'primaryCompanyId', 'designationId', 'reportingManagerId'];

    const updates: any = {};
    for (const field of transferFields) {
      if (data[field] !== undefined) {
        updates[field] = data[field];

        await prisma.employeeHistory.create({
          data: {
            employeeId: id,
            fieldChanged: `TRANSFER_${field.toUpperCase()}`,
            oldValue: String((employee as any)[field] ?? ''),
            newValue: String(data[field] ?? ''),
            effectiveDate: data.effectiveDate ? new Date(data.effectiveDate) : new Date(),
            changedBy,
            remarks: data.remarks,
          },
        });
      }
    }

    // Update company junction if company changed
    if (data.primaryCompanyId && data.primaryCompanyId !== employee.primaryCompanyId) {
      // Set old primary to non-primary
      if (employee.primaryCompanyId) {
        await prisma.employeeCompany.updateMany({
          where: { employeeId: id, companyId: employee.primaryCompanyId },
          data: { isPrimary: false, endDate: new Date() },
        });
      }
      // Create or update new primary
      await prisma.employeeCompany.upsert({
        where: { employeeId_companyId: { employeeId: id, companyId: data.primaryCompanyId } },
        create: { employeeId: id, companyId: data.primaryCompanyId, isPrimary: true },
        update: { isPrimary: true, endDate: null },
      });
    }

    return prisma.employee.update({
      where: { id },
      data: updates,
      include: employeeIncludes,
    });
  },

  async initiateExit(tenantId: string, id: string, data: any, changedBy?: string) {
    const employee = await this.getById(tenantId, id);

    const exitReq = await prisma.exitRequest.create({
      data: {
        tenantId,
        employeeId: id,
        initiatedById: changedBy || '',
        reason: data.reason || data.exitReason,
        lastWorkingDate: data.lastWorkingDay ? new Date(data.lastWorkingDay) : null,
        reportingManagerId: employee.reportingManagerId,
        managerStatus: 'COMPLETED',
        hrManagerStatus: 'COMPLETED',
        status: 'COMPLETED',
      }
    });

    await prisma.employeeHistory.create({
      data: {
        employeeId: id,
        fieldChanged: 'EXIT_REQUEST_CREATED_AND_APPROVED',
        newValue: JSON.stringify({ exitDate: data.exitDate, reason: data.reason || data.exitReason, requestId: exitReq.id }),
        changedBy,
        remarks: data.remarks,
      },
    });

    // Automatically complete exit (no approval needed)
    await this.completeExit(tenantId, id, changedBy);

    return exitReq;
  },

  async completeExit(tenantId: string, id: string, changedBy?: string) {
    const existing = await prisma.employee.findUnique({ where: { id } });
    const timestamp = Date.now();
    
    if (existing?.userId) {
      const user = await prisma.user.findUnique({ where: { id: existing.userId } });
      if (user) {
        let archivedEmail = user.email;
        if (!user.email.includes('#archived#')) {
          archivedEmail = `${user.email}#archived#${timestamp}`;
        }
        await prisma.user.update({
          where: { id: existing.userId },
          data: { isActive: false, email: archivedEmail }
        });
      }
    }

    let archivedCode = existing?.employeeCode;
    let archivedEmpEmail = existing?.email;
    if (archivedCode && !archivedCode.includes('#archived#')) {
      archivedCode = `${archivedCode}#archived#${timestamp}`;
    }
    if (archivedEmpEmail && !archivedEmpEmail.includes('#archived#')) {
      archivedEmpEmail = `${archivedEmpEmail}#archived#${timestamp}`;
    }

    const updated = await prisma.employee.update({
      where: { id },
      data: { 
        status: 'EXITED', 
        isActive: false,
        employeeCode: archivedCode,
        email: archivedEmpEmail,
      },
      include: employeeIncludes,
    });

    await prisma.employeeHistory.create({
      data: {
        employeeId: id,
        fieldChanged: 'EXIT_COMPLETED',
        newValue: 'EXITED',
        changedBy,
      },
    });

    return updated;
  },

  async reactivate(tenantId: string, id: string, changedBy?: string) {
    const existing = await prisma.employee.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundError('Employee');

    const updateData: any = { status: 'ACTIVE', isActive: true, exitDate: null, lastWorkingDay: null };

    if (existing.employeeCode && existing.employeeCode.includes('#archived#')) {
      const originalCode = existing.employeeCode.split('#archived#')[0];
      const taken = await prisma.employee.findFirst({
        where: { tenantId, employeeCode: originalCode, id: { not: id } }
      });
      if (taken) {
        throw new Error(`Cannot reactivate: Employee code (${originalCode}) is currently used by another active employee.`);
      }
      updateData.employeeCode = originalCode;
    }

    if (existing.email && existing.email.includes('#archived#')) {
      updateData.email = existing.email.split('#archived#')[0];
    }

    if (existing.userId) {
      const user = await prisma.user.findFirst({ where: { id: existing.userId } });
      if (user) {
        const userData: any = { isActive: true };
        if (user.email.includes('#archived#')) {
          const originalUserEmail = user.email.split('#archived#')[0];
          const takenUser = await prisma.user.findFirst({
            where: { tenantId, email: originalUserEmail, id: { not: user.id } }
          });
          if (takenUser) {
            throw new Error(`Cannot reactivate linked user: Email (${originalUserEmail}) is already used by another user.`);
          }
          userData.email = originalUserEmail;
        }
        await prisma.user.update({
          where: { id: user.id },
          data: userData
        });
      }
    }

    const updated = await prisma.employee.update({
      where: { id },
      data: updateData,
      include: employeeIncludes,
    });

    await prisma.employeeHistory.create({
      data: {
        employeeId: id,
        fieldChanged: 'REACTIVATED',
        newValue: 'ACTIVE',
        changedBy,
      },
    });

    return updated;
  },

  async delete(tenantId: string, id: string, isPermanent: boolean = false, changedBy?: string) {
    const existing = await prisma.employee.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundError('Employee');

    if (isPermanent) {
      await prisma.employee.updateMany({
        where: { reportingManagerId: id },
        data: { reportingManagerId: null }
      });

      await prisma.employeeCompany.deleteMany({ where: { employeeId: id } });
      await prisma.shiftAssignment.deleteMany({ where: { employeeId: id } });
      await prisma.employeeHistory.deleteMany({ where: { employeeId: id } });
      await prisma.exitRequest.deleteMany({ where: { employeeId: id } });
      await prisma.attendance.deleteMany({ where: { employeeId: id } });
      await prisma.attendanceRequest.deleteMany({ where: { employeeId: id } });
      await prisma.leaveAllocation.deleteMany({ where: { employeeId: id } });
      await prisma.leaveApplication.deleteMany({ where: { employeeId: id } });

      return prisma.employee.delete({ where: { id } });
    }

    const timestamp = Date.now();
    let archivedCode = existing.employeeCode;
    let archivedEmpEmail = existing.email;
    if (archivedCode && !archivedCode.includes('#archived#')) {
      archivedCode = `${archivedCode}#archived#${timestamp}`;
    }
    if (archivedEmpEmail && !archivedEmpEmail.includes('#archived#')) {
      archivedEmpEmail = `${archivedEmpEmail}#archived#${timestamp}`;
    }

    if (existing.userId) {
      const user = await prisma.user.findFirst({ where: { id: existing.userId } });
      if (user) {
        let archivedUserEmail = user.email;
        if (!user.email.includes('#archived#')) {
          archivedUserEmail = `${user.email}#archived#${timestamp}`;
        }
        await prisma.user.update({
          where: { id: user.id },
          data: { isActive: false, email: archivedUserEmail }
        });
      }
    }

    const updated = await prisma.employee.update({
      where: { id },
      data: {
        status: 'EXITED',
        isActive: false,
        employeeCode: archivedCode,
        email: archivedEmpEmail,
      },
      include: employeeIncludes,
    });

    await prisma.employeeHistory.create({
      data: {
        employeeId: id,
        fieldChanged: 'DEACTIVATED_AND_ARCHIVED',
        newValue: 'EXITED',
        changedBy,
      },
    });

    return updated;
  },

  async getExitRequests(tenantId: string, currentUserId: string, isSuperHR: boolean) {
    const where: any = { tenantId };

    const currentUserEmployee = await prisma.employee.findUnique({
      where: { userId: currentUserId },
      select: { id: true }
    });
    
    if (currentUserEmployee) {
      if (!isSuperHR) {
        where.reportingManagerId = currentUserEmployee.id;
        where.employeeId = { not: currentUserEmployee.id };
      } else {
        where.employeeId = { not: currentUserEmployee.id };
      }
    }

    const requests = await prisma.exitRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    for (const req of requests) {
      const emp = await prisma.employee.findUnique({
        where: { id: req.employeeId },
        select: { id: true, firstName: true, lastName: true, employeeCode: true }
      });
      (req as any).employee = emp;
    }
    return requests;
  },

  async updateExitRequestStatus(tenantId: string, requestId: string, statusType: 'MANAGER' | 'HR', status: any, changedBy: string) {
    const req = await prisma.exitRequest.findFirst({
      where: { id: requestId, tenantId }
    });
    if (!req) throw new Error('Exit request not found');

    const updateData: any = {};
    if (statusType === 'MANAGER') {
      updateData.managerStatus = status;
      updateData.managerApprovedAt = status === 'APPROVED' ? new Date() : null;
    } else {
      updateData.hrManagerStatus = status;
      updateData.hrApprovedAt = status === 'APPROVED' ? new Date() : null;
    }

    // Determine overall status based ONLY on HR (Super Admin/HR)
    const currentHrStatus = statusType === 'HR' ? status : req.hrManagerStatus;

    if (currentHrStatus === 'REJECTED') {
      updateData.status = 'REJECTED';
    } else if (currentHrStatus === 'APPROVED') {
      updateData.status = 'APPROVED';
    } else {
      updateData.status = 'SUBMITTED';
    }

    const updated = await prisma.exitRequest.update({
      where: { id: requestId },
      data: updateData
    });

    if (updateData.status === 'APPROVED') {
      // Instantly trigger soft delete / inactivation
      await this.delete(tenantId, req.employeeId, false, changedBy);
    }

    return updated;
  },

  async getHistory(tenantId: string, employeeId: string) {
    return prisma.employeeHistory.findMany({
      where: { employeeId, employee: { tenantId } },
      orderBy: { createdAt: 'desc' },
    });
  },

  async getDirectReports(tenantId: string, managerId: string) {
    return prisma.employee.findMany({
      where: { tenantId, reportingManagerId: managerId, isActive: true },
      include: employeeIncludes,
    });
  },

  async getDescendantEmployeeIds(tenantId: string | undefined | null, managerId: string): Promise<string[]> {
    const descendantIds: string[] = [];
    let currentManagerIds = [managerId];
    const visitedIds = new Set<string>([managerId]);

    while (currentManagerIds.length > 0) {
      const directReports = await prisma.employee.findMany({
        where: {
          ...(tenantId ? { tenantId } : {}),
          reportingManagerId: { in: currentManagerIds },
          isActive: true
        },
        select: { id: true }
      });

      if (directReports.length === 0) break;

      const nextManagerIds: string[] = [];
      for (const report of directReports) {
        if (!visitedIds.has(report.id)) {
          visitedIds.add(report.id);
          nextManagerIds.push(report.id);
          descendantIds.push(report.id);
        }
      }
      currentManagerIds = nextManagerIds;
    }
    return descendantIds;
  },

  // Dashboard stats
  // Dashboard stats
  async getDashboardStats(
    tenantId: string,
    permissions: { isSuperHR: boolean; companyIds: string[]; officeIds: string[]; currentUserId?: string }
  ) {
    const employeeWhere: any = { tenantId };
    const departmentWhere: any = { company: { tenantId }, isActive: true };

    // Apply strict RBAC scoping if the user is NOT a Super HR
    if (!permissions.isSuperHR && permissions.currentUserId) {
      const currentUserEmployee = await prisma.employee.findUnique({
        where: { userId: permissions.currentUserId },
        select: { id: true, primaryCompanyId: true }
      });

      if (currentUserEmployee) {
        // Find their subordinates
        employeeWhere.OR = [
          { id: currentUserEmployee.id },
          { reportingManagerId: currentUserEmployee.id }
        ];

        // Also, managers normally can see all departments in their own company
        // Or if they have explicit scope, restrict by it
        if (permissions.companyIds.length > 0) {
          departmentWhere.companyId = { in: permissions.companyIds };
        } else if (currentUserEmployee.primaryCompanyId) {
          departmentWhere.companyId = currentUserEmployee.primaryCompanyId;
        }
      } else {
         if (permissions.companyIds.length === 0 && permissions.officeIds.length === 0) {
           return { totalEmployees: 0, activeEmployees: 0, onNotice: 0, departments: 0, recentJoiners: [] };
         }
      }
    }

    const [totalEmployees, activeEmployees, onNotice, departments, recentJoiners] = await Promise.all([
      prisma.employee.count({ where: employeeWhere }),
      prisma.employee.count({ where: { ...employeeWhere, status: 'ACTIVE' } }),
      prisma.employee.count({ where: { ...employeeWhere, status: 'ON_NOTICE' } }),
      prisma.department.count({ where: departmentWhere }),
      prisma.employee.findMany({
        where: { ...employeeWhere, status: 'ACTIVE' },
        orderBy: { joiningDate: 'desc' },
        take: 5,
        select: { id: true, firstName: true, lastName: true, joiningDate: true, employeeCode: true },
      }),
    ]);

    return { totalEmployees, activeEmployees, onNotice, departments, recentJoiners };
  },
};
