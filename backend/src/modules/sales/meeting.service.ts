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

    const result = await prisma.$transaction(
      meetingsToCreate.map((m) => prisma.dealerMeeting.create({ data: m }))
    );

    return {
      scheduledCount: result.length,
      meetings: result
    };
  }

  /**
   * Get meetings with filtering by view (today, remaining, done, month, all), date, user (role-scoped)
   */
  async getMeetings(
    tenantId: string,
    query: {
      view?: string; // 'today' | 'remaining' | 'done' | 'followup' | 'all' | 'month'
      date?: string; // 'YYYY-MM-DD'
      month?: string; // 'YYYY-MM'
      assignedToId?: string;
      dealerId?: string;
      status?: string;
      page?: number;
      limit?: number;
    },
    userContext: { isSuperAdmin: boolean; userId: string }
  ) {
    const where: any = { tenantId };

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

    if (query.view === 'today') {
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
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
    const skip = (page - 1) * limit;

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
        page,
        limit,
        totalPages: Math.ceil(total / limit)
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
    return prisma.dealerMeeting.update({
      where: { id },
      data: {
        scheduledDate: new Date(data.scheduledDate),
        scheduledTime: data.scheduledTime || undefined,
        remarks: data.remarks?.trim() || undefined,
        status: DealerMeetingStatus.RESCHEDULED
      }
    });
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
