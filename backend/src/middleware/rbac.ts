import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import { RoleScope } from '@prisma/client';

export interface UserPermissions {
  isSuperHR: boolean;
  tenantScoped: boolean;
  companyIds: string[];
  officeIds: string[];
  permissions: string[];
  roles: Array<{
    roleId: string;
    roleName: string;
    scope: RoleScope;
    companyId: string | null;
    officeId: string | null;
    isSuperHR: boolean;
    permissions: string[];
  }>;
}

// High-performance in-memory TTL cache for user permissions
const PERM_CACHE_TTL_MS = 60 * 1000; // 60 seconds
const permissionCache = new Map<string, { permissions: UserPermissions; expiresAt: number }>();

export function invalidatePermissionCache(userId?: string) {
  if (userId) {
    permissionCache.delete(userId);
  } else {
    permissionCache.clear();
  }
}

/**
 * Load user's roles and permissions from DB (or in-memory cache) and attach to request.
 * Call after authenticate middleware.
 */
export async function loadPermissions(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new UnauthorizedError();

  const userId = req.user.userId;
  const now = Date.now();

  const cached = permissionCache.get(userId);
  if (cached && now < cached.expiresAt) {
    (req as any).permissions = cached.permissions;
    return next();
  }

  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const permissions: UserPermissions = {
    isSuperHR: false,
    tenantScoped: false,
    companyIds: [],
    officeIds: [],
    permissions: [],
    roles: [],
  };

  for (const ur of userRoles) {
    let rolePerms: string[] = [];
    if (Array.isArray(ur.role.permissions)) {
      rolePerms = ur.role.permissions as string[];
    }
    permissions.permissions.push(...rolePerms);

    permissions.roles.push({
      roleId: ur.role.id,
      roleName: ur.role.name,
      scope: ur.role.scope,
      companyId: ur.companyId,
      officeId: ur.officeId,
      isSuperHR: ur.role.isSuperHR,
      permissions: rolePerms,
    });

    if (ur.role.isSuperHR) permissions.isSuperHR = true;
    if (ur.role.scope === 'TENANT') permissions.tenantScoped = true;
    if (ur.companyId) permissions.companyIds.push(ur.companyId);
    if (ur.officeId) permissions.officeIds.push(ur.officeId);
  }

  // Deduplicate
  permissions.permissions = [...new Set(permissions.permissions)];
  permissions.companyIds = [...new Set(permissions.companyIds)];
  permissions.officeIds = [...new Set(permissions.officeIds)];

  // Save to cache with LRU prune if map exceeds 2,000 entries
  if (permissionCache.size > 2000) {
    for (const [k, v] of permissionCache.entries()) {
      if (now >= v.expiresAt) permissionCache.delete(k);
    }
  }
  permissionCache.set(userId, { permissions, expiresAt: now + PERM_CACHE_TTL_MS });

  (req as any).permissions = permissions;
  next();
}

/** Check if user has specific permission */
export function requirePermission(...requiredPerms: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const perms = (req as any).permissions as UserPermissions;
    if (!perms) throw new ForbiddenError();

    // Super HR can do anything
    if (perms.isSuperHR || perms.tenantScoped) return next();

    const hasAll = requiredPerms.every((p) => perms.permissions.includes(p));
    if (!hasAll) throw new ForbiddenError('Insufficient permissions');

    next();
  };
}

/** Check if user can access a specific company's data */
export function canAccessCompany(req: Request, companyId: string): boolean {
  const perms = (req as any).permissions as UserPermissions;
  if (!perms) return false;
  if (perms.isSuperHR || perms.tenantScoped) return true;
  return perms.companyIds.includes(companyId);
}

/** Check if user can access a specific office's data */
export function canAccessOffice(req: Request, officeId: string): boolean {
  const perms = (req as any).permissions as UserPermissions;
  if (!perms) return false;
  if (perms.isSuperHR || perms.tenantScoped) return true;
  return perms.officeIds.includes(officeId);
}

/** Check if user can view salary data */
export function canViewSalary(req: Request): boolean {
  const perms = (req as any).permissions as UserPermissions;
  if (!perms) return false;
  if (perms.isSuperHR) return true;
  return perms.permissions.includes('salary:view');
}

/** Middleware to restrict salary endpoints */
export function requireSalaryAccess(req: Request, _res: Response, next: NextFunction) {
  if (!canViewSalary(req)) {
    throw new ForbiddenError('Salary data access denied');
  }
  next();
}

/** Get tenant-scoped filter for queries */
export function getTenantFilter(req: Request): { tenantId: string } {
  if (!req.user) throw new UnauthorizedError();
  return { tenantId: req.user.tenantId };
}
