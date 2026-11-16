import * as ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import prisma from '../../config/database';
import bcrypt from 'bcryptjs';
import { encrypt } from '../../utils/encryption';
import { resolveEmployeePerKmRate } from '../../utils/india-geo';
import { EmploymentType, Gender, MaritalStatus, SalaryBasis } from '@prisma/client';
import { Response } from 'express';

export interface ImportDetailItem {
  row: number;
  employeeCode?: string;
  name: string;
  email?: string;
  status: 'IMPORTED' | 'SKIPPED' | 'FAILED';
  action: 'CREATED_USER_AND_EMPLOYEE' | 'LINKED_EXISTING_USER' | 'ALREADY_EXISTS' | 'VALIDATION_ERROR' | 'SYSTEM_ERROR';
  message: string;
}

export interface ImportSummaryResult {
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  details: ImportDetailItem[];
}

/** Helper to parse a date from string or Excel serial number */
function parseDateValue(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  if (typeof val === 'number') {
    // Excel date serial number to JS Date
    const utcDays = val - 25569;
    const utcValue = utcDays * 86400 * 1000;
    const date = new Date(utcValue);
    return isNaN(date.getTime()) ? null : date;
  }
  if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return null;
    // Handle DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
      const day = parseInt(dmyMatch[1], 10);
      const month = parseInt(dmyMatch[2], 10) - 1;
      const year = parseInt(dmyMatch[3], 10);
      const d = new Date(Date.UTC(year, month, day));
      return isNaN(d.getTime()) ? null : d;
    }
    // Handle standard YYYY-MM-DD
    const isoDate = new Date(s);
    return isNaN(isoDate.getTime()) ? null : isoDate;
  }
  return null;
}

/** Helper to clean and parse boolean strings (YES/NO, TRUE/FALSE, 1/0) */
function parseBoolValue(val: any, defaultVal = false): boolean {
  if (val === undefined || val === null || val === '') return defaultVal;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase();
  if (s === 'yes' || s === 'true' || s === '1' || s === 'y') return true;
  if (s === 'no' || s === 'false' || s === '0' || s === 'n') return false;
  return defaultVal;
}

/** Helper to normalize lookup strings */
function norm(val?: string | null): string {
  return (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export const employeeImportService = {
  /**
   * Generates a comprehensive, styled Excel template for bulk employee onboarding.
   */
  async generateTemplate(tenantId: string, res: Response) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Cityscene HRMS';
    workbook.created = new Date();

    // 1. Fetch current organizational entities for reference sheet & dropdown matching
    const [companies, offices, departments, designations, shifts] = await Promise.all([
      prisma.company.findMany({ where: { tenantId, isActive: true }, select: { id: true, name: true, code: true } }),
      prisma.office.findMany({ where: { company: { tenantId }, isActive: true }, select: { id: true, name: true, company: { select: { name: true } } } }),
      prisma.department.findMany({ where: { companies: { some: { tenantId } }, isActive: true }, select: { id: true, name: true } }),
      prisma.designation.findMany({ where: { tenantId, isActive: true }, select: { id: true, name: true } }),
      prisma.shift.findMany({ where: { tenantId, isActive: true }, select: { id: true, name: true, startTime: true, endTime: true } })
    ]);

    const defaultCompanyName = companies[0]?.name || 'Shree Kalyan Solar Pvt Ltd';
    const defaultOfficeName = offices[0]?.name || 'Jaipur Office';
    const secondOfficeName = offices[1]?.name || 'Agra U.P.';

    // ─── TAB 1: Employee Import Template ───
    const sheet = workbook.addWorksheet('Employee Import', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    const columns = [
      { header: 'Employee Code', key: 'employeeCode', width: 16 },
      { header: 'First Name *', key: 'firstName', width: 16 },
      { header: 'Last Name *', key: 'lastName', width: 16 },
      { header: 'Email', key: 'email', width: 28 },
      { header: 'Phone', key: 'phone', width: 16 },
      { header: 'Company Name *', key: 'companyName', width: 28 },
      { header: 'Office / Branch *', key: 'officeName', width: 26 },
      { header: 'Department', key: 'department', width: 20 },
      { header: 'Designation', key: 'designation', width: 22 },
      { header: 'Reporting Manager Code', key: 'reportingManagerCode', width: 24 },
      { header: 'Joining Date (YYYY-MM-DD)', key: 'joiningDate', width: 24 },
      { header: 'Date of Birth (YYYY-MM-DD)', key: 'dateOfBirth', width: 24 },
      { header: 'Gender (MALE/FEMALE/OTHER)', key: 'gender', width: 24 },
      { header: 'Employment Type', key: 'employmentType', width: 20 },
      { header: 'Gross Salary (₹)', key: 'grossSalary', width: 18 },
      { header: 'Per KM Travel Rate (₹)', key: 'perKmRate', width: 22 },
      { header: 'PAN Number', key: 'panNumber', width: 18 },
      { header: 'Aadhaar Number', key: 'aadharNumber', width: 20 },
      { header: 'Bank Name', key: 'bankName', width: 20 },
      { header: 'Bank Account Number', key: 'bankAccountNumber', width: 24 },
      { header: 'Bank IFSC', key: 'bankIfsc', width: 16 },
      { header: 'PF / UAN Number', key: 'pfNumber', width: 20 },
      { header: 'ESI Number / IP', key: 'esiNumber', width: 22 },
      { header: 'PF Eligible (YES/NO)', key: 'pfEligible', width: 20 },
      { header: 'ESI Eligible (YES/NO)', key: 'esiEligible', width: 20 },
      { header: 'Shift Name', key: 'shiftName', width: 20 },
      { header: 'Allow Multiple CheckIn (YES/NO)', key: 'allowMultipleCheckIn', width: 28 },
      { header: 'Allow Remote CheckIn (YES/NO)', key: 'allowRemoteCheckIn', width: 26 },
      { header: 'Ignore Attendance (YES/NO)', key: 'ignoreAttendance', width: 24 }
    ];

    sheet.columns = columns;

    // Header Styling (Dark Navy #1E3A8A with white bold text)
    const headerRow = sheet.getRow(1);
    headerRow.height = 30;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E3A8A' }
      };
      cell.font = {
        name: 'Segoe UI',
        size: 11,
        bold: true,
        color: { argb: 'FFFFFFFF' }
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF0F172A' } },
        bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
        left: { style: 'thin', color: { argb: 'FF334155' } },
        right: { style: 'thin', color: { argb: 'FF334155' } }
      };
    });

    // Sample Data Rows (Realistic examples for user clarity)
    const sampleRows = [
      {
        employeeCode: 'SK-101',
        firstName: 'Rahul',
        lastName: 'Sharma',
        email: 'rahul.sharma@example.com',
        phone: '9876543210',
        companyName: defaultCompanyName,
        officeName: defaultOfficeName,
        department: departments[0]?.name || 'Sales',
        designation: designations[0]?.name || 'Sales Executive',
        reportingManagerCode: '',
        joiningDate: '2024-01-15',
        dateOfBirth: '1995-06-20',
        gender: 'MALE',
        employmentType: 'FULL_TIME',
        grossSalary: 35000,
        perKmRate: 4.0,
        panNumber: 'ABCDE1234F',
        aadharNumber: '123456789012',
        bankName: 'HDFC Bank',
        bankAccountNumber: '50100234567890',
        bankIfsc: 'HDFC0001234',
        pfNumber: '101234567890',
        esiNumber: '31001234560000001',
        pfEligible: 'YES',
        esiEligible: 'YES',
        shiftName: shifts[0]?.name || 'General Shift',
        allowMultipleCheckIn: 'YES',
        allowRemoteCheckIn: 'NO',
        ignoreAttendance: 'NO'
      },
      {
        employeeCode: 'SK-102',
        firstName: 'Priya',
        lastName: 'Verma',
        email: 'priya.verma@example.com',
        phone: '9876543211',
        companyName: defaultCompanyName,
        officeName: secondOfficeName,
        department: departments[1]?.name || 'Accounts',
        designation: designations[1]?.name || 'Accountant',
        reportingManagerCode: 'SK-101',
        joiningDate: '2024-02-01',
        dateOfBirth: '1998-09-12',
        gender: 'FEMALE',
        employmentType: 'FULL_TIME',
        grossSalary: 28000,
        perKmRate: 3.5,
        panNumber: 'FGHIJ5678K',
        aadharNumber: '987654321098',
        bankName: 'State Bank of India',
        bankAccountNumber: '308945612345',
        bankIfsc: 'SBIN0001234',
        pfNumber: '109876543210',
        esiNumber: '',
        pfEligible: 'YES',
        esiEligible: 'NO',
        shiftName: shifts[0]?.name || 'General Shift',
        allowMultipleCheckIn: 'YES',
        allowRemoteCheckIn: 'NO',
        ignoreAttendance: 'NO'
      }
    ];

    sampleRows.forEach((rowData, idx) => {
      const row = sheet.addRow(rowData);
      row.height = 22;
      const isEven = idx % 2 === 0;
      row.eachCell((cell, colNum) => {
        cell.font = { name: 'Segoe UI', size: 10 };
        cell.alignment = { vertical: 'middle', horizontal: colNum === 1 || colNum === 4 || colNum === 15 ? 'right' : 'left' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };
        if (!isEven) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
      });
    });

    // ─── TAB 2: Instructions & Reference Values ───
    const refSheet = workbook.addWorksheet('Instructions & Reference');
    refSheet.views = [{ state: 'frozen', ySplit: 1 }];

    refSheet.columns = [
      { header: 'Category', key: 'category', width: 25 },
      { header: 'Available System Values (Copy & Paste to Template)', key: 'values', width: 60 },
      { header: 'Important Instructions & Rules', key: 'rules', width: 50 }
    ];

    const refHeader = refSheet.getRow(1);
    refHeader.height = 28;
    refHeader.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } };
      cell.font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle' };
    });

    const refData = [
      {
        category: 'User Account Linking (Automatic)',
        values: 'Case 1: Employee already exists -> Skipped & Reported\nCase 2: User exists (No employee) -> Linked to existing user\nCase 3: User does not exist -> Creates new login user & employee',
        rules: 'Provide valid Email to link existing login accounts or create new accounts. Default password for new users is "Welcome@123".'
      },
      {
        category: 'Companies',
        values: companies.map(c => c.name).join(', ') || 'N/A',
        rules: 'Must match an existing active company name exactly.'
      },
      {
        category: 'Offices / Branches',
        values: offices.map(o => o.name).join(', ') || 'N/A',
        rules: 'UP branches (Agra, Lucknow, Varanasi) automatically default to ₹3.5/km rate if Per KM Rate is left blank.'
      },
      {
        category: 'Departments',
        values: departments.map(d => d.name).join(', ') || 'N/A',
        rules: 'If a department name is new, the system will automatically create it.'
      },
      {
        category: 'Designations',
        values: designations.map(d => d.name).join(', ') || 'N/A',
        rules: 'If a designation name is new, the system will automatically create it.'
      },
      {
        category: 'Shifts',
        values: shifts.map(s => `${s.name} (${s.startTime}-${s.endTime})`).join(', ') || 'N/A',
        rules: 'Leave blank to use the company default active shift.'
      },
      {
        category: 'Employment Types',
        values: 'FULL_TIME, PART_TIME, CONTRACT, INTERN, PROBATION',
        rules: 'Default is FULL_TIME.'
      },
      {
        category: 'Genders',
        values: 'MALE, FEMALE, OTHER',
        rules: 'Case-insensitive.'
      },
      {
        category: 'PAN Number Format',
        values: 'ABCDE1234F (5 letters, 4 numbers, 1 letter)',
        rules: 'Automatically converted to uppercase. Cannot duplicate.'
      },
      {
        category: 'Aadhaar Number Format',
        values: '123456789012 (Exactly 12 digits)',
        rules: 'Spaces are automatically removed.'
      },
      {
        category: 'IFSC Code Format',
        values: 'HDFC0001234 (4 letters, 0, 6 characters)',
        rules: 'Automatically converted to uppercase.'
      }
    ];

    refData.forEach(r => {
      const row = refSheet.addRow(r);
      row.height = 36;
      row.eachCell(cell => {
        cell.alignment = { vertical: 'top', wrapText: true };
        cell.font = { name: 'Segoe UI', size: 10 };
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Employee_Import_Template.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  },

  /**
   * Imports employees from an uploaded file (XLSX, XLS, CSV).
   * Robust handling for:
   * - Case 1: Employee record already exists -> flagged as SKIPPED.
   * - Case 2: User exists but has no active employee -> linked to existing user.
   * - Case 3: User does not exist -> creates new User and Employee record.
   * - Gracefully creates Department/Designation if missing.
   * - Assigns default shifts and salary assignments if salary is provided.
   */
  async importEmployees(tenantId: string, fileBuffer: Buffer, fileName: string): Promise<ImportSummaryResult> {
    // 1. Parse File rows using SheetJS
    const workbook = XLSX.read(fileBuffer, { type: 'buffer', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    if (!worksheet) {
      throw new Error('The uploaded spreadsheet contains no sheets or data.');
    }

    const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });
    if (!rawRows || rawRows.length === 0) {
      throw new Error('The uploaded file is empty. Please add employee data using the provided template.');
    }

    // 2. Fetch all organizational lookups for the tenant in parallel
    const [
      companies,
      offices,
      departments,
      designations,
      shifts,
      roles,
      existingEmployees,
      existingUsers,
      defaultSalaryStructure
    ] = await Promise.all([
      prisma.company.findMany({ where: { tenantId, isActive: true } }),
      prisma.office.findMany({ where: { company: { tenantId }, isActive: true }, include: { company: true } }),
      prisma.department.findMany({ where: { companies: { some: { tenantId } }, isActive: true } }),
      prisma.designation.findMany({ where: { tenantId, isActive: true } }),
      prisma.shift.findMany({ where: { tenantId, isActive: true } }),
      prisma.role.findMany({ where: { tenantId } }),
      prisma.employee.findMany({
        where: { tenantId, status: { not: 'EXITED' } },
        select: { id: true, employeeCode: true, email: true, firstName: true, lastName: true, userId: true }
      }),
      prisma.user.findMany({
        where: { tenantId },
        include: { employee: { select: { id: true, status: true } } }
      }),
      prisma.salaryStructure.findFirst({
        where: { tenantId, isActive: true },
        orderBy: { createdAt: 'asc' }
      })
    ]);

    // Fast In-Memory Lookup Maps (Keyed by lowercase normalized string)
    const companyMap = new Map<string, any>();
    companies.forEach(c => {
      companyMap.set(norm(c.name), c);
      if (c.code) companyMap.set(norm(c.code), c);
    });

    const officeMap = new Map<string, any>();
    offices.forEach(o => {
      officeMap.set(norm(o.name), o);
    });

    const deptMap = new Map<string, any>();
    departments.forEach(d => {
      deptMap.set(norm(d.name), d);
    });

    const desigMap = new Map<string, any>();
    designations.forEach(d => {
      desigMap.set(norm(d.name), d);
    });

    const shiftMap = new Map<string, any>();
    shifts.forEach(s => {
      shiftMap.set(norm(s.name), s);
    });

    const empByCode = new Map<string, any>();
    const empByEmail = new Map<string, any>();
    const empByUserId = new Map<string, any>();

    existingEmployees.forEach(e => {
      if (e.employeeCode) empByCode.set(norm(e.employeeCode), e);
      if (e.email) empByEmail.set(norm(e.email), e);
      if (e.userId) empByUserId.set(e.userId, e);
    });

    const userByEmail = new Map<string, any>();
    existingUsers.forEach(u => {
      if (u.email) userByEmail.set(norm(u.email), u);
    });

    const employeeRole = roles.find(r => r.name?.toLowerCase() === 'employee') || roles[0];

    // Default Fallbacks
    const fallbackCompany = companies[0];
    const fallbackOffice = offices[0];
    const fallbackShift = shifts.find(s => s.isDefault) || shifts[0];

    // 3. Process Each Row
    const results: ImportDetailItem[] = [];
    let importedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < rawRows.length; i++) {
      const raw = rawRows[i];
      const rowNumber = i + 2; // Row 1 is header in Excel

      // Normalize row keys (remove spaces, symbols, lowercase)
      const r: Record<string, any> = {};
      Object.keys(raw).forEach(key => {
        const cleanKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
        r[cleanKey] = raw[key];
      });

      // Extract & Normalize Data
      const firstName = String(r['firstname'] || r['first'] || '').trim();
      const lastName = String(r['lastname'] || r['last'] || '').trim();
      const rawCode = String(r['employeecode'] || r['code'] || r['empid'] || '').trim();
      const email = String(r['email'] || '').trim().toLowerCase();
      const phone = String(r['phone'] || r['mobile'] || '').replace(/[^0-9]/g, '');

      // Check if entire row is empty
      if (!firstName && !lastName && !email && !rawCode) {
        continue; // Skip blank trailing rows
      }

      const displayName = `${firstName} ${lastName}`.trim() || 'Unnamed';

      // ─── VALIDATION: First & Last Name are mandatory ───
      if (!firstName || !lastName) {
        failedCount++;
        results.push({
          row: rowNumber,
          employeeCode: rawCode || undefined,
          name: displayName,
          email: email || undefined,
          status: 'FAILED',
          action: 'VALIDATION_ERROR',
          message: 'Both First Name and Last Name are required.'
        });
        continue;
      }

      try {
        // Generate or normalize Employee Code
        let empCode = rawCode.toUpperCase();
        if (!empCode) {
          // Auto-generate employee code if missing (e.g. SK-YYYY-ROW)
          empCode = `EMP-${new Date().getFullYear()}-${String(rowNumber).padStart(4, '0')}`;
        }

        // ─────────────────────────────────────────────────────────────
        // CASE 1: Employee record ALREADY EXISTS
        // ─────────────────────────────────────────────────────────────
        const existingEmp = (empCode ? empByCode.get(norm(empCode)) : null) ||
                            (email ? empByEmail.get(norm(email)) : null);

        if (existingEmp) {
          skippedCount++;
          results.push({
            row: rowNumber,
            employeeCode: existingEmp.employeeCode || empCode,
            name: `${existingEmp.firstName} ${existingEmp.lastName}`,
            email: existingEmp.email || email || undefined,
            status: 'SKIPPED',
            action: 'ALREADY_EXISTS',
            message: `Employee record already exists with code ${existingEmp.employeeCode} (${existingEmp.firstName} ${existingEmp.lastName})`
          });
          continue;
        }

        // ─────────────────────────────────────────────────────────────
        // CASE 2 & 3: Resolve or Create USER Account
        // ─────────────────────────────────────────────────────────────
        let targetUserId: string;
        let importAction: 'CREATED_USER_AND_EMPLOYEE' | 'LINKED_EXISTING_USER';
        let actionMessage: string;

        const existingUser = email ? userByEmail.get(norm(email)) : null;

        if (existingUser) {
          // CASE 2: User exists
          // Check if this user already has an active employee
          if (existingUser.employee && existingUser.employee.status !== 'EXITED') {
            skippedCount++;
            results.push({
              row: rowNumber,
              employeeCode: empCode,
              name: displayName,
              email: email,
              status: 'SKIPPED',
              action: 'ALREADY_EXISTS',
              message: `User account "${email}" is already linked to an existing employee profile.`
            });
            continue;
          }

          targetUserId = existingUser.id;
          importAction = 'LINKED_EXISTING_USER';
          actionMessage = `Connected to existing user account (${email})`;
        } else {
          // CASE 3: User does NOT exist -> Create new user
          const userEmail = email || `${empCode.toLowerCase()}@cityscene.local`;
          const defaultPassword = 'Welcome@123';
          const passwordHash = await bcrypt.hash(defaultPassword, 12);

          const newUser = await prisma.user.create({
            data: {
              tenantId,
              email: userEmail,
              passwordHash,
              firstName,
              lastName,
              isActive: true
            }
          });

          targetUserId = newUser.id;
          userByEmail.set(norm(userEmail), newUser);

          // Assign default employee role if available
          if (employeeRole) {
            await prisma.userRole.create({
              data: {
                userId: newUser.id,
                roleId: employeeRole.id
              }
            });
          }

          importAction = 'CREATED_USER_AND_EMPLOYEE';
          actionMessage = `Created new login user (${userEmail}) and onboarded employee profile`;
        }

        // ─── Resolve Organization Entities ───
        const companyInput = String(r['companyname'] || r['company'] || '').trim();
        const matchedCompany = (companyInput ? companyMap.get(norm(companyInput)) : null) || fallbackCompany;
        const companyId = matchedCompany?.id || null;

        const officeInput = String(r['officename'] || r['office'] || r['branch'] || '').trim();
        let matchedOffice = officeInput ? officeMap.get(norm(officeInput)) : null;
        if (!matchedOffice && officeInput) {
          // Fuzzy match on branch name
          for (const [oKey, oVal] of officeMap.entries()) {
            if (oKey.includes(norm(officeInput)) || norm(officeInput).includes(oKey)) {
              matchedOffice = oVal;
              break;
            }
          }
        }
        if (!matchedOffice) matchedOffice = fallbackOffice;
        const officeId = matchedOffice?.id || null;

        // Department (Auto-create if not present)
        const deptInput = String(r['department'] || r['dept'] || '').trim();
        let departmentId: string | null = null;
        if (deptInput) {
          let dept = deptMap.get(norm(deptInput));
          if (!dept) {
            dept = await prisma.department.create({
              data: {
                name: deptInput,
                officeId: officeId || undefined,
                ...(companyId ? { companies: { connect: { id: companyId } } } : {})
              }
            });
            deptMap.set(norm(deptInput), dept);
          }
          departmentId = dept.id;
        }

        // Designation (Auto-create if not present)
        const desigInput = String(r['designation'] || r['designationname'] || r['role'] || '').trim();
        let designationId: string | null = null;
        if (desigInput) {
          let desig = desigMap.get(norm(desigInput));
          if (!desig) {
            desig = await prisma.designation.create({
              data: {
                tenantId,
                name: desigInput
              }
            });
            desigMap.set(norm(desigInput), desig);
          }
          designationId = desig.id;
        }

        // Reporting Manager
        const managerInput = String(r['reportingmanagercode'] || r['manager'] || r['reportingto'] || '').trim();
        let reportingManagerId: string | null = null;
        if (managerInput) {
          const mEmp = empByCode.get(norm(managerInput)) || empByEmail.get(norm(managerInput));
          if (mEmp) reportingManagerId = mEmp.id;
        }

        // Shift
        const shiftInput = String(r['shiftname'] || r['shift'] || '').trim();
        let shiftId = shiftInput ? shiftMap.get(norm(shiftInput))?.id : null;
        if (!shiftId) shiftId = fallbackShift?.id || null;

        // Statutory & Details
        const rawPan = String(r['pannumber'] || r['pan'] || '').trim().toUpperCase();
        const panNumber = (rawPan && /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(rawPan)) ? rawPan : (rawPan || null);

        const rawAadhaar = String(r['aadharnumber'] || r['aadhaar'] || '').replace(/[^0-9]/g, '');
        const aadharNumber = (rawAadhaar && rawAadhaar.length === 12) ? rawAadhaar : (rawAadhaar || null);

        const bankName = String(r['bankname'] || r['bank'] || '').trim() || null;
        const bankAccountNumber = String(r['bankaccountnumber'] || r['accountnumber'] || r['accountno'] || '').trim() || null;
        const rawIfsc = String(r['bankifsc'] || r['ifsc'] || r['ifsccode'] || '').trim().toUpperCase();
        const bankIfsc = rawIfsc || null;

        const pfNumber = String(r['pfnumber'] || r['uan'] || r['pfuannumber'] || '').trim() || null;
        const esiNumber = String(r['esinumber'] || r['esi'] || r['esipnumber'] || '').trim() || null;
        const pfEligible = parseBoolValue(r['pfeligible'], true);
        const esiEligible = parseBoolValue(r['esieligible'], true);

        // Per KM Rate with intelligent regional default
        let perKmRate = r['perkmrate'] ? parseFloat(String(r['perkmrate'])) : null;
        if (!perKmRate || isNaN(perKmRate) || perKmRate <= 0) {
          perKmRate = resolveEmployeePerKmRate({ office: matchedOffice });
        }

        // Dates
        const joiningDate = parseDateValue(r['joiningdate'] || r['doj']) || new Date();
        const dateOfBirth = parseDateValue(r['dateofbirth'] || r['dob']) || null;

        // Gender & Employment Type
        let gender: Gender | null = null;
        const gStr = String(r['gender'] || '').trim().toUpperCase();
        if (gStr === 'MALE' || gStr === 'M') gender = 'MALE';
        else if (gStr === 'FEMALE' || gStr === 'F') gender = 'FEMALE';
        else if (gStr === 'OTHER' || gStr === 'O') gender = 'OTHER';

        let employmentType: EmploymentType = 'FULL_TIME';
        const empTypeStr = String(r['employmenttype'] || '').trim().toUpperCase();
        if (['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN', 'PROBATION'].includes(empTypeStr)) {
          employmentType = empTypeStr as EmploymentType;
        }

        const allowMultipleCheckIn = parseBoolValue(r['allowmultiplecheckin'], true);
        const allowRemoteCheckIn = parseBoolValue(r['allowremotecheckin'], false);
        const ignoreAttendance = parseBoolValue(r['ignoreattendance'], false);

        // ─── Create Employee Record in Database ───
        const createdEmployee = await prisma.employee.create({
          data: {
            tenantId,
            userId: targetUserId,
            employeeCode: empCode,
            firstName,
            lastName,
            email: email || undefined,
            phone: phone || undefined,
            primaryCompanyId: companyId,
            officeId,
            departmentId,
            designationId,
            reportingManagerId,
            joiningDate,
            dateOfBirth,
            gender,
            employmentType,
            status: 'ACTIVE',
            panNumber,
            aadharNumber,
            bankName,
            bankAccountNumber,
            bankIfsc,
            pfNumber,
            esiNumber,
            pfEligible,
            esiEligible,
            perKmRate,
            allowMultipleCheckIn,
            allowRemoteCheckIn,
            ignoreAttendance
          }
        });

        // Create EmployeeCompany junction
        if (companyId) {
          await prisma.employeeCompany.create({
            data: {
              employeeId: createdEmployee.id,
              companyId,
              isPrimary: true
            }
          });
        }

        // Assign Shift
        if (shiftId) {
          await prisma.shiftAssignment.create({
            data: {
              employeeId: createdEmployee.id,
              shiftId,
              startDate: joiningDate
            }
          });
        }

        // Assign Gross Salary Structure if salary provided
        const rawSalary = r['grosssalary'] || r['salary'] || r['basesalary'];
        const salaryVal = rawSalary ? parseFloat(String(rawSalary)) : 0;
        if (salaryVal > 0) {
          let structId = defaultSalaryStructure?.id;
          if (!structId) {
            // Create default standard structure if missing
            const newStruct = await prisma.salaryStructure.create({
              data: {
                tenantId,
                name: 'Standard Company Structure',
                companyId: companyId || undefined,
                components: [
                  { name: 'Basic', type: 'earning', calcType: 'percentage', value: 50 },
                  { name: 'HRA', type: 'earning', calcType: 'percentage', value: 35 },
                  { name: 'Conveyance', type: 'earning', calcType: 'percentage', value: 15 },
                  { name: 'PF', type: 'deduction', calcType: 'percentage', value: 24, baseComponent: 'Basic', capLimit: 25000 },
                  { name: 'ESI', type: 'deduction', calcType: 'percentage', value: 4, baseComponent: 'Gross', capLimit: 21000 }
                ]
              }
            });
            structId = newStruct.id;
          }

          await prisma.salaryStructureAssignment.create({
            data: {
              employeeId: createdEmployee.id,
              salaryStructureId: structId,
              baseSalary: encrypt(salaryVal.toString()),
              effectiveFrom: joiningDate,
              isActive: true
            }
          });
        }

        // Create Initial History Entry
        await prisma.employeeHistory.create({
          data: {
            employeeId: createdEmployee.id,
            fieldChanged: 'ONBOARDED_VIA_IMPORT',
            newValue: JSON.stringify({
              action: importAction,
              company: matchedCompany?.name,
              office: matchedOffice?.name,
              code: empCode
            }),
            effectiveDate: new Date()
          }
        });

        // Update in-memory lookup cache to handle subsequent rows in same batch
        empByCode.set(norm(empCode), createdEmployee);
        if (email) empByEmail.set(norm(email), createdEmployee);
        empByUserId.set(targetUserId, createdEmployee);

        importedCount++;
        results.push({
          row: rowNumber,
          employeeCode: empCode,
          name: displayName,
          email: email || undefined,
          status: 'IMPORTED',
          action: importAction,
          message: actionMessage
        });
      } catch (rowErr: any) {
        console.error(`Error importing row ${rowNumber}:`, rowErr);
        failedCount++;
        results.push({
          row: rowNumber,
          employeeCode: rawCode || undefined,
          name: displayName,
          email: email || undefined,
          status: 'FAILED',
          action: 'SYSTEM_ERROR',
          message: rowErr.message || 'Failed to process employee record.'
        });
      }
    }

    return {
      total: rawRows.length,
      imported: importedCount,
      skipped: skippedCount,
      failed: failedCount,
      details: results
    };
  }
};
