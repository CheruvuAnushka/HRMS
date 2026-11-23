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

    let directReportees: any[] = [];
    let indirectReportees: any[] = [];
    let allOrgEmployees: any[] = [];
    let hasException = false;
    let exceptionAllowedUntil: Date | null = null;
    let exceptionReason: string | null = null;

    if (employee) {
      // Fetch direct and multi-level indirect reportees
      const hierarchy = await this.getHierarchyReportees(tenantId, employee.id);
      directReportees = hierarchy.direct;
      indirectReportees = hierarchy.indirect;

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

    if (isSuperAdminOrHR) {
      // Super Admin can access all active employees in organization
      allOrgEmployees = await prisma.employee.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          profileImageUrl: true,
          reportingManagerId: true,
          reportingManager: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
          },
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          primaryCompanyId: true,
        },
        orderBy: { firstName: 'asc' },
      });
    }

    const canSubmitNow = isWindowOpen || hasException || isSuperAdminOrHR;

    // Collect all unique employee IDs to fetch existing ratings in a single query
    const allEmpMap = new Map<string, any>();
    directReportees.forEach((r) => allEmpMap.set(r.id, r));
    indirectReportees.forEach((r) => allEmpMap.set(r.id, r));
    allOrgEmployees.forEach((r) => allEmpMap.set(r.id, r));
    const allIds = Array.from(allEmpMap.keys());

    const existingRatings = await prisma.monthlyRating.findMany({
      where: {
        tenantId,
        month: targetMonth,
        year: targetYear,
        employeeId: { in: allIds },
      },
      include: {
        rater: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
      },
    });

    const ratingMap = new Map(existingRatings.map((r) => [r.employeeId, r]));

    const formatReportee = (r: any, isDirect: boolean) => {
      const existing = ratingMap.get(r.id);
      return {
        ...r,
        isDirectReportee: isDirect,
        canRate: isSuperAdminOrHR ? true : (isDirect && canSubmitNow),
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
              rater: existing.rater,
            }
          : null,
      };
    };

    const directWithStatus = directReportees.map((r) => formatReportee(r, true));
    const indirectWithStatus = indirectReportees.map((r) => formatReportee(r, false));
    const allOrgWithStatus = allOrgEmployees.map((r) =>
      formatReportee(r, directReportees.some((d) => d.id === r.id))
    );

    const combinedHierarchy = [...directWithStatus, ...indirectWithStatus].sort((a, b) =>
      a.firstName.localeCompare(b.firstName)
    );

    const pendingDirectCount = directWithStatus.filter((r) => !r.isRated).length;
    const pendingIndirectCount = indirectWithStatus.filter((r) => !r.isRated).length;

    return {
      config,
      isWindowOpen,
      canSubmitNow,
      isSuperAdminOrHR,
      targetMonth,
      targetYear,
      deadline: hasException && exceptionAllowedUntil ? exceptionAllowedUntil : deadlineDate,
      hasException,
      exceptionAllowedUntil,
      exceptionReason,
      hasReportees: directReportees.length > 0 || indirectReportees.length > 0,
      totalReportees: directReportees.length,
      totalHierarchyCount: combinedHierarchy.length,
      pendingCount: pendingDirectCount,
      pendingDirectCount,
      pendingIndirectCount,
      completedCount: directReportees.length - pendingDirectCount,
      directReportees: directWithStatus,
      indirectReportees: indirectWithStatus,
      reportees: combinedHierarchy,
      allOrgEmployees: isSuperAdminOrHR ? allOrgWithStatus : [],
      shouldShowFlyer:
        (directReportees.length > 0 && pendingDirectCount > 0 && canSubmitNow) || hasException,
    };
  },

  /**
   * Helper: Traverses the management hierarchy tree downwards to return
   * direct reportees and all multi-level indirect reportees.
   */
  async getHierarchyReportees(tenantId: string, managerEmployeeId: string) {
    const direct = await prisma.employee.findMany({
      where: {
        tenantId,
        reportingManagerId: managerEmployeeId,
        status: 'ACTIVE',
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        profileImageUrl: true,
        reportingManagerId: true,
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        primaryCompanyId: true,
      },
      orderBy: { firstName: 'asc' },
    });

    const indirect: any[] = [];
    let parentIds = direct.map((d) => d.id);
    const seenIds = new Set<string>(parentIds);

    while (parentIds.length > 0) {
      const nextLevel = await prisma.employee.findMany({
        where: {
          tenantId,
          reportingManagerId: { in: parentIds },
          status: 'ACTIVE',
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          profileImageUrl: true,
          reportingManagerId: true,
          reportingManager: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
          },
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          primaryCompanyId: true,
        },
        orderBy: { firstName: 'asc' },
      });

      if (nextLevel.length === 0) break;

      const newParents: string[] = [];
      for (const emp of nextLevel) {
        if (!seenIds.has(emp.id)) {
          seenIds.add(emp.id);
          indirect.push(emp);
          newParents.push(emp.id);
        }
      }
      parentIds = newParents;
    }

    return { direct, indirect };
  },

  /**
   * Helper: Checks whether targetId is a descendant in managerId's reporting tree
   */
  async isDescendant(tenantId: string, managerId: string, targetId: string): Promise<boolean> {
    if (!managerId || !targetId || managerId === targetId) return false;
    let currentId: string | null = targetId;
    const visited = new Set<string>();

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const targetEmpRecord: { reportingManagerId: string | null } | null = await prisma.employee.findUnique({
        where: { id: currentId },
        select: { reportingManagerId: true },
      });
      if (!targetEmpRecord || !targetEmpRecord.reportingManagerId) return false;
      if (targetEmpRecord.reportingManagerId === managerId) return true;
      currentId = targetEmpRecord.reportingManagerId;
    }
    return false;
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
   * Strictly enforces hierarchy scoping:
   * - Super Admin / Super HR: Sees full tenant scoreboard.
   * - Reporting Managers: Sees their own score + all direct/indirect downline reportees.
   * - Individual Contributors: Sees ONLY their own score (no peer ratings).
   */
  async getScoreboard(
    tenantId: string,
    viewingUserId: string,
    isSuperAdminOrHR: boolean,
    query: {
      year?: number;
      month?: number;
      quarter?: string;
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

    let scopeType: 'GLOBAL' | 'TEAM' | 'SELF' = 'GLOBAL';
    if (!isSuperAdminOrHR) {
      const viewingEmp = await prisma.employee.findUnique({
        where: { userId: viewingUserId },
        select: { id: true },
      });

      if (!viewingEmp) {
        return {
          year: targetYear,
          cycleType: config.cycleType,
          totalRatings: 0,
          ratedEmployeesCount: 0,
          overallOrgAverage: 0,
          orgCriteriaAverages: {},
          monthlyBreakdown: {},
          leaderboard: [],
          scopeType: 'EMPTY',
        };
      }

      // Hierarchy reportees (direct + multi-level indirect downline)
      const hierarchy = await this.getHierarchyReportees(tenantId, viewingEmp.id);
      const reporteeIds = [
        ...hierarchy.direct.map((e: any) => e.id),
        ...hierarchy.indirect.map((e: any) => e.id),
      ];

      if (reporteeIds.length > 0) {
        scopeType = 'TEAM';
        where.employeeId = { in: [viewingEmp.id, ...reporteeIds] };
      } else {
        scopeType = 'SELF';
        where.employeeId = viewingEmp.id;
      }
    }

    if (query.quarter) {
      const isFiscal = config?.cycleType === 'FISCAL';
      let quarterMonths: number[] = [];
      const q = query.quarter.toUpperCase();
      if (!isFiscal) {
        if (q === 'Q1') quarterMonths = [1, 2, 3];
        else if (q === 'Q2') quarterMonths = [4, 5, 6];
        else if (q === 'Q3') quarterMonths = [7, 8, 9];
        else if (q === 'Q4') quarterMonths = [10, 11, 12];
      } else {
        if (q === 'Q1') quarterMonths = [4, 5, 6];
        else if (q === 'Q2') quarterMonths = [7, 8, 9];
        else if (q === 'Q3') quarterMonths = [10, 11, 12];
        else if (q === 'Q4') quarterMonths = [1, 2, 3];
      }
      if (quarterMonths.length > 0) {
        where.month = { in: quarterMonths };
      }
    } else if (query.month) {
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
      scopeType,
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
   * - If viewed by Reporting Manager (direct or higher hierarchy), Super Admin, or Super HR: returns full 10 criteria breakdown and manager notes.
   * - Computes structured Monthly, Quarterly, and Half-Yearly summaries.
   */
  async getEmployeeRatings(
    tenantId: string,
    targetEmployeeId: string,
    viewingUserId: string,
    isSuperAdminOrHR: boolean = false,
    year?: number
  ) {
    const config = await this.getConfig(tenantId);

    const viewingEmp = await prisma.employee.findUnique({
      where: { userId: viewingUserId },
      select: { id: true },
    });

    const targetEmp = await prisma.employee.findUnique({
      where: { id: targetEmployeeId },
      select: {
        id: true,
        reportingManagerId: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        profileImageUrl: true,
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        reportingManager: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
      },
    });

    if (!targetEmp) throw new NotFoundError('Employee not found');

    const isSelf = viewingEmp?.id === targetEmployeeId;
    let isManager = Boolean(viewingEmp && targetEmp.reportingManagerId === viewingEmp.id);
    if (!isManager && viewingEmp) {
      isManager = await this.isDescendant(tenantId, viewingEmp.id, targetEmployeeId);
    }
    const hasFullAccess = isSuperAdminOrHR || isManager;

    if (!hasFullAccess && !isSelf) {
      throw new ForbiddenError('You do not have permission to view ratings for this employee');
    }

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

    // Compute annual criteria averages across the 10 parameters
    const criteriaAverages: Record<string, number> = {};
    for (const c of RATING_CRITERIA) {
      if (ratings.length > 0) {
        const sum = ratings.reduce((acc, curr) => acc + ((curr as any)[c.key] || 0), 0);
        criteriaAverages[c.key] = Math.round((sum / ratings.length) * 10) / 10;
      } else {
        criteriaAverages[c.key] = 0;
      }
    }

    // Determine Best and Weakest criteria
    let bestCriterion: any = null;
    let weakestCriterion: any = null;
    if (ratings.length > 0) {
      const sortedCriteria = [...RATING_CRITERIA].sort(
        (a, b) => criteriaAverages[b.key] - criteriaAverages[a.key]
      );
      bestCriterion = {
        key: sortedCriteria[0].key,
        label: sortedCriteria[0].label,
        score: criteriaAverages[sortedCriteria[0].key],
      };
      const last = sortedCriteria[sortedCriteria.length - 1];
      weakestCriterion = {
        key: last.key,
        label: last.label,
        score: criteriaAverages[last.key],
      };
    }

    const MONTH_NAMES = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    // Build 12-month breakdown
    const ratingByMonth = new Map(ratings.map((r) => [r.month, r]));
    const monthly = [];
    for (let m = 1; m <= 12; m++) {
      const r = ratingByMonth.get(m);
      if (r) {
        monthly.push({
          month: m,
          monthName: MONTH_NAMES[m - 1],
          isRated: true,
          averageScore: r.averageScore,
          totalScore: r.totalScore,
          criteriaScores: hasFullAccess
            ? {
                timingScore: r.timingScore,
                presentScore: r.presentScore,
                dressingSenseScore: r.dressingSenseScore,
                behaviorScore: r.behaviorScore,
                disciplineScore: r.disciplineScore,
                workingScore: r.workingScore,
                reportingScore: r.reportingScore,
                leadershipScore: r.leadershipScore,
                salaryIncrementScore: r.salaryIncrementScore,
                initiativeScore: r.initiativeScore,
              }
            : null,
          feedback: hasFullAccess ? r.feedback : null,
          rater: hasFullAccess ? r.rater : null,
          updatedAt: r.updatedAt,
        });
      } else {
        monthly.push({
          month: m,
          monthName: MONTH_NAMES[m - 1],
          isRated: false,
          averageScore: null,
          totalScore: null,
          criteriaScores: null,
          feedback: null,
          rater: null,
          updatedAt: null,
        });
      }
    }

    // Helper to calculate criteria averages for a subset of ratings
    const computeSubsetCriteria = (subsetRatings: any[]) => {
      const avgs: Record<string, number> = {};
      for (const c of RATING_CRITERIA) {
        if (subsetRatings.length > 0) {
          const sum = subsetRatings.reduce((acc, curr) => acc + ((curr as any)[c.key] || 0), 0);
          avgs[c.key] = Math.round((sum / subsetRatings.length) * 10) / 10;
        } else {
          avgs[c.key] = 0;
        }
      }
      return avgs;
    };

    // Build Quarterly Breakdowns (Q1, Q2, Q3, Q4)
    const quarterDef =
      config.cycleType === 'FISCAL'
        ? [
            { key: 'Q1', label: 'Q1 (Apr - Jun)', months: [4, 5, 6] },
            { key: 'Q2', label: 'Q2 (Jul - Sep)', months: [7, 8, 9] },
            { key: 'Q3', label: 'Q3 (Oct - Dec)', months: [10, 11, 12] },
            { key: 'Q4', label: 'Q4 (Jan - Mar)', months: [1, 2, 3] },
          ]
        : [
            { key: 'Q1', label: 'Q1 (Jan - Mar)', months: [1, 2, 3] },
            { key: 'Q2', label: 'Q2 (Apr - Jun)', months: [4, 5, 6] },
            { key: 'Q3', label: 'Q3 (Jul - Sep)', months: [7, 8, 9] },
            { key: 'Q4', label: 'Q4 (Oct - Dec)', months: [10, 11, 12] },
          ];

    const quarterly = quarterDef.map((q) => {
      const qRatings = ratings.filter((r) => q.months.includes(r.month));
      const avg =
        qRatings.length > 0
          ? Math.round(
              (qRatings.reduce((acc, curr) => acc + curr.averageScore, 0) / qRatings.length) * 100
            ) / 100
          : 0;
      return {
        quarter: q.key,
        label: q.label,
        months: q.months,
        monthsRated: qRatings.length,
        averageScore: avg,
        criteriaAverages: hasFullAccess ? computeSubsetCriteria(qRatings) : null,
        feedbacks: hasFullAccess
          ? qRatings.map((r) => r.feedback).filter(Boolean)
          : [],
      };
    });

    // Build Half-Yearly Breakdowns (H1, H2)
    const halfDef =
      config.cycleType === 'FISCAL'
        ? [
            { key: 'H1', label: 'H1 (Apr - Sep)', months: [4, 5, 6, 7, 8, 9] },
            { key: 'H2', label: 'H2 (Oct - Mar)', months: [10, 11, 12, 1, 2, 3] },
          ]
        : [
            { key: 'H1', label: 'H1 (Jan - Jun)', months: [1, 2, 3, 4, 5, 6] },
            { key: 'H2', label: 'H2 (Jul - Dec)', months: [7, 8, 9, 10, 11, 12] },
          ];

    const halfYearly = halfDef.map((h) => {
      const hRatings = ratings.filter((r) => h.months.includes(r.month));
      const avg =
        hRatings.length > 0
          ? Math.round(
              (hRatings.reduce((acc, curr) => acc + curr.averageScore, 0) / hRatings.length) * 100
            ) / 100
          : 0;
      return {
        half: h.key,
        label: h.label,
        months: h.months,
        monthsRated: hRatings.length,
        averageScore: avg,
        criteriaAverages: hasFullAccess ? computeSubsetCriteria(hRatings) : null,
        feedbacks: hasFullAccess
          ? hRatings.map((r) => r.feedback).filter(Boolean)
          : [],
      };
    });

    const canEdit =
      isSuperAdminOrHR ||
      Boolean(viewingEmp && targetEmp.reportingManagerId === viewingEmp.id);

    return {
      employee: targetEmp,
      year: currentYear,
      cycleType: config.cycleType,
      overallAverage,
      monthsRated: ratings.length,
      isDetailedView: hasFullAccess,
      canEdit,
      criteriaAverages: hasFullAccess ? criteriaAverages : null,
      bestCriterion: hasFullAccess ? bestCriterion : null,
      weakestCriterion: hasFullAccess ? weakestCriterion : null,
      monthly,
      quarterly,
      halfYearly,
      ratings: hasFullAccess
        ? ratings
        : ratings.map((r) => ({
            id: r.id,
            month: r.month,
            year: r.year,
            averageScore: r.averageScore,
            createdAt: r.createdAt,
          })),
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

  /**
   * Delete a single monthly rating entry (Super Admin only)
   */
  async deleteRatingEntry(tenantId: string, employeeId: string, month: number, year: number) {
    const res = await prisma.monthlyRating.deleteMany({
      where: {
        tenantId,
        employeeId,
        month,
        year,
      },
    });
    return { success: true, count: res.count, message: 'Monthly rating entry deleted successfully' };
  },

  /**
   * Delete all ratings for an employee (optionally for a specific year) (Super Admin only)
   */
  async deleteEmployeeRatings(tenantId: string, employeeId: string, year?: number) {
    const where: any = {
      tenantId,
      employeeId,
    };
    if (year) {
      where.year = Number(year);
    }
    const res = await prisma.monthlyRating.deleteMany({ where });
    return { success: true, count: res.count, message: 'Employee ratings deleted successfully' };
  },

  /**
   * Retrieves the list of employees the current user is authorized to inspect/rate:
   * - Super Admin / Super HR: All active employees in the organization.
   * - Manager: Self + Direct reportees + Indirect reportees in reporting tree.
   * - Individual contributor: Self only.
   */
  async getAccessibleEmployees(tenantId: string, viewingUserId: string, isSuperAdminOrHR: boolean = false) {
    if (isSuperAdminOrHR) {
      return prisma.employee.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          profileImageUrl: true,
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          reportingManager: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
          },
        },
        orderBy: [{ firstName: 'asc' }],
      });
    }

    const viewingEmp = await prisma.employee.findUnique({
      where: { userId: viewingUserId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        profileImageUrl: true,
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        reportingManager: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
      },
    });

    if (!viewingEmp) return [];

    const hierarchy = await this.getHierarchyReportees(tenantId, viewingEmp.id);
    const list = [
      viewingEmp,
      ...hierarchy.direct,
      ...hierarchy.indirect,
    ];

    const uniqueMap = new Map<string, any>();
    for (const emp of list) {
      uniqueMap.set(emp.id, emp);
    }
    return Array.from(uniqueMap.values());
  },
};

