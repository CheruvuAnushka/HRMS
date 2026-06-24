import { z } from 'zod';

export const createCompanySchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  code: z.string().max(20).optional(),
  address: z.string().optional(),
  managerId: z.string().uuid().optional(),
});

export const updateCompanySchema = createCompanySchema.partial();

export const createOfficeSchema = z.object({
  companyId: z.string().uuid(),
  name: z.string().min(1).max(200),
  code: z.string().max(20).optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  geofenceRadius: z.number().int().positive().optional(),
  managerId: z.string().uuid().optional(),
});

export const updateOfficeSchema = createOfficeSchema.partial();

export const createDepartmentSchema = z.object({
  companyId: z.string().uuid(),
  officeId: z.string().uuid().optional(),
  name: z.string().min(1).max(200),
  code: z.string().max(20).optional(),
  managerId: z.string().uuid().optional(),
});

export const updateDepartmentSchema = createDepartmentSchema.partial();

export const createDesignationSchema = z.object({
  name: z.string().min(1).max(200),
  level: z.number().int().optional(),
});

export const updateDesignationSchema = createDesignationSchema.partial();
