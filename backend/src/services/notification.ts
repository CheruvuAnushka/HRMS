import prisma from '../config/database';
import { NotificationType } from '@prisma/client';

export interface NotificationPayload {
  tenantId: string;
  userId?: string;
  employeeId?: string;
  type?: NotificationType;
  title: string;
  message: string;
  link?: string;
}

/**
 * Centralized notification service.
 * Currently delivers in-app notifications.
 * Future adapters: email, push (Firebase), SMS, browser notifications.
 */
export const notificationService = {
  /** Send an in-app notification */
  async send(payload: NotificationPayload): Promise<void> {
    await prisma.notification.create({
      data: {
        tenantId: payload.tenantId,
        userId: payload.userId,
        employeeId: payload.employeeId,
        type: payload.type || 'INFO',
        title: payload.title,
        message: payload.message,
        link: payload.link,
      },
    });
  },

  /** Send notification to multiple employees */
  async sendBulk(tenantId: string, employeeIds: string[], notification: Omit<NotificationPayload, 'tenantId' | 'employeeId'>): Promise<void> {
    await prisma.notification.createMany({
      data: employeeIds.map((employeeId) => ({
        tenantId,
        employeeId,
        type: notification.type || 'INFO',
        title: notification.title,
        message: notification.message,
        link: notification.link,
      })),
    });
  },

  /** Get unread notifications for an employee */
  async getUnread(tenantId: string, employeeId: string) {
    return prisma.notification.findMany({
      where: { tenantId, employeeId, isRead: false },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  },

  /** Mark notification as read */
  async markRead(id: string): Promise<void> {
    await prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
  },

  /** Mark all notifications as read for an employee */
  async markAllRead(tenantId: string, employeeId: string): Promise<void> {
    await prisma.notification.updateMany({
      where: { tenantId, employeeId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  },
};
