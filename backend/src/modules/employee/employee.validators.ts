import { z } from 'zod';

export const createEmployeeSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  maritalStatus: z.enum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED']).optional(),
  bloodGroup: z.string().optional(),
  nationality: z.string().optional(),
  currentAddress: z.string().optional(),
  permanentAddress: z.string().optional(),
  primaryCompanyId: z.string().uuid().optional(),
  officeId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  designationId: z.string().uuid().optional(),
  reportingManagerId: z.string().uuid().optional(),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN', 'PROBATION']).optional(),
  joiningDate: z.string().optional(),
  employeeCode: z.string().optional(),
  noticePeriodDays: z.number().int().optional(),
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export const transferEmployeeSchema = z.object({
  officeId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  primaryCompanyId: z.string().uuid().optional(),
  designationId: z.string().uuid().optional(),
  reportingManagerId: z.string().uuid().optional(),
  effectiveDate: z.string().optional(),
  remarks: z.string().optional(),
});

export const exitEmployeeSchema = z.object({
  exitDate: z.string(),
  exitReason: z.string().min(1),
  lastWorkingDay: z.string().optional(),
  remarks: z.string().optional(),
});
