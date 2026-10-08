/**
 * Configurable defaults for the HRMS application.
 * These are safe defaults that can be changed per tenant via settings.
 * Mark: CONFIGURABLE_DEFAULT
 */
export const DEFAULTS = {
  /** Default probation period in days */
  PROBATION_PERIOD_DAYS: 180,

  /** Default geofence radius in meters for attendance */
  GEOFENCE_RADIUS_METERS: 500,

  /** Default notice period in days */
  NOTICE_PERIOD_DAYS: 30,

  /** Whether document expiry tracking is enabled */
  DOCUMENT_EXPIRY_TRACKING: false,

  /** Whether email notifications are enabled */
  EMAIL_NOTIFICATIONS_ENABLED: false,

  /** Default pagination page size */
  PAGE_SIZE: 20,

  /** Maximum upload file size in bytes (10MB) */
  MAX_FILE_SIZE: 50 * 1024 * 1024,

  /** Allowed file extensions for uploads */
  ALLOWED_FILE_EXTENSIONS: ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.xls', '.xlsx'],

  /** Default late threshold in minutes before marking half-day */
  LATE_THRESHOLD_MINUTES: 30,

  /** Default check-in buffer minutes */
  CHECK_IN_BUFFER_MINUTES: 15,

  /** Default check-out buffer minutes */
  CHECK_OUT_BUFFER_MINUTES: 15,

  /** Default leave year start month (1 = January) */
  LEAVE_YEAR_START_MONTH: 1,

  /** Default salary components for Indian payroll */
  SALARY_COMPONENTS: {
    earnings: [
      { name: 'Basic Pay', code: 'BASIC', calcType: 'percentage' as const, value: 40 },
      { name: 'HRA', code: 'HRA', calcType: 'percentage' as const, value: 20, baseComponent: 'BASIC' },
      { name: 'Dearness Allowance', code: 'DA', calcType: 'percentage' as const, value: 10, baseComponent: 'BASIC' },
      { name: 'Special Allowance', code: 'SPECIAL', calcType: 'remaining' as const, value: 0 },
      { name: 'Conveyance Allowance', code: 'CONVEYANCE', calcType: 'fixed' as const, value: 1600 },
    ],
    deductions: [
      { name: 'EPF (Employee)', code: 'EPF', calcType: 'percentage' as const, value: 12, baseComponent: 'BASIC' },
      { name: 'ESI', code: 'ESI', calcType: 'percentage' as const, value: 1.75, baseComponent: 'GROSS' },
      { name: 'Professional Tax', code: 'PT', calcType: 'fixed' as const, value: 200 },
      { name: 'TDS', code: 'TDS', calcType: 'percentage' as const, value: 0, baseComponent: 'TAXABLE' },
    ],
    employerContributions: [
      { name: 'EPF (Employer)', code: 'EPF_ER', calcType: 'percentage' as const, value: 12, baseComponent: 'BASIC' },
      { name: 'ESI (Employer)', code: 'ESI_ER', calcType: 'percentage' as const, value: 3.25, baseComponent: 'GROSS' },
    ],
  },
} as const;
