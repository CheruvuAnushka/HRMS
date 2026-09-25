import { z } from 'zod';

export const createCompanySchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  code: z.string().max(20).optional().nullable(),
  address: z.string().optional().nullable(),
  managerId: z.string().uuid().optional().nullable(),
  logoUrl: z.string().optional().nullable(),
  email: z.string().email('Invalid email').optional().nullable().or(z.literal('')),
  phone: z.string().optional().nullable(),
  website: z.string().optional().nullable(),
  gstin: z.string().max(30).optional().nullable(),
  panNumber: z.string().max(30).optional().nullable(),
  cinNumber: z.string().max(50).optional().nullable(),
  godownAddress: z.string().optional().nullable(),
  stateCode: z.string().max(10).optional().nullable(),
  stateName: z.string().max(100).optional().nullable(),
  bankDetails: z.any().optional().nullable(),
  defaultTerms: z.string().optional().nullable(),
});

export const updateCompanySchema = createCompanySchema.partial();

const officeLocationSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1),
  latitude: z.number(),
  longitude: z.number(),
  geofenceRadius: z.number().int().positive().optional(),
});

export const createOfficeSchema = z.object({
  companyId: z.string().uuid(),
  name: z.string().min(1).max(200),
  code: z.string().max(20).optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  locations: z.array(officeLocationSchema).optional(),
  managerId: z.string().uuid().optional().nullable(),
  logoUrl: z.string().optional().nullable(),
  email: z.string().email('Invalid email').optional().nullable().or(z.literal('')),
  phone: z.string().optional().nullable(),
  website: z.string().optional().nullable(),
  gstin: z.string().max(30).optional().nullable(),
  panNumber: z.string().max(30).optional().nullable(),
  cinNumber: z.string().max(50).optional().nullable(),
  godownAddress: z.string().optional().nullable(),
  stateCode: z.string().max(10).optional().nullable(),
  stateName: z.string().max(100).optional().nullable(),
  bankDetails: z.any().optional().nullable(),
  defaultTerms: z.string().optional().nullable(),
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
