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
  primaryCompanyId: z.string().min(1).optional(),
  officeId: z.string().min(1).optional(),
  departmentId: z.string().min(1).optional(),
  designationId: z.string().min(1).optional(),
  reportingManagerId: z.string().optional().transform((v: string | undefined) => v === '' ? undefined : v),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN', 'PROBATION']).optional(),
  joiningDate: z.string().optional(),
  employeeCode: z.string().optional(),
  noticePeriodDays: z.number().int().optional(),
  shiftId: z.string().min(1).optional(),
  holidayGroupId: z.string().min(1).optional(),
  userId: z.string().min(1, 'User account is required'),
  allowMultipleCheckIn: z.boolean().optional(),
  allowRemoteCheckIn: z.boolean().optional(),
  roleId: z.string().optional().transform((v: string | undefined) => v === '' ? undefined : v),
  // Identity & Financial fields
  profileImageUrl: z.string().optional().nullable(),
  panNumber: z.string().optional().nullable(),
  aadharNumber: z.string().optional().nullable(),
  bankAccountNumber: z.string().optional().nullable(),
  bankName: z.string().optional().nullable(),
  bankIfsc: z.string().optional().nullable(),
  perKmRate: z.number().optional().nullable(),
  pfEligible: z.boolean().optional(),
  esiEligible: z.boolean().optional(),
  pfPercentage: z.number().optional().nullable(),
  esiPercentage: z.number().optional().nullable(),
  pfNumber: z.string().optional().nullable(),
  esiNumber: z.string().optional().nullable(),
  salaryBasis: z.enum(['GROSS', 'CTC']).optional(),
  ignoreAttendance: z.boolean().optional(),
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export const transferEmployeeSchema = z.object({
  officeId: z.string().min(1).optional(),
  departmentId: z.string().min(1).optional(),
  primaryCompanyId: z.string().min(1).optional(),
  designationId: z.string().min(1).optional(),
  reportingManagerId: z.string().optional().transform((v: string | undefined) => v === '' ? undefined : v),
  effectiveDate: z.string().optional(),
  remarks: z.string().optional(),
});

export const exitEmployeeSchema = z.object({
  exitDate: z.string(),
  exitReason: z.string().min(1),
  lastWorkingDay: z.string().optional(),
  remarks: z.string().optional(),
});
