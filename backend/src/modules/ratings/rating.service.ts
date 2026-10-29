import prisma from '../../config/database';
import {
  RatingConfig,
  DEFAULT_RATING_CONFIG,
  SubmitRatingDTO,
  RATING_CRITERIA,
} from './rating.types';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';

export const ratingService = {
  /**
   * Retrieves the Tenant's Rating Engine configuration with safe defaults
   */
  async getConfig(tenantId: string): Promise<RatingConfig> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const settings = (tenant?.settings as any) || {};
    return {
      ...DEFAULT_RATING_CONFIG,
      ...(settings.ratingConfig || {}),
    };
  },

  /**
   * Updates Tenant Rating Engine configuration (Super Admin / Super HR only)
   */
  async updateConfig(tenantId: string, newConfig: Partial<RatingConfig>): Promise<RatingConfig> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const settings = (tenant?.settings as any) || {};
    const updatedRatingConfig: RatingConfig = {
      ...DEFAULT_RATING_CONFIG,
      ...(settings.ratingConfig || {}),
      ...newConfig,
    };

    // Validation
    if (
      updatedRatingConfig.windowStartDay < 1 ||
      updatedRatingConfig.windowStartDay > 31 ||
      updatedRatingConfig.windowEndDay < 1 ||
      updatedRatingConfig.windowEndDay > 31
    ) {
      throw new BadRequestError('Window start and end days must be between 1 and 31');
    }

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        settings: {
          ...settings,
          ratingConfig: updatedRatingConfig,
        },
      },
    });

    return updatedRatingConfig;
  },

  /**
   * Computes the current rating window status, target review month/year,
   * live countdown deadline, and pending reportees for the given user.
   */
  async getWindowStatus(tenantId: string, userId: string, isSuperAdminOrHR: boolean = false) {
    const config = await this.getConfig(tenantId);

    // Current Date/Time in IST (Asia/Kolkata)
    const now = new Date();
    const istDateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const [currentYear, currentMonth, currentDay] = istDateStr.split('-').map(Number);

    // Determine target review month and year
    let targetMonth: number;
    let targetYear: number;

    if (config.targetMonth === 'LAST_MONTH') {
      if (currentMonth === 1) {
        targetMonth = 12;
        targetYear = currentYear - 1;
      } else {
        targetMonth = currentMonth - 1;
        targetYear = currentYear;
      }
    } else {
      targetMonth = currentMonth;
      targetYear = currentYear;
    }

    // Determine if window is open today
    let isWindowOpen = false;
    if (config.windowStartDay <= config.windowEndDay) {
      isWindowOpen = currentDay >= config.windowStartDay && currentDay <= config.windowEndDay;
    } else {
      // Wraps around month boundary, e.g. 25th of month to 5th of next month
      isWindowOpen = currentDay >= config.windowStartDay || currentDay <= config.windowEndDay;
    }

    // Calculate deadline Date object (23:59:59 IST on windowEndDay)
    let deadlineYear = currentYear;
    let deadlineMonth = currentMonth;
    if (config.windowStartDay > config.windowEndDay && currentDay >= config.windowStartDay) {
      // Deadline falls in the next month
      deadlineMonth = currentMonth === 12 ? 1 : currentMonth + 1;
      deadlineYear = currentMonth === 12 ? currentYear + 1 : currentYear;
    }
    const endDayStr = String(config.windowEndDay).padStart(2, '0');
    const deadlineMonthStr = String(deadlineMonth).padStart(2, '0');
    // ISO string for 23:59:59 IST (UTC+5:30 -> subtract 5:30 -> 18:29:59 UTC)
    const deadlineDate = new Date(`${deadlineYear}-${deadlineMonthStr}-${endDayStr}T18:29:59.999Z`);

    // Fetch employee profile for this user
    const employee = await prisma.employee.findUnique({
      where: { userId },
      select: { id: true, firstName: true, lastName: true, employeeCode: true },
    });

    let reportees: any[] = [];
    let hasException = false;
    let exceptionAllowedUntil: Date | null = null;
    let exceptionReason: string | null = null;

    if (employee) {
      // Find active direct reportees
      reportees = await prisma.employee.findMany({
        where: {
          tenantId,
          reportingManagerId: employee.id,
          status: 'ACTIVE',
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          primaryCompanyId: true,
        },
        orderBy: { firstName: 'asc' },
      });

      // Check for active unlock exception
      const activeException = await prisma.ratingWindowException.findFirst({
        where: {
          tenantId,
          raterId: employee.id,
          month: targetMonth,
          year: targetYear,
          allowedUntil: { gte: now },
        },
      });

      if (activeException) {
        hasException = true;
        exceptionAllowedUntil = activeException.allowedUntil;
        exceptionReason = activeException.reason;
      }
    }

    // Check existing ratings for targetMonth & targetYear
    const reporteeIds = reportees.map((r) => r.id);
    const existingRatings = await prisma.monthlyRating.findMany({
      where: {
        tenantId,
        month: targetMonth,
        year: targetYear,
        employeeId: { in: reporteeIds },
      },
    });

    const ratingMap = new Map(existingRatings.map((r) => [r.employeeId, r]));

    const reporteesWithStatus = reportees.map((r) => {
      const existing = ratingMap.get(r.id);
      return {
        ...r,
        isRated: !!existing,
        existingRating: existing
          ? {
              id: existing.id,
              totalScore: existing.totalScore,
              averageScore: existing.averageScore,
              timingScore: existing.timingScore,
              presentScore: existing.presentScore,
              dressingSenseScore: existing.dressingSenseScore,
              behaviorScore: existing.behaviorScore,
              disciplineScore: existing.disciplineScore,
              workingScore: existing.workingScore,
              reportingScore: existing.reportingScore,
              leadershipScore: existing.leadershipScore,
              salaryIncrementScore: existing.salaryIncrementScore,
              initiativeScore: existing.initiativeScore,
              feedback: existing.feedback,
              updatedAt: existing.updatedAt,
            }
          : null,
      };
    });

    const pendingCount = reporteesWithStatus.filter((r) => !r.isRated).length;
    const canSubmitNow = isWindowOpen || hasException || isSuperAdminOrHR;

    return {
      config,
      isWindowOpen,
      canSubmitNow,
      targetMonth,
      targetYear,
      deadline: hasException && exceptionAllowedUntil ? exceptionAllowedUntil : deadlineDate,
      hasException,
      exceptionAllowedUntil,
      exceptionReason,
      hasReportees: reportees.length > 0,
      totalReportees: reportees.length,
      pendingCount,
      completedCount: reportees.length - pendingCount,
      reportees: reporteesWithStatus,
      shouldShowFlyer: (reportees.length > 0 && pendingCount > 0 && canSubmitNow) || hasException,
    };
  },

  /**
   * Submit or update an employee's monthly rating (10 criteria out of 10)
   */
  async submitRating(
    tenantId: string,
    raterUserId: string,
    data: SubmitRatingDTO,
    isSuperAdminOrHR: boolean = false
  ) {
    const {
      employeeId,
      month,
      year,
      timingScore,
      presentScore,
      dressingSenseScore,
      behaviorScore,
      disciplineScore,
      workingScore,
      reportingScore,
      leadershipScore,
      salaryIncrementScore,
      initiativeScore,
      feedback,
    } = data;

    // Validate 10 criteria scores (1 - 10)
    const scores = [
      { name: 'Timing', val: timingScore },
      { name: 'Present', val: presentScore },
      { name: 'Dressing Sense', val: dressingSenseScore },
      { name: 'Behavior', val: behaviorScore },
      { name: 'Discipline', val: disciplineScore },
      { name: 'Working', val: workingScore },
      { name: 'Reporting', val: reportingScore },
      { name: 'Leadership', val: leadershipScore },
      { name: 'Salary Increment', val: salaryIncrementScore },
      { name: 'New Initiative', val: initiativeScore },
    ];

    for (const s of scores) {
      if (typeof s.val !== 'number' || isNaN(s.val) || s.val < 1 || s.val > 10) {
        throw new BadRequestError(`${s.name} score must be between 1 and 10`);
      }
    }

    if (month < 1 || month > 12) {
      throw new BadRequestError('Month must be between 1 and 12');
    }

    // Verify employee exists
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, tenantId: true, reportingManagerId: true, status: true },
    });
    if (!employee || employee.tenantId !== tenantId) {
      throw new NotFoundError('Employee not found in organization');
    }

    // Verify rater identity
    const rater = await prisma.employee.findUnique({
      where: { userId: raterUserId },
      select: { id: true },
    });

    if (!rater && !isSuperAdminOrHR) {
      throw new ForbiddenError('You must have an employee record to submit ratings');
    }

    const raterId = rater?.id || employee.reportingManagerId || employee.id;

    // Authorization check: Must be reporting manager or Super Admin / Super HR
    if (!isSuperAdminOrHR && employee.reportingManagerId !== rater?.id) {
      throw new ForbiddenError('You can only rate your direct reportees');
    }

    // Rating window check
    const status = await this.getWindowStatus(tenantId, raterUserId, isSuperAdminOrHR);
    const isTargetPeriod = status.targetMonth === month && status.targetYear === year;

    if (!isSuperAdminOrHR && !status.hasException && (!status.isWindowOpen || !isTargetPeriod)) {
      throw new ForbiddenError(
        'The monthly rating submission window is currently closed for this period. Please contact Super Admin for an unlock exception.'
      );
    }

    const totalScore = Math.round(
      (timingScore +
        presentScore +
        dressingSenseScore +
        behaviorScore +
        disciplineScore +
        workingScore +
        reportingScore +
        leadershipScore +
        salaryIncrementScore +
        initiativeScore) *
        100
    ) / 100;

    const averageScore = Math.round((totalScore / 10) * 100) / 100;

    const rating = await prisma.monthlyRating.upsert({
      where: {
        employeeId_month_year: {
          employeeId,
          month,
          year,
        },
      },
      create: {
        tenantId,
        employeeId,
        raterId,
        month,
        year,
        timingScore,
        presentScore,
        dressingSenseScore,
        behaviorScore,
        disciplineScore,
        workingScore,
        reportingScore,
        leadershipScore,
        salaryIncrementScore,
        initiativeScore,
        totalScore,
        averageScore,
        feedback: feedback?.trim() || null,
        isUnlockedByAdmin: status.hasException,
      },
      update: {
        raterId,
        timingScore,
        presentScore,
        dressingSenseScore,
        behaviorScore,
        disciplineScore,
        workingScore,
        reportingScore,
        leadershipScore,
        salaryIncrementScore,
        initiativeScore,
        totalScore,
        averageScore,
        feedback: feedback?.trim() || null,
        isUnlockedByAdmin: status.hasException,
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
          },
        },
        rater: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
        },
      },
    });

    return rating;
  },

  /**
   * Retrieves overall scoreboard, rankings, and organizational rating analytics.
   */
  async getScoreboard(
    tenantId: string,
    query: {
      year?: number;
      month?: number;
      companyId?: string;
      departmentId?: string;
    }
  ) {
    const config = await this.getConfig(tenantId);
    const currentYear = new Date().getFullYear();
    const targetYear = query.year ? Number(query.year) : currentYear;

    const where: any = {
      tenantId,
      year: targetYear,
    };

    if (query.month) {
      where.month = Number(query.month);
    }

    if (query.companyId) {
      where.employee = { primaryCompanyId: query.companyId };
    }

    if (query.departmentId) {
      where.employee = {
        ...(where.employee || {}),
        departmentId: query.departmentId,
      };
    }

    const ratings = await prisma.monthlyRating.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            primaryCompanyId: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            profileImageUrl: true,
          },
        },
        rater: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
        },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });

    // Group ratings by employee to calculate annual aggregates & ranks
    const employeeMap = new Map<
      string,
      {
        employee: any;
        monthsRated: number;
        totalScoreSum: number;
        averageScoreSum: number;
        criteriaTotals: Record<string, number>;
        monthlyScores: Record<number, number>;
      }
    >();

    for (const r of ratings) {
      const empId = r.employeeId;
      if (!employeeMap.has(empId)) {
        employeeMap.set(empId, {
          employee: r.employee,
          monthsRated: 0,
          totalScoreSum: 0,
          averageScoreSum: 0,
          criteriaTotals: {
            timingScore: 0,
            presentScore: 0,
            dressingSenseScore: 0,
            behaviorScore: 0,
            disciplineScore: 0,
            workingScore: 0,
            reportingScore: 0,
            leadershipScore: 0,
            salaryIncrementScore: 0,
            initiativeScore: 0,
          },
          monthlyScores: {},
        });
      }

      const item = employeeMap.get(empId)!;
      item.monthsRated += 1;
      item.totalScoreSum += r.totalScore;
      item.averageScoreSum += r.averageScore;
      item.monthlyScores[r.month] = r.averageScore;

      for (const criterion of RATING_CRITERIA) {
        item.criteriaTotals[criterion.key] += (r as any)[criterion.key] || 0;
      }
    }

    // Convert map to leaderboard array sorted by average score
    const leaderboard = Array.from(employeeMap.values()).map((item) => {
      const overallAvg =
        item.monthsRated > 0
          ? Math.round((item.averageScoreSum / item.monthsRated) * 100) / 100
          : 0;

      const criteriaAverages: Record<string, number> = {};
      for (const criterion of RATING_CRITERIA) {
        criteriaAverages[criterion.key] =
          item.monthsRated > 0
            ? Math.round((item.criteriaTotals[criterion.key] / item.monthsRated) * 10) / 10
            : 0;
      }

      return {
        employee: item.employee,
        monthsRated: item.monthsRated,
        overallAverage: overallAvg,
        monthlyScores: item.monthlyScores,
        criteriaAverages,
      };
    });

    leaderboard.sort((a, b) => b.overallAverage - a.overallAverage);

    // Compute Organizational Criteria Averages across all reviews
    const orgCriteriaAverages: Record<string, number> = {};
    if (ratings.length > 0) {
      for (const criterion of RATING_CRITERIA) {
        const sum = ratings.reduce((acc, curr) => acc + ((curr as any)[criterion.key] || 0), 0);
        orgCriteriaAverages[criterion.key] = Math.round((sum / ratings.length) * 10) / 10;
      }
    }

    // Monthly review volume breakdown
    const monthlyBreakdown: Record<number, { count: number; avgScore: number }> = {};
    for (let m = 1; m <= 12; m++) {
      const monthRatings = ratings.filter((r) => r.month === m);
      const avg =
        monthRatings.length > 0
          ? Math.round(
              (monthRatings.reduce((acc, curr) => acc + curr.averageScore, 0) /
                monthRatings.length) *
                100
            ) / 100
          : 0;
      monthlyBreakdown[m] = { count: monthRatings.length, avgScore: avg };
    }

    return {
      year: targetYear,
      cycleType: config.cycleType,
      totalRatings: ratings.length,
      ratedEmployeesCount: leaderboard.length,
      overallOrgAverage:
        ratings.length > 0
          ? Math.round(
              (ratings.reduce((acc, curr) => acc + curr.averageScore, 0) / ratings.length) * 100
            ) / 100
          : 0,
      orgCriteriaAverages,
      monthlyBreakdown,
      leaderboard,
    };
  },

  /**
   * Retrieves ratings for an employee, strictly enforcing Privacy/RBAC:
   * - If viewed by the employee themselves: returns aggregated overall/monthly scores only (hiding 10 criteria details).
   * - If viewed by Reporting Manager, Super Admin, or Super HR: returns full 10 criteria breakdown and manager notes.
   */
  async getEmployeeRatings(
    tenantId: string,
    targetEmployeeId: string,
    viewingUserId: string,
    isSuperAdminOrHR: boolean = false,
    year?: number
  ) {
    const viewingEmp = await prisma.employee.findUnique({
      where: { userId: viewingUserId },
      select: { id: true },
    });

    const targetEmp = await prisma.employee.findUnique({
      where: { id: targetEmployeeId },
      select: { id: true, reportingManagerId: true, firstName: true, lastName: true },
    });

    if (!targetEmp) throw new NotFoundError('Employee not found');

    const isSelf = viewingEmp?.id === targetEmployeeId;
    const isManager = viewingEmp && targetEmp.reportingManagerId === viewingEmp.id;
    const hasFullAccess = isSuperAdminOrHR || isManager;

    const currentYear = year || new Date().getFullYear();

    const ratings = await prisma.monthlyRating.findMany({
      where: {
        tenantId,
        employeeId: targetEmployeeId,
        year: currentYear,
      },
      include: {
        rater: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
        },
      },
      orderBy: { month: 'asc' },
    });

    const overallAverage =
      ratings.length > 0
        ? Math.round(
            (ratings.reduce((acc, curr) => acc + curr.averageScore, 0) / ratings.length) * 100
          ) / 100
        : 0;

    if (!hasFullAccess) {
      // Employee privacy view: Only overall monthly score out of 10, no granular criteria breakdown
      const sanitizedMonthly = ratings.map((r) => ({
        id: r.id,
        month: r.month,
        year: r.year,
        averageScore: r.averageScore,
        createdAt: r.createdAt,
      }));

      return {
        employeeId: targetEmployeeId,
        year: currentYear,
        overallAverage,
        monthsRated: ratings.length,
        isDetailedView: false,
        monthlyScores: sanitizedMonthly,
      };
    }

    // Manager / Admin full view: Detailed 10 criteria breakdown and feedback
    return {
      employeeId: targetEmployeeId,
      year: currentYear,
      overallAverage,
      monthsRated: ratings.length,
      isDetailedView: true,
      ratings,
    };
  },

  /**
   * Super Admin grants an unlock exception for a manager who delayed submitting ratings.
   */
  async grantException(
    tenantId: string,
    adminUserId: string,
    data: {
      raterId: string;
      month: number;
      year: number;
      allowedUntil: Date | string;
      reason?: string;
    }
  ) {
    const allowedUntil = new Date(data.allowedUntil);
    if (isNaN(allowedUntil.getTime()) || allowedUntil <= new Date()) {
      throw new BadRequestError('Allowed until must be a future date/time');
    }

    const exception = await prisma.ratingWindowException.upsert({
      where: {
        raterId_month_year: {
          raterId: data.raterId,
          month: data.month,
          year: data.year,
        },
      },
      create: {
        tenantId,
        raterId: data.raterId,
        month: data.month,
        year: data.year,
        allowedUntil,
        reason: data.reason || 'Late submission permitted by Admin',
        grantedBy: adminUserId,
      },
      update: {
        allowedUntil,
        reason: data.reason || 'Late submission permitted by Admin',
        grantedBy: adminUserId,
      },
      include: {
        rater: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    return exception;
  },

  /**
   * Lists all unlock exceptions granted in the organization.
   */
  async getExceptions(tenantId: string) {
    return prisma.ratingWindowException.findMany({
      where: { tenantId },
      include: {
        rater: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  /**
   * Revoke an active exception
   */
  async revokeException(tenantId: string, exceptionId: string) {
    await prisma.ratingWindowException.delete({
      where: { id: exceptionId },
    });
    return { success: true, message: 'Exception revoked successfully' };
  },
};

