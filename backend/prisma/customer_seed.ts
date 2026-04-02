import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting Client Seeding for SUNSHINE SOLUTION SERVICES...');

  // 1. Create Tenant
  const tenant = await prisma.tenant.upsert({
    where: { domain: 'sunshine.local' },
    update: {},
    create: {
      name: 'Sunshine Solution Services',
      domain: 'sunshine.local',
      settings: {
        probationPeriodDays: 180,
        geofenceRadiusMeters: 500,
        noticePeriodDays: 30,
        leaveYearStartMonth: 1,
        documentExpiryTracking: false,
        emailNotifications: false,
      },
    },
  });
  console.log('  ✅ Tenant:', tenant.name);

  // 2. Create Roles (Top-down)
  const [roleSuperAdmin, roleHR, roleManager, roleEmployee] = await Promise.all([
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Super Admin' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Super Admin', scope: 'TENANT', isSuperHR: true, isSystem: true, permissions: ['tenant:manage', 'employee:create', 'employee:edit', 'leave:manage', 'attendance:manage', 'salary:view'] }
    }),
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'HR Manager' } },
      update: {},
      create: { tenantId: tenant.id, name: 'HR Manager', scope: 'COMPANY', isSuperHR: false, isSystem: true, permissions: ['employee:create', 'employee:edit', 'leave:manage', 'attendance:manage', 'salary:view'] }
    }),
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Manager' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Manager', scope: 'OFFICE', isSystem: true, permissions: ['leave:approve', 'attendance:approve'] }
    }),
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Employee' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Employee', scope: 'OFFICE', isSystem: true, permissions: [] }
    }),
  ]);

  // 3. Create Company
  const company = await prisma.company.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'SUNSHINE' } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'SUNSHINE SOLUTION SERVICES',
      code: 'SUNSHINE',
      address: 'F-603,6th Floor Metro Plaza, Near Ajmeri Puliya, Gopalbadi, Jaipur (Rajasthan)',
    },
  });

  // 4. Create Office
  const office = await prisma.office.upsert({
    where: { id: company.id + '-jhq' },
    update: {},
    create: {
      id: company.id + '-jhq',
      companyId: company.id,
      name: 'Jaipur Head Office',
      code: 'JHQ',
      address: 'F-603,6th Floor Metro Plaza, Near Ajmeri Puliya, Gopalbadi, Jaipur (Rajasthan)',
      city: 'Jaipur',
      state: 'Rajasthan',
      country: 'India',
      geofenceRadius: 500,
    },
  });

  // 5. Create Departments
  const deptMap: Record<string, any> = {};
  for (const code of ['Back Office', 'Accounts', 'MIS', 'Admin', 'Payroll', 'HR']) {
    const d = await prisma.department.upsert({
      where: { id: `sunshine-dept-${code.replace(/\s+/g, '-').toLowerCase()}` },
      update: {},
      create: { id: `sunshine-dept-${code.replace(/\s+/g, '-').toLowerCase()}`, companyId: company.id, name: code, code: code.substring(0, 3).toUpperCase() },
    });
    deptMap[code] = d.id;
  }

  // 6. Create Designations
  const desigMap: Record<string, any> = {};
  const desigNames = ['Director', 'Executive', 'Junior Accountant', 'MIS Executive', 'Office Boy', 'Payroll Executive', 'Sr. Accountant', 'Sr.Hr Executive', 'Sr.Payroll Executive'];
  for (let i = 0; i < desigNames.length; i++) {
    const d = await prisma.designation.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: desigNames[i] } },
      update: {},
      create: { tenantId: tenant.id, name: desigNames[i], level: i === 0 ? 1 : 5 },
    });
    desigMap[desigNames[i]] = d.id;
  }

  // 7. Create Standard Leave Types (Fixing issue #5 for new tenants)
  const leaveTypes = await Promise.all([
    prisma.leaveType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'PL' } }, update: {}, create: { tenantId: tenant.id, name: 'Paid Leave', code: 'PL', maxDaysPerYear: 18, isCarryForward: true } }),
    prisma.leaveType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'CL' } }, update: {}, create: { tenantId: tenant.id, name: 'Casual Leave', code: 'CL', maxDaysPerYear: 12, isCarryForward: false } }),
    prisma.leaveType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'SL' } }, update: {}, create: { tenantId: tenant.id, name: 'Sick Leave', code: 'SL', maxDaysPerYear: 12, isCarryForward: false } }),
    prisma.leaveType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'CO' } }, update: {}, create: { tenantId: tenant.id, name: 'Compensatory Off', code: 'CO', isCompOff: true } }),
  ]);
  const plLeaveTypeId = leaveTypes.find(l => l.code === 'PL')!.id;

  // 8. Create Default Shift (09:30 to 18:30)
  const shift = await prisma.shift.upsert({
    where: { id: 'sunshine-default-shift' },
    update: {},
    create: {
      id: 'sunshine-default-shift',
      tenantId: tenant.id,
      companyId: company.id,
      officeId: office.id,
      name: 'General Shift - Sunshine',
      startTime: '09:30',
      endTime: '18:30',
      checkInBufferMin: 30,
      checkOutBufferMin: 30,
      lateThresholdMin: 30,
      isDefault: true,
    },
  });

  // 9. Create Employees from Top to Bottom
  const pwHash = await bcrypt.hash('password123', 10);

  // A. Top Level: Balwan Singh Yadav (CEO / Director)
  const balwanUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: 'balwan@sunshinesolution.in' } },
    update: {}, create: { tenantId: tenant.id, email: 'balwan@sunshinesolution.in', passwordHash: pwHash, firstName: 'Balwan', lastName: 'Singh Yadav' }
  });
  const balwanEmp = await prisma.employee.upsert({
    where: { tenantId_employeeCode: { tenantId: tenant.id, employeeCode: 'EMP-000' } },
    update: {},
    create: {
      tenantId: tenant.id, userId: balwanUser.id, employeeCode: 'EMP-000', firstName: 'Balwan', lastName: 'Singh Yadav', email: 'balwan@sunshinesolution.in',
      primaryCompanyId: company.id, officeId: office.id, departmentId: deptMap['Admin'], designationId: desigMap['Director'], employmentType: 'FULL_TIME', status: 'ACTIVE'
    }
  });

  // B. Mid Level: Dharmendra Singh (Admin/HR) and Nitesh Baleshara (Sr. Accountant)
  const dharmendraUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: 'hr@sunshinesolution.in' } },
    update: {}, create: { tenantId: tenant.id, email: 'hr@sunshinesolution.in', passwordHash: pwHash, firstName: 'Dharmendra', lastName: 'Singh' }
  });
  const dharmendraEmp = await prisma.employee.upsert({
    where: { tenantId_employeeCode: { tenantId: tenant.id, employeeCode: '57902' } },
    update: {},
    create: {
      tenantId: tenant.id, userId: dharmendraUser.id, employeeCode: '57902', firstName: 'Dharmendra', lastName: 'Singh', email: 'hr@sunshinesolution.in',
      primaryCompanyId: company.id, officeId: office.id, departmentId: deptMap['HR'], designationId: desigMap['Sr.Hr Executive'], 
      reportingManagerId: balwanEmp.id, employmentType: 'FULL_TIME', status: 'ACTIVE'
    }
  });

  const niteshUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: 'nitesh@sunshinesolution.in' } },
    update: {}, create: { tenantId: tenant.id, email: 'nitesh@sunshinesolution.in', passwordHash: pwHash, firstName: 'Nitesh', lastName: 'Baleshara' }
  });
  const niteshEmp = await prisma.employee.upsert({
    where: { tenantId_employeeCode: { tenantId: tenant.id, employeeCode: '64885' } },
    update: {},
    create: {
      tenantId: tenant.id, userId: niteshUser.id, employeeCode: '64885', firstName: 'Nitesh', lastName: 'Baleshara', email: 'nitesh@sunshinesolution.in',
      primaryCompanyId: company.id, officeId: office.id, departmentId: deptMap['Accounts'], designationId: desigMap['Sr. Accountant'], 
      reportingManagerId: balwanEmp.id, employmentType: 'FULL_TIME', status: 'ACTIVE'
    }
  });

  // C. Lower Level Employees
  const employeesData = [
    { code: '74076', f: 'Vanshika', l: 'Badaya', dpt: 'Back Office', des: 'Executive', rm: dharmendraEmp.id, pl: 0 },
    { code: '74131', f: 'Tejpal', l: 'Sain', dpt: 'Back Office', des: 'Executive', rm: dharmendraEmp.id, pl: 0 },
    { code: '67798', f: 'Yuvraj', l: 'Singh', dpt: 'Accounts', des: 'Junior Accountant', rm: niteshEmp.id, pl: 18 },
    { code: '72486', f: 'Kamlesh', l: 'Sharma', dpt: 'Accounts', des: 'Junior Accountant', rm: niteshEmp.id, pl: 0 },
    { code: '71560', f: 'Ravi', l: 'Sharma', dpt: 'MIS', des: 'MIS Executive', rm: dharmendraEmp.id, pl: 0 },
    { code: '70475', f: 'Ravi', l: 'Gurjar', dpt: 'Admin', des: 'Office Boy', rm: dharmendraEmp.id, pl: 0 },
    { code: '67930', f: 'Kamal', l: 'Sharma', dpt: 'Payroll', des: 'Payroll Executive', rm: dharmendraEmp.id, pl: 18 },
    { code: '68127', f: 'Sarvesh', l: 'Sharma', dpt: 'Payroll', des: 'Payroll Executive', rm: dharmendraEmp.id, pl: 18 },
    { code: '68914', f: 'Gitika', l: 'Panwar', dpt: 'Payroll', des: 'Payroll Executive', rm: dharmendraEmp.id, pl: 0 },
    { code: '57459', f: 'Pooja Kanwar', l: 'Gour', dpt: 'Payroll', des: 'Sr.Payroll Executive', rm: dharmendraEmp.id, pl: 18 },
    { code: '56961', f: 'Abhay Singh', l: 'Solanki', dpt: 'Payroll', des: 'Sr.Payroll Executive', rm: dharmendraEmp.id, pl: 18 },
  ];

  for (const emp of employeesData) {
    const email = `${emp.f.toLowerCase().replace(/\s+/g, '')}.${emp.l.toLowerCase().replace(/\s+/g, '')}@sunshinesolution.in`;
    
    // Create User record so they can log in
    const user = await prisma.user.upsert({
      where: { tenantId_email: { tenantId: tenant.id, email } },
      update: {},
      create: { tenantId: tenant.id, email, passwordHash: pwHash, firstName: emp.f, lastName: emp.l }
    });

    // Assign 'Employee' Role Default
    await prisma.userRole.upsert({
      where: { userId_roleId_companyId_officeId: { userId: user.id, roleId: roleEmployee.id, companyId: company.id, officeId: office.id } },
      update: {}, create: { userId: user.id, roleId: roleEmployee.id, companyId: company.id, officeId: office.id }
    });

    const created = await prisma.employee.upsert({
      where: { tenantId_employeeCode: { tenantId: tenant.id, employeeCode: emp.code } },
      update: { userId: user.id, email }, // Update in case of re-run
      create: {
        tenantId: tenant.id, userId: user.id, employeeCode: emp.code, firstName: emp.f, lastName: emp.l, email,
        primaryCompanyId: company.id, officeId: office.id, departmentId: deptMap[emp.dpt], designationId: desigMap[emp.des],
        reportingManagerId: emp.rm, employmentType: 'FULL_TIME', status: 'ACTIVE'
      }
    });

    // Create Leave Balances
    if (emp.pl > 0) {
      await prisma.leaveAllocation.upsert({
        where: { employeeId_leaveTypeId_year: { employeeId: created.id, leaveTypeId: plLeaveTypeId, year: new Date().getFullYear() } },
        update: {}, create: { tenantId: tenant.id, employeeId: created.id, leaveTypeId: plLeaveTypeId, year: new Date().getFullYear(), allocated: emp.pl, balance: emp.pl }
      });
    }

    // Set shift
    await prisma.shiftAssignment.create({ data: { employeeId: created.id, shiftId: shift.id, startDate: new Date('2024-01-01') } }).catch(() => {});
  }

  // Set shifts & leaves for managers
  for (const manager of [balwanEmp, dharmendraEmp, niteshEmp]) {
    await prisma.shiftAssignment.create({ data: { employeeId: manager.id, shiftId: shift.id, startDate: new Date('2024-01-01') } }).catch(() => {});
    await prisma.leaveAllocation.upsert({
      where: { employeeId_leaveTypeId_year: { employeeId: manager.id, leaveTypeId: plLeaveTypeId, year: new Date().getFullYear() } },
      update: {}, create: { tenantId: tenant.id, employeeId: manager.id, leaveTypeId: plLeaveTypeId, year: new Date().getFullYear(), allocated: 18, balance: 18 }
    });
  }

  // Set roles mapping explicitly
  await prisma.userRole.upsert({ where: { userId_roleId_companyId_officeId: { userId: balwanUser.id, roleId: roleSuperAdmin.id, companyId: company.id, officeId: office.id } }, update: {}, create: { userId: balwanUser.id, roleId: roleSuperAdmin.id, companyId: company.id, officeId: office.id } });
  await prisma.userRole.upsert({ where: { userId_roleId_companyId_officeId: { userId: dharmendraUser.id, roleId: roleHR.id, companyId: company.id, officeId: office.id } }, update: {}, create: { userId: dharmendraUser.id, roleId: roleHR.id, companyId: company.id, officeId: office.id } });
  await prisma.userRole.upsert({ where: { userId_roleId_companyId_officeId: { userId: niteshUser.id, roleId: roleManager.id, companyId: company.id, officeId: office.id } }, update: {}, create: { userId: niteshUser.id, roleId: roleManager.id, companyId: company.id, officeId: office.id } });

  console.log('🎉 Sunshine Solution Services Seeding complete!');
  console.log('Login credentials:');
  console.log('  CEO: balwan@sunshinesolution.in');
  console.log('   HR: hr@sunshinesolution.in');
  console.log('   PW: password123');
}

main().catch((e) => { console.error('❌ Seeding failed:', e); process.exit(1); }).finally(async () => { await prisma.$disconnect(); });
