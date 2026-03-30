import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';

/**
 * Creates an audit log entry for sensitive operations.
 * Use as middleware for routes that access salary, bank, or other sensitive data.
 */
export function auditLog(action: string, entity?: string) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    // Log after the request is processed
    const originalJson = _res.json.bind(_res);
    _res.json = function (body: any) {
      // Don't await - fire and forget for performance
      createAuditEntry(req, action, entity, req.params.id).catch(console.error);
      return originalJson(body);
    };
    next();
  };
}

/** Direct audit log creation for use in services */
export async function createAuditEntry(
  req: Request,
  action: string,
  entity?: string,
  entityId?: string,
  oldValue?: string,
  newValue?: string
) {
  if (!req.user) return;

  await prisma.auditLog.create({
    data: {
      tenantId: req.user.tenantId,
      userId: req.user.userId,
      action,
      entity: entity || undefined,
      entityId: entityId || undefined,
      oldValue: oldValue || undefined,
      newValue: newValue || undefined,
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    },
  });
}
