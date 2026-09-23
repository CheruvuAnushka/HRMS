import { PrismaClient, WorkflowStatus } from '@prisma/client';
import { encrypt, decrypt } from '../../utils/encryption';
import { notificationService } from '../../services/notification';

const prisma = new PrismaClient();

export class AdvanceService {
  /**
   * Request a new Salary Advance
   */
  async requestAdvance(
    tenantId: string,
    employeeId: string,
    amount: string,
    emiAmount: string | null,
    reason: string | null,
    requestedMonth: string | null,
    autoApprove: boolean = false,
    adminUserId?: string
  ) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: { reportingManager: true, user: { select: { firstName: true, lastName: true } } }
    });
    
    if (!employee) throw new Error('Employee not found');

    const emi = emiAmount && Number(emiAmount) > 0 ? emiAmount : amount;

    const data: any = {
      tenantId,
      employeeId,
      amount: encrypt(amount),
      emiAmount: encrypt(emi),
      reason,
      requestedMonth,
      recoveredAmount: encrypt("0")
    };

    if (autoApprove) {
      data.workflowStatus = 'COMPLETED';
      data.hrApprovedAmount = encrypt(amount);
      data.hrEmiAmount = encrypt(emi);
      data.hrApprovedAt = new Date();
      data.hrRemark = reason || 'Directly granted by Administrator';
      data.hrManagerStatus = 'APPROVED';
      data.approvedAmount = encrypt(amount);
      data.finalEmiAmount = encrypt(emi);
      data.approvedAt = new Date();
      if (adminUserId) {
        data.approvedBy = adminUserId;
      }
    } else {
      // Skip RM stage if employee has no reporting manager
      data.workflowStatus = employee.reportingManagerId ? 'SUBMITTED' : 'RM_APPROVED';
    }

    const advance = await prisma.advanceSalary.create({
      data
    });

    if (!autoApprove && employee.reportingManagerId) {
      await notificationService.send({
        tenantId,
        employeeId: employee.reportingManagerId,
        title: 'Salary Advance Request',
        message: `${employee.user?.firstName || 'An employee'} ${employee.user?.lastName || ''} has requested a salary advance of ₹${amount}.`
      });
    }

    return advance;
  }

  /**
   * Get all advances for a tenant, matching role logic:
   * - Employee sees theirs
   * - Manager sees team's and theirs
   * - HR/Super Admin sees all
   */
  async getAdvances(
    tenantId: string,
    employeeId: string,
    role: string,
    filters?: { companyId?: string; officeId?: string; month?: string }
  ) {
    const isHR = role === 'HR Manager' || role === 'Super Admin' || role === 'SuperAdmin';
    const where: any = { tenantId };

    if (filters?.companyId || filters?.officeId) {
      where.employee = where.employee || {};
      if (filters.officeId) {
        where.employee.officeId = filters.officeId;
      } else if (filters.companyId) {
        where.employee.OR = [
          { primaryCompanyId: filters.companyId },
          { office: { companyId: filters.companyId } }
        ];
      }
    }

    if (filters?.month) {
      const [year, m] = filters.month.split('-').map(Number);
      const start = new Date(Date.UTC(year, m - 1, 1));
      const end = new Date(Date.UTC(year, m, 0, 23, 59, 59, 999));
      where.AND = where.AND || [];
      where.AND.push({
        OR: [
          { requestedMonth: filters.month },
          { createdAt: { gte: start, lte: end } }
        ]
      });
    }

    const advances = await prisma.advanceSalary.findMany({
      where,
      include: {
        employee: {
          include: {
            user: { select: { firstName: true, lastName: true, id: true } },
            office: { select: { id: true, name: true, companyId: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const mapped = advances.map(a => ({
      ...a,
      employee: a.employee,
      amount: decrypt(a.amount),
      emiAmount: a.emiAmount ? decrypt(a.emiAmount) : null,
      managerApprovedAmount: a.managerApprovedAmount ? decrypt(a.managerApprovedAmount) : null,
      managerEmiAmount: a.managerEmiAmount ? decrypt(a.managerEmiAmount) : null,
      hrApprovedAmount: a.hrApprovedAmount ? decrypt(a.hrApprovedAmount) : null,
      hrEmiAmount: a.hrEmiAmount ? decrypt(a.hrEmiAmount) : null,
      approvedAmount: a.approvedAmount ? decrypt(a.approvedAmount) : null,
      finalEmiAmount: a.finalEmiAmount ? decrypt(a.finalEmiAmount) : null,
      recoveredAmount: decrypt(a.recoveredAmount) || "0"
    }));

    if (isHR) {
      return mapped;
    }

    // Standard employee or manager
    return mapped.filter(a => a.employeeId === employeeId || a.employee?.reportingManagerId === employeeId);
  }

  /**
   * Stage 1: Manager Review
   */
  async managerReview(
    advanceId: string,
    managerId: string,
    status: 'APPROVED' | 'REJECTED',
    approvedAmount: string,
    emiAmount: string,
    remark: string
  ) {
    const advance = await prisma.advanceSalary.findUnique({
      where: { id: advanceId },
      include: { employee: { include: { user: { select: { firstName: true, lastName: true, id: true } } } } }
    });

    if (!advance) throw new Error('Advance request not found');
    if (advance.workflowStatus !== 'SUBMITTED') throw new Error('Invalid workflow state for Manager review');

    const updated = await prisma.advanceSalary.update({
      where: { id: advanceId },
      data: {
        managerId,
        managerApprovedAt: new Date(),
        managerApprovedAmount: encrypt(approvedAmount),
        managerEmiAmount: encrypt(emiAmount),
        managerRemark: remark,
        managerStatus: status,
        workflowStatus: status === 'APPROVED' ? 'RM_APPROVED' : 'REJECTED'
      }
    });

    await notificationService.send({
      tenantId: advance.tenantId,
      employeeId: advance.employeeId,
      title: 'Salary Advance Update',
      message: `Your reporting manager has ${status.toLowerCase()} your salary advance request.`
    });

    return updated;
  }

  /**
   * Stage 2: HR / Super Admin Review
   */
  async hrReview(
    advanceId: string,
    hrManagerId: string,
    status: 'APPROVED' | 'REJECTED',
    approvedAmount: string,
    emiAmount: string,
    remark: string
  ) {
    const advance = await prisma.advanceSalary.findUnique({
      where: { id: advanceId },
      include: { employee: { include: { user: { select: { firstName: true, lastName: true, id: true } } } } }
    });

    if (!advance) throw new Error('Advance request not found');
    // If skipped RM stage, it's RM_APPROVED directly
    if (advance.workflowStatus !== 'RM_APPROVED') throw new Error('Invalid workflow state for HR review');

    const updated = await prisma.advanceSalary.update({
      where: { id: advanceId },
      data: {
        hrManagerId,
        hrApprovedAt: new Date(),
        hrApprovedAmount: encrypt(approvedAmount),
        hrEmiAmount: encrypt(emiAmount),
        hrRemark: remark,
        hrManagerStatus: status,
        workflowStatus: status === 'APPROVED' ? 'COMPLETED' : 'REJECTED',
        // Final payroll fields if approved
        ...(status === 'APPROVED' ? {
          approvedBy: hrManagerId,
          approvedAt: new Date(),
          approvedAmount: encrypt(approvedAmount),
          finalEmiAmount: encrypt(emiAmount)
        } : {})
      }
    });

    await notificationService.send({
      tenantId: advance.tenantId,
      employeeId: advance.employeeId,
      title: 'Salary Advance Final Update',
      message: `HR has ${status.toLowerCase()} your salary advance request.`
    });

    return updated;
  }

  /**
   * Settle an active advance (manual settlement)
   */
  async settleAdvance(advanceId: string) {
    const advance = await prisma.advanceSalary.findUnique({ where: { id: advanceId } });
    if (!advance) throw new Error('Advance not found');

    return prisma.advanceSalary.update({
      where: { id: advanceId },
      data: {
        isSettled: true,
        settledAt: new Date()
      }
    });
  }

  /**
   * Delete an advance (only if recoveredAmount is 0)
   */
  async deleteAdvance(advanceId: string) {
    const advance = await prisma.advanceSalary.findUnique({ where: { id: advanceId } });
    if (!advance) throw new Error('Advance not found');

    const recovered = parseFloat(decrypt(advance.recoveredAmount) || '0');
    if (recovered > 0) {
      throw new Error('Cannot delete an advance that has already been partially recovered in payroll. Please settle it instead.');
    }

    return prisma.advanceSalary.delete({
      where: { id: advanceId }
    });
  }
}

export const advanceService = new AdvanceService();
