import prisma from '../../config/database';
import { DealerMeetingStatus } from '@prisma/client';
import { notificationService } from '../../services/notification';
import { getReporteeUserIds } from './sales-hierarchy.helper';

export const getLocalDateStr = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export interface BatchScheduleInput {
  dealerIds: string[];
  scheduledDate: string; // "YYYY-MM-DD"
  startTime?: string; // e.g. "10:00 AM" or "10:00"
  timeGapMinutes?: number; // e.g. 30, 45, 60
  timings?: Record<string, string>; // dealerId -> specific time string
  dates?: Record<string, string>; // dealerId -> specific date string
  dealerRemarks?: Record<string, string>; // dealerId -> specific remark
  remarks?: string;
  agenda?: string;
  assignedToId?: string; // Sales rep user ID
}

export interface CompleteMeetingInput {
  meetingNotes?: string;
  outcome?: string; // POSITIVE, INTERESTED, FOLLOW_UP_NEEDED, NOT_INTERESTED, ORDER_CLOSED
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  googleMapsLink?: string;
  followUpDate?: string; // "YYYY-MM-DD"
  followUpTime?: string; // e.g. "10:00 AM" or "11:30"
  followUpType?: string; // CALL, MEETING, VISIT
  followUpNotes?: string;
}

class MeetingService {
  /**
   * Helper: Parse a time string like "10:00 AM" or "14:30" into total minutes from midnight
   */
  private parseTimeToMinutes(timeStr: string): number {
    if (!timeStr) return 10 * 60; // default 10:00 AM
    const clean = timeStr.trim().toUpperCase();
    const isPM = clean.includes('PM');
    const isAM = clean.includes('AM');
    const match = clean.match(/(\d+):(\d+)/);
    if (!match) return 10 * 60;

    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);

    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;

    return hours * 60 + minutes;
  }

  /**
   * Helper: Format total minutes from midnight into human-readable 12-hour AM/PM string
   */
  private formatMinutesToTime(totalMinutes: number): string {
    const wrapped = totalMinutes % (24 * 60);
    const hours24 = Math.floor(wrapped / 60);
    const mins = wrapped % 60;
    const isPM = hours24 >= 12;
    let hours12 = hours24 % 12;
    if (hours12 === 0) hours12 = 12;

    const minsStr = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hours12}:${minsStr} ${isPM ? 'PM' : 'AM'}`;
  }

  /**
   * Helper: Build day date range in local IST timezone (+05:30)
   */
  private getDayRange(dateStr: string) {
    const cleanDate = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
    const start = new Date(`${cleanDate}T00:00:00.000+05:30`);
    const end = new Date(`${cleanDate}T23:59:59.999+05:30`);
    return { start, end, cleanDate };
  }

  /**
   * Check for existing scheduled meetings on the same date for the requested dealers
   * Detects if another team member (e.g. GM vs Executive) has already booked a visit
   */
  async checkMeetingConflicts(
    tenantId: string,
    data: {
      dealerIds: string[];
      scheduledDate: string;
      dates?: Record<string, string>;
      excludeMeetingId?: string;
    }
  ) {
    if (!Array.isArray(data.dealerIds) || data.dealerIds.length === 0) {
      return { hasConflicts: false, conflicts: [], warnings: [] };
    }

    const datesToCheck = new Set<string>();
    if (data.scheduledDate) datesToCheck.add(data.scheduledDate.split('T')[0]);
    if (data.dates) {
      Object.values(data.dates).forEach((d) => {
        if (d) datesToCheck.add(d.split('T')[0]);
      });
    }

    if (datesToCheck.size === 0) {
      return { hasConflicts: false, conflicts: [], warnings: [] };
    }

    const sortedDates = Array.from(datesToCheck).sort();
    const { start: minStart } = this.getDayRange(sortedDates[0]);
    const { end: maxEnd } = this.getDayRange(sortedDates[sortedDates.length - 1]);

    const existingMeetings = await prisma.dealerMeeting.findMany({
      where: {
        tenantId,
        dealerId: { in: data.dealerIds },
        scheduledDate: { gte: minStart, lte: maxEnd },
        status: { in: [DealerMeetingStatus.SCHEDULED, DealerMeetingStatus.RESCHEDULED] },
        ...(data.excludeMeetingId ? { id: { not: data.excludeMeetingId } } : {})
      },
      include: {
        dealer: {
          select: {
            id: true,
            name: true,
            contactPerson: true,
            phone: true,
            state: true,
            district: true,
            gmId: true,
            gm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
            rmId: true,
            rm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
            smId: true,
            sm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
            asmId: true,
            asm: { select: { id: true, firstName: true, lastName: true, crmRole: true } },
            assignedToId: true,
            assignedTo: { select: { id: true, firstName: true, lastName: true, crmRole: true } }
          }
        },
        assignedTo: {
          select: { id: true, firstName: true, lastName: true, crmRole: true, email: true }
        },
        scheduledBy: {
          select: { id: true, firstName: true, lastName: true, crmRole: true }
        }
      }
    });

    const conflicts: any[] = [];
    const warnings: string[] = [];

    for (const dealerId of data.dealerIds) {
      const targetDate = (data.dates?.[dealerId] || data.scheduledDate || '').split('T')[0];
      if (!targetDate) continue;

      const { start: dayStart, end: dayEnd } = this.getDayRange(targetDate);

      const matchingMeetings = existingMeetings.filter(
        (m) =>
          m.dealerId === dealerId &&
          new Date(m.scheduledDate) >= dayStart &&
          new Date(m.scheduledDate) <= dayEnd
      );

      for (const m of matchingMeetings) {
        const dealer = m.dealer;
        const repName = m.assignedTo
          ? `${m.assignedTo.firstName} ${m.assignedTo.lastName}`.trim()
          : 'Team member';
        const repRole = m.assignedTo?.crmRole || 'Representative';
        const schedulerName = m.scheduledBy
          ? `${m.scheduledBy.firstName} ${m.scheduledBy.lastName}`.trim()
          : repName;

        const isGm = repRole === 'GM' || m.assignedToId === dealer.gmId;
        const isExecutive = repRole === 'EXECUTIVE' || m.assignedToId === dealer.assignedToId;

        let roleContext = '';
        if (isGm && dealer.assignedToId && dealer.assignedToId !== dealer.gmId) {
          const execName = dealer.assignedTo ? `${dealer.assignedTo.firstName} ${dealer.assignedTo.lastName}`.trim() : 'Executive';
          roleContext = ` (Dealer also has Executive ${execName} assigned)`;
        } else if (isExecutive && dealer.gmId && dealer.gmId !== dealer.assignedToId) {
          const gmName = dealer.gm ? `${dealer.gm.firstName} ${dealer.gm.lastName}`.trim() : 'GM';
          roleContext = ` (Dealer also has GM ${gmName} assigned)`;
        }

        const warningMsg = `Warning: A visit with '${dealer.name}' is already scheduled on ${targetDate} at ${m.scheduledTime || 'TBD'} with ${repRole} ${repName} (scheduled by ${schedulerName})${roleContext}.`;

        warnings.push(warningMsg);
        conflicts.push({
          dealerId,
          dealerName: dealer.name,
          existingMeetingId: m.id,
          scheduledDate: targetDate,
          scheduledTime: m.scheduledTime,
          assignedToId: m.assignedToId,
          assignedToName: repName,
          assignedToRole: repRole,
          scheduledByName: schedulerName,
          dealerGm: dealer.gm ? `${dealer.gm.firstName} ${dealer.gm.lastName}`.trim() : undefined,
          dealerExecutive: dealer.assignedTo ? `${dealer.assignedTo.firstName} ${dealer.assignedTo.lastName}`.trim() : undefined,
          hasBothGmAndExecutive: Boolean(dealer.gmId && dealer.assignedToId && dealer.gmId !== dealer.assignedToId),
          warningMessage: warningMsg
        });
      }
    }

    return {
      hasConflicts: conflicts.length > 0,
      conflicts,
      warnings
    };
  }

  /**
   * Batch schedule meetings for single or multiple dealers in one area/district
   */
  async batchScheduleMeetings(
    tenantId: string,
    scheduledById: string,
    data: BatchScheduleInput,
    userContext?: { isSuperAdmin: boolean; userId: string }
  ) {
    if (!Array.isArray(data.dealerIds) || data.dealerIds.length === 0) {
      throw new Error('At least one dealer must be selected to schedule meetings.');
    }

    if (!data.scheduledDate) {
      throw new Error('Scheduled date is required.');
    }

    const assignedToId = data.assignedToId || scheduledById;

    // RBAC: If not Super Admin, verify that user can schedule for the assignedToId
    if (userContext && !userContext.isSuperAdmin) {
      const reporteeUserIds = await getReporteeUserIds(tenantId, userContext.userId);
      const allowedTargetIds = [userContext.userId, ...reporteeUserIds];
      if (!allowedTargetIds.includes(assignedToId)) {
        throw new Error('Permission denied: You can only schedule meetings for yourself or your direct/indirect reportees.');
      }
    }

    const scheduledDateObj = new Date(data.scheduledDate);
    if (isNaN(scheduledDateObj.getTime())) {
      throw new Error('Invalid scheduled date provided.');
    }

    const startMinutes = this.parseTimeToMinutes(data.startTime || '10:00 AM');
    const gap = Number(data.timeGapMinutes) || 0;

    const meetingsToCreate = data.dealerIds.map((dealerId, index) => {
      // If a specific time was supplied for this dealer, use it; otherwise compute staggered time
      let scheduledTime: string;
      if (data.timings && data.timings[dealerId] && data.timings[dealerId].trim() !== '') {
        scheduledTime = data.timings[dealerId].trim();
      } else if (gap > 0) {
        scheduledTime = this.formatMinutesToTime(startMinutes + index * gap);
      } else {
        scheduledTime = data.startTime || '10:00 AM';
      }

      const dealerDateStr = (data.dates && data.dates[dealerId]) ? data.dates[dealerId] : data.scheduledDate;
      const dealerDateObj = new Date(dealerDateStr);

      const dealerRemarks = (data.dealerRemarks && data.dealerRemarks[dealerId])
        ? data.dealerRemarks[dealerId].trim()
        : data.remarks?.trim() || null;

      return {
        tenantId,
        dealerId,
        assignedToId,
        scheduledById,
        scheduledDate: isNaN(dealerDateObj.getTime()) ? scheduledDateObj : dealerDateObj,
        scheduledTime,
        agenda: data.agenda?.trim() || null,
        remarks: dealerRemarks,
        status: DealerMeetingStatus.SCHEDULED
      };
    });

    // Pre-calculate conflict warnings across all target dealers and dates
    const conflictResult = await this.checkMeetingConflicts(tenantId, {
      dealerIds: data.dealerIds,
      scheduledDate: data.scheduledDate,
      dates: data.dates
    });

    const result = await prisma.$transaction(
      meetingsToCreate.map((m) => prisma.dealerMeeting.create({ data: m }))
    );

    return {
      scheduledCount: result.length,
      meetings: result,
      hasConflicts: conflictResult.hasConflicts,
      conflicts: conflictResult.conflicts,
      warnings: conflictResult.warnings
    };
  }

  /**
   * Get meetings with filtering by view (today, remaining, done, month, all), date, user (role-scoped)
   */
  async getMeetings(
    tenantId: string,
    query: {
      view?: string; // 'today' | 'remaining' | 'done' | 'followup' | 'all' | 'month'
      timeframe?: string;
      startDate?: string;
      endDate?: string;
      date?: string; // 'YYYY-MM-DD'
      month?: string; // 'YYYY-MM'
      assignedToId?: string;
      scheduledById?: string;
      dealerAssigneeId?: string;
      dealerId?: string;
      status?: string;
      state?: string;
      district?: string;
      page?: number;
      limit?: number | string;
      all?: boolean | string;
    },
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const where: any = { tenantId };

    if (query.state && query.state.trim() !== '') {
      where.dealer = {
        ...(where.dealer || {}),
        state: { equals: query.state.trim(), mode: 'insensitive' }
      };
    }

    if (query.district && query.district.trim() !== '') {
      where.dealer = {
        ...(where.dealer || {}),
        district: { equals: query.district.trim(), mode: 'insensitive' }
      };
    }

    // RBAC: If Super Admin, can see all or filter by assignedToId
    if (userContext.isSuperAdmin) {
      if (query.assignedToId && query.assignedToId.trim() !== '') {
        where.assignedToId = query.assignedToId.trim();
      }
    } else {
      // Check if user is a Manager with reportees
      const reporteeUserIds = await getReporteeUserIds(tenantId, userContext.userId);
      if (reporteeUserIds.length > 0) {
        // Manager can see their own meetings + their reportees' meetings
        if (query.assignedToId && query.assignedToId.trim() !== '') {
          const target = query.assignedToId.trim();
          if (target === userContext.userId || reporteeUserIds.includes(target)) {
            where.assignedToId = target;
          } else {
            where.assignedToId = 'unauthorized';
          }
        } else {
          where.OR = [
            { assignedToId: userContext.userId },
            { assignedToId: { in: reporteeUserIds } },
            { scheduledById: userContext.userId }
          ];
        }
      } else {
        // Solo sales rep: only their assigned or scheduled meetings
        where.OR = [
          { assignedToId: userContext.userId },
          { scheduledById: userContext.userId }
        ];
      }
    }

    if (query.scheduledById && query.scheduledById.trim() !== '') {
      where.scheduledById = query.scheduledById.trim();
    }

    if (query.dealerAssigneeId && query.dealerAssigneeId.trim() !== '') {
      const dUser = query.dealerAssigneeId.trim();
      where.dealer = {
        ...(where.dealer || {}),
        OR: [
          { assignedToId: dUser },
          { asmId: dUser },
          { coordinatorId: dUser },
          { smId: dUser },
          { rmId: dUser },
          { gmId: dUser }
        ]
      };
    }

    if (query.dealerId && query.dealerId.trim() !== '') {
      where.dealerId = query.dealerId.trim();
    }

    if (query.status && query.status.trim() !== '') {
      where.status = query.status as DealerMeetingStatus;
    }

    // View & Date logic with local timezone boundaries
    const todayStr = getLocalDateStr(new Date());
    const startOfToday = new Date(`${todayStr}T00:00:00.000+05:30`);
    const endOfToday = new Date(`${todayStr}T23:59:59.999+05:30`);

    const targetDateStr = query.date ? query.date : todayStr;
    const targetDayStart = new Date(`${targetDateStr}T00:00:00.000+05:30`);
    const targetDayEnd = new Date(`${targetDateStr}T23:59:59.999+05:30`);

    if (query.timeframe === 'today') {
      where.scheduledDate = { gte: startOfToday, lte: endOfToday };
    } else if (query.timeframe === 'week' || query.timeframe === '7day') {
      const now = new Date();
      const istFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const [year, m, d] = istFormatter.format(now).split('-').map(Number);
      const todayIST = new Date(year, m - 1, d);
      const dayOfWeek = todayIST.getDay();
      const distanceToMonday = (dayOfWeek + 6) % 7;
      const monday = new Date(todayIST);
      monday.setDate(todayIST.getDate() - distanceToMonday);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      const mStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
      const sStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
      where.scheduledDate = {
        gte: new Date(`${mStr}T00:00:00+05:30`),
        lte: new Date(`${sStr}T23:59:59.999+05:30`)
      };
    } else if (query.timeframe === 'month') {
      const now = new Date();
      const istFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const [year, m] = istFormatter.format(now).split('-').map(Number);
      const startOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-01T00:00:00+05:30`);
      const lastDay = new Date(year, m, 0).getDate();
      const endOfMonth = new Date(`${year}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}T23:59:59.999+05:30`);
      where.scheduledDate = { gte: startOfMonth, lte: endOfMonth };
    } else if (query.timeframe === 'custom' || query.timeframe === 'range' || (query.startDate && query.endDate)) {
      const s = query.startDate || query.date;
      const e = query.endDate || query.date || s;
      if (s) {
        where.scheduledDate = {
          gte: new Date(`${s}T00:00:00+05:30`),
          lte: new Date(`${e}T23:59:59.999+05:30`)
        };
      }
    } else if (query.view === 'today') {
      if (query.date) {
        where.scheduledDate = { gte: targetDayStart, lte: targetDayEnd };
      } else {
        where.scheduledDate = { gte: startOfToday, lte: endOfToday };
      }
    } else if (query.view === 'remaining') {
      where.status = DealerMeetingStatus.SCHEDULED;
      if (query.date) {
        where.scheduledDate = { gte: targetDayStart, lte: targetDayEnd };
      } else {
        where.scheduledDate = { lte: endOfToday };
      }
    } else if (query.view === 'done') {
      where.status = DealerMeetingStatus.COMPLETED;
      if (query.date) {
        where.scheduledDate = { gte: targetDayStart, lte: targetDayEnd };
      } else {
        where.scheduledDate = { gte: startOfToday, lte: endOfToday };
      }
    } else if (query.view === 'followup') {
      where.followUpDate = { not: null };
      where.followUpCompleted = false;
      if (query.date) {
        where.followUpDate = { gte: targetDayStart, lte: targetDayEnd };
      }
    } else if (query.view === 'month' || query.month) {
      const today = new Date();
      const monthStr = query.month || `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
      const [year, m] = monthStr.split('-').map(Number);
      const startOfMonth = new Date(Date.UTC(year, m - 1, 1));
      const endOfMonth = new Date(Date.UTC(year, m, 0, 23, 59, 59, 999));
      where.scheduledDate = { gte: startOfMonth, lte: endOfMonth };
    } else if (query.date) {
      where.scheduledDate = { gte: targetDayStart, lte: targetDayEnd };
    }

    const page = Math.max(1, Number(query.page) || 1);
    const isAll = String(query.limit).toLowerCase() === 'all' || query.all === true || query.all === 'true';
    const limit = isAll ? 10000 : Math.min(5000, Math.max(1, Number(query.limit) || 250));
    const skip = isAll ? 0 : (page - 1) * limit;

    const [total, meetings] = await Promise.all([
      prisma.dealerMeeting.count({ where }),
      prisma.dealerMeeting.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { scheduledDate: 'asc' },
          { scheduledTime: 'asc' },
          { createdAt: 'desc' }
        ],
        include: {
          dealer: {
            select: {
              id: true,
              name: true,
              contactPerson: true,
              phone: true,
              altPhone: true,
              address: true,
              state: true,
              district: true,
              area: true,
              pincode: true,
              category: true,
              gstin: true,
              email: true
            }
          },
          assignedTo: {
            select: { id: true, firstName: true, lastName: true, email: true }
          },
          scheduledBy: {
            select: { id: true, firstName: true, lastName: true }
          }
        }
      })
    ]);

    return {
      meetings,
      pagination: {
        total,
        page: isAll ? 1 : page,
        limit: isAll ? total : limit,
        totalPages: isAll ? 1 : Math.ceil(total / limit)
      }
    };
  }

  /**
   * Complete a scheduled meeting with field GPS verification, notes, and optional follow-up
   */
  async completeMeeting(
    id: string,
    tenantId: string,
    userId: string,
    data: CompleteMeetingInput
  ) {
    const existing = await prisma.dealerMeeting.findFirst({
      where: { id, tenantId },
      include: {
        dealer: true,
        assignedTo: true
      }
    });

    if (!existing) {
      throw new Error('Meeting not found.');
    }

    const updatePayload: any = {
      status: DealerMeetingStatus.COMPLETED,
      completedAt: new Date(),
      meetingNotes: data.meetingNotes?.trim() || null,
      outcome: data.outcome || null
    };

    // Geolocation verification
    if (data.latitude !== undefined && data.longitude !== undefined) {
      updatePayload.completionLatitude = Number(data.latitude);
      updatePayload.completionLongitude = Number(data.longitude);
      updatePayload.completionAccuracy = data.accuracy ? Number(data.accuracy) : null;
    }

    if (data.googleMapsLink && data.googleMapsLink.trim() !== '') {
      updatePayload.googleMapsLink = data.googleMapsLink.trim();
    }

    // Follow-up processing
    if (data.followUpDate) {
      const fDate = new Date(data.followUpDate);
      if (!isNaN(fDate.getTime())) {
        const followUpType = data.followUpType || 'CALL';
        const followUpTime = data.followUpTime?.trim() || '10:00 AM';
        const followUpNotes = data.followUpNotes?.trim() || null;

        updatePayload.followUpDate = fDate;
        updatePayload.followUpType = followUpType;
        updatePayload.followUpNotes = followUpNotes;
        updatePayload.followUpCompleted = false;

        // 1. If follow-up is a physical visit / meeting: automatically create a new scheduled DealerMeeting!
        if (followUpType === 'MEETING') {
          const agenda = followUpNotes || `Follow-up visit with ${existing.dealer?.name || 'dealer'}`;
          await prisma.dealerMeeting.create({
            data: {
              tenantId,
              dealerId: existing.dealerId,
              assignedToId: existing.assignedToId,
              scheduledById: userId || existing.assignedToId,
              scheduledDate: fDate,
              scheduledTime: followUpTime,
              agenda,
              remarks: `Follow-up visit scheduled from completed meeting #${existing.id.slice(0, 8)}`,
              status: DealerMeetingStatus.SCHEDULED,
            }
          });

          // Dispatch in-app notification to the assigned sales rep
          await notificationService.send({
            tenantId,
            userId: existing.assignedToId,
            type: 'INFO',
            title: `Follow-up Visit Scheduled: ${existing.dealer?.name || 'Dealer'}`,
            message: `A follow-up field visit has been scheduled for ${data.followUpDate} at ${followUpTime} with ${existing.dealer?.name || 'Dealer'}. Agenda: ${agenda}`,
            link: `/sales/meetings?date=${data.followUpDate}`,
          }).catch(err => console.error('Failed to send follow-up meeting notification:', err));
        }

        // 2. If follow-up is a call reminder: generate an in-app reminder notification!
        else if (followUpType === 'CALL') {
          const dealerInfo = [
            existing.dealer?.contactPerson,
            existing.dealer?.phone ? `(${existing.dealer.phone})` : ''
          ].filter(Boolean).join(' ');

          await notificationService.send({
            tenantId,
            userId: existing.assignedToId,
            type: 'ACTION_REQUIRED',
            title: `📞 Call Reminder: ${existing.dealer?.name || 'Dealer'}`,
            message: `Scheduled follow-up call on ${data.followUpDate} at ${followUpTime} with ${existing.dealer?.name || 'Dealer'} ${dealerInfo ? `[${dealerInfo}]` : ''}. Notes: ${followUpNotes || 'Follow-up discussion callback'}`,
            link: `/sales/meetings?view=followup`,
          }).catch(err => console.error('Failed to send call reminder notification:', err));
        }
      }
    }

    return prisma.dealerMeeting.update({
      where: { id },
      data: updatePayload,
      include: {
        dealer: true,
        assignedTo: { select: { id: true, firstName: true, lastName: true } }
      }
    });
  }

  /**
   * Reschedule a meeting
   */
  async rescheduleMeeting(
    id: string,
    tenantId: string,
    data: { scheduledDate: string; scheduledTime?: string; remarks?: string }
  ) {
    const currentMeeting = await prisma.dealerMeeting.findUnique({
      where: { id },
      select: { dealerId: true }
    });

    let warnings: string[] = [];
    if (currentMeeting && data.scheduledDate) {
      const conflictResult = await this.checkMeetingConflicts(tenantId, {
        dealerIds: [currentMeeting.dealerId],
        scheduledDate: data.scheduledDate,
        excludeMeetingId: id
      });
      warnings = conflictResult.warnings;
    }

    const updated = await prisma.dealerMeeting.update({
      where: { id },
      data: {
        scheduledDate: new Date(data.scheduledDate),
        scheduledTime: data.scheduledTime || undefined,
        remarks: data.remarks?.trim() || undefined,
        status: DealerMeetingStatus.RESCHEDULED
      }
    });

    return {
      ...updated,
      warnings
    };
  }

  /**
   * Batch reschedule meetings with optimized timings
   */
  async batchRescheduleMeetings(
    tenantId: string,
    updates: Array<{ id: string; scheduledDate: string; scheduledTime?: string }>
  ) {
    if (!Array.isArray(updates) || updates.length === 0) return [];
    const results = [];
    for (const item of updates) {
      const updated = await prisma.dealerMeeting.update({
        where: { id: item.id },
        data: {
          scheduledDate: new Date(item.scheduledDate),
          scheduledTime: item.scheduledTime || undefined,
          status: DealerMeetingStatus.RESCHEDULED
        }
      });
      results.push(updated);
    }
    return results;
  }

  /**
   * Get all active pending follow-ups
   */
  async getFollowUps(
    tenantId: string,
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const where: any = {
      tenantId,
      followUpDate: { not: null },
      followUpCompleted: false
    };

    if (!userContext.isSuperAdmin) {
      where.assignedToId = userContext.userId;
    }

    return prisma.dealerMeeting.findMany({
      where,
      orderBy: { followUpDate: 'asc' },
      include: {
        dealer: {
          select: {
            id: true,
            name: true,
            contactPerson: true,
            phone: true,
            area: true,
            district: true,
            state: true
          }
        },
        assignedTo: { select: { id: true, firstName: true, lastName: true } }
      }
    });
  }

  /**
   * Mark a follow-up action as done
   */
  async markFollowUpDone(id: string, tenantId: string) {
    return prisma.dealerMeeting.update({
      where: { id },
      data: { followUpCompleted: true }
    });
  }
}

export const meetingService = new MeetingService();
