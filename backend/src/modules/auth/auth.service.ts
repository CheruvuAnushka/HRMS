import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../../config/database';
import { env } from '../../config/env';
import { UnauthorizedError, NotFoundError } from '../../utils/errors';
import { JwtPayload } from '../../middleware/auth';

export const authService = {
  async login(email: string, password: string, tenantDomain?: string) {
    // Find user - if tenantDomain is provided, scope to that tenant
    const normalizedEmail = email.toLowerCase();
    const whereClause: any = { email: normalizedEmail };
    
    const users = await prisma.user.findMany({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' }, isActive: true },
      include: {
        tenant: true,
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            profileImageUrl: true,
          },
        },
        userRoles: { include: { role: true } },
      },
    });

    if (users.length === 0) throw new UnauthorizedError('Invalid credentials');

    // If multiple tenants, use the first one (or filter by domain)
    let user = users[0];
    if (tenantDomain && users.length > 1) {
      const domainUser = users.find((u) => u.tenant.domain === tenantDomain);
      if (domainUser) user = domainUser;
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) throw new UnauthorizedError('Invalid credentials');

    const payload: JwtPayload = {
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
    };

    const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRY as any,
    });

    const refreshToken = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRY as any,
    });

    // Store refresh token
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken, lastLoginAt: new Date() },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        tenantId: user.tenantId,
        tenantName: user.tenant.name,
        employeeId: user.employee?.id,
        profileImageUrl: user.employee?.profileImageUrl,
        employee: user.employee
          ? {
              id: user.employee.id,
              firstName: user.employee.firstName,
              lastName: user.employee.lastName,
              employeeCode: user.employee.employeeCode,
              profileImageUrl: user.employee.profileImageUrl,
            }
          : null,
        roles: user.userRoles.map((ur) => ({
          id: ur.role.id,
          name: ur.role.name,
          scope: ur.role.scope,
          isSuperHR: ur.role.isSuperHR,
          companyId: ur.companyId,
          officeId: ur.officeId,
        })),
        permissions: [...new Set(user.userRoles.flatMap((ur) => Array.isArray(ur.role.permissions) ? (ur.role.permissions as string[]) : []))],
        isSalesUser: Boolean(user.isSalesUser),
        isSalesOnly: Boolean(user.isSalesOnly),
        crmRole: user.crmRole,
        isDispatchUser: Boolean(user.isDispatchUser),
        isDispatchOnly: Boolean(user.isDispatchOnly),
        dispatchRole: user.dispatchRole,
        canManageStock: Boolean(user.canManageStock),
      },
    };
  },

  async refresh(refreshToken: string) {
    try {
      const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as JwtPayload;
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { tenant: true },
      });

      if (!user || !user.isActive) {
        throw new UnauthorizedError('Invalid refresh token');
      }

      const payload: JwtPayload = {
        userId: user.id,
        tenantId: user.tenantId,
        email: user.email,
      };

      const newAccessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
        expiresIn: env.JWT_ACCESS_EXPIRY as any,
      });

      const newRefreshToken = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
        expiresIn: env.JWT_REFRESH_EXPIRY as any,
      });

      await prisma.user.update({
        where: { id: user.id },
        data: { refreshToken: newRefreshToken },
      });

      return { accessToken: newAccessToken, refreshToken: newRefreshToken };
    } catch {
      throw new UnauthorizedError('Invalid refresh token');
    }
  },

  async logout(userId: string) {
    await prisma.user.update({
      where: { id: userId },
      data: { refreshToken: null },
    });
  },

  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        tenant: true,
        employee: {
          include: {
            office: { include: { company: true } },
            department: true,
            designation: true,
          },
        },
        userRoles: { include: { role: true } },
      },
    });

    if (!user) throw new NotFoundError('User');

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl || user.employee?.profileImageUrl || null,
      tenantId: user.tenantId,
      tenantName: user.tenant.name,
      employee: user.employee
        ? {
            id: user.employee.id,
            firstName: user.employee.firstName,
            lastName: user.employee.lastName,
            employeeCode: user.employee.employeeCode,
            office: user.employee.office,
            department: user.employee.department,
            designation: user.employee.designation,
            profileImageUrl: user.employee.profileImageUrl,
            allowRemoteCheckIn: user.employee.allowRemoteCheckIn,
            holidayGroupId: user.employee.holidayGroupId,
          }
        : null,
      roles: user.userRoles.map((ur) => ({
        id: ur.role.id,
        name: ur.role.name,
        scope: ur.role.scope,
        isSuperHR: ur.role.isSuperHR,
        companyId: ur.companyId,
        officeId: ur.officeId,
      })),
      permissions: [...new Set(user.userRoles.flatMap((ur) => Array.isArray(ur.role.permissions) ? (ur.role.permissions as string[]) : []))],
      isSalesUser: Boolean(user.isSalesUser),
      isSalesOnly: Boolean(user.isSalesOnly),
      crmRole: user.crmRole,
      isDispatchUser: Boolean(user.isDispatchUser),
      isDispatchOnly: Boolean(user.isDispatchOnly),
      dispatchRole: user.dispatchRole,
      canManageStock: Boolean(user.canManageStock),
    };
  },
};
