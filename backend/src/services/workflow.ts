import prisma from '../config/database';
import { WorkflowStatus } from '@prisma/client';
import { BadRequestError, ForbiddenError } from '../utils/errors';
import { notificationService } from './notification';

/**
 * Reusable workflow engine.
 * Flow: DRAFT → SUBMITTED → RM_APPROVED → HR_APPROVED → COMPLETED
 * Rules:
 * - If RM and HR are same person → collapses to single approval
 * - HR Manager can approve directly (SUBMITTED → HR_APPROVED)
 * - Super HR can override any step
 * - Rejection ends the workflow
 */

export interface WorkflowContext {
  tenantId: string;
  employeeId: string;
  reportingManagerId?: string | null;
  currentUserId: string;
  currentUserIsSuperHR: boolean;
  currentUserIsHR: boolean;
  currentUserIsRM: boolean;
}

export type WorkflowEntity = {
  workflowStatus: WorkflowStatus;
};

const VALID_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['RM_APPROVED', 'HR_APPROVED', 'REJECTED', 'CANCELLED'],
  RM_APPROVED: ['HR_APPROVED', 'REJECTED'],
  HR_APPROVED: ['COMPLETED', 'REJECTED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const workflowService = {
  /** Get allowed next statuses based on current status and user role */
  getAllowedTransitions(currentStatus: WorkflowStatus, ctx: WorkflowContext): WorkflowStatus[] {
    const transitions = VALID_TRANSITIONS[currentStatus] || [];

    if (ctx.currentUserIsSuperHR) return transitions;

    return transitions.filter((nextStatus) => {
      switch (currentStatus) {
        case 'DRAFT':
          // Only the employee can submit or cancel their own request
          return true;

        case 'SUBMITTED':
          if (nextStatus === 'RM_APPROVED') return ctx.currentUserIsRM;
          if (nextStatus === 'HR_APPROVED') {
            // HR can approve directly, or if RM=HR collapse the step
            return ctx.currentUserIsHR || (ctx.currentUserIsRM && ctx.currentUserIsHR);
          }
          if (nextStatus === 'REJECTED') return ctx.currentUserIsRM || ctx.currentUserIsHR;
          if (nextStatus === 'CANCELLED') return ctx.currentUserId === ctx.employeeId;
          return false;

        case 'RM_APPROVED':
          if (nextStatus === 'HR_APPROVED') return ctx.currentUserIsHR;
          if (nextStatus === 'REJECTED') return ctx.currentUserIsHR;
          return false;

        case 'HR_APPROVED':
          if (nextStatus === 'COMPLETED') return ctx.currentUserIsHR;
          if (nextStatus === 'REJECTED') return ctx.currentUserIsHR;
          return false;

        default:
          return false;
      }
    });
  },

  /** Validate and execute a workflow transition */
  async transition(
    currentStatus: WorkflowStatus,
    targetStatus: WorkflowStatus,
    ctx: WorkflowContext
  ): Promise<{
    workflowStatus: WorkflowStatus;
    approvedBy?: string;
    approvedAt?: Date;
    rejectedBy?: string;
    rejectedAt?: Date;
  }> {
    // Super HR can force any valid transition
    const allowed = ctx.currentUserIsSuperHR
      ? VALID_TRANSITIONS[currentStatus]
      : this.getAllowedTransitions(currentStatus, ctx);

    if (!allowed.includes(targetStatus)) {
      throw new BadRequestError(
        `Cannot transition from ${currentStatus} to ${targetStatus}`
      );
    }

    // Collapse RM step if RM = HR
    let effectiveTarget = targetStatus;
    if (
      targetStatus === 'RM_APPROVED' &&
      ctx.currentUserIsRM &&
      ctx.currentUserIsHR &&
      ctx.reportingManagerId === ctx.currentUserId
    ) {
      effectiveTarget = 'HR_APPROVED';
    }

    const result: any = { workflowStatus: effectiveTarget };

    if (effectiveTarget === 'REJECTED') {
      result.rejectedBy = ctx.currentUserId;
      result.rejectedAt = new Date();
    } else if (['RM_APPROVED', 'HR_APPROVED', 'COMPLETED'].includes(effectiveTarget)) {
      result.approvedBy = ctx.currentUserId;
      result.approvedAt = new Date();
    }

    return result;
  },

  /** Notify relevant parties about workflow status change */
  async notifyStatusChange(
    tenantId: string,
    employeeId: string,
    entityType: string,
    entityId: string,
    newStatus: WorkflowStatus,
    reportingManagerId?: string | null
  ) {
    const statusLabels: Record<string, string> = {
      SUBMITTED: 'submitted for approval',
      RM_APPROVED: 'approved by reporting manager',
      HR_APPROVED: 'approved by HR',
      COMPLETED: 'completed',
      REJECTED: 'rejected',
    };

    const label = statusLabels[newStatus] || newStatus;
    const title = `${entityType} ${label}`;
    const message = `Your ${entityType.toLowerCase()} request has been ${label}.`;

    // Notify the employee
    await notificationService.send({
      tenantId,
      employeeId,
      type: newStatus === 'REJECTED' ? 'WARNING' : newStatus === 'COMPLETED' ? 'SUCCESS' : 'ACTION_REQUIRED',
      title,
      message,
      link: `/${entityType.toLowerCase()}/${entityId}`,
    });

    // Notify RM and HR for new submissions
    if (newStatus === 'SUBMITTED' && reportingManagerId) {
      await notificationService.send({
        tenantId,
        employeeId: reportingManagerId,
        type: 'ACTION_REQUIRED',
        title: `New ${entityType} request pending approval`,
        message: `A new ${entityType.toLowerCase()} request requires your approval.`,
        link: `/${entityType.toLowerCase()}/${entityId}`,
      });
    }
  },
};
