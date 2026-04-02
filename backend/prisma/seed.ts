import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // 1. Create Tenant
  const tenant = await prisma.tenant.upsert({
    where: { domain: 'mksolar.local' },
    update: {},
    create: {
      name: 'MK Solar Energy',
      domain: 'mksolar.local',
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

  // 2. Create Roles
  const roles = await Promise.all([
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Super Admin' } },
      update: {},
      create: {
        tenantId: tenant.id,
        name: 'Super Admin',
        description: 'Full access to all tenant data',
        scope: 'TENANT',
        isSuperHR: true,
        isSystem: true,
        permissions: [
          'tenant:manage', 'company:create', 'company:edit', 'company:delete',
          'office:create', 'office:edit', 'office:delete',
          'department:create', 'department:edit', 'department:delete',
          'designation:create', 'designation:edit', 'designation:delete',
          'employee:create', 'employee:edit', 'employee:transfer', 'employee:exit',
          'leave:manage', 'leave:approve',
          'attendance:manage', 'attendance:approve',
          'holiday:manage',
          'recruitment:manage',
          'payroll:manage', 'salary:view',
          'document:delete',
          'asset:manage',
          'travel:approve', 'expense:manage', 'expense:approve',
          'performance:manage',
          'audit:view',
        ],
      },
    }),
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'HR Manager' } },
      update: {},
      create: {
        tenantId: tenant.id,
        name: 'HR Manager',
        description: 'HR operations and employee management',
        scope: 'COMPANY',
        isSuperHR: false,
        isSystem: true,
        permissions: [
          'employee:create', 'employee:edit', 'employee:transfer', 'employee:exit',
          'leave:manage', 'leave:approve',
          'attendance:manage', 'attendance:approve',
          'holiday:manage', 'recruitment:manage',
          'payroll:manage', 'salary:view',
          'document:delete', 'asset:manage',
          'travel:approve', 'expense:manage', 'expense:approve',
          'performance:manage',
        ],
      },
    }),
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Manager' } },
      update: {},
      create: {
        tenantId: tenant.id,
        name: 'Manager',
        description: 'Team management and approvals',
        scope: 'OFFICE',
        isSystem: true,
        permissions: [
          'employee:edit',
          'leave:approve', 'attendance:approve',
          'travel:approve', 'expense:approve',
          'performance:manage',
        ],
      },
    }),
    prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Employee' } },
      update: {},
      create: {
        tenantId: tenant.id,
        name: 'Employee',
        description: 'Basic employee access',
        scope: 'OFFICE',
        isSystem: true,
        permissions: [],
      },
    }),
  ]);
  console.log('  ✅ Roles:', roles.map((r) => r.name).join(', '));

  // 3. Create Company
  const company = await prisma.company.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'MKS' } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'MK Solar Energy Pvt Ltd',
      code: 'MKS',
      address: 'Lucknow, UP, India',
    },
  });
  console.log('  ✅ Company:', company.name);

  // 4. Create Office
  const office = await prisma.office.upsert({
    where: { id: company.id + '-hq' },
    update: {},
    create: {
      id: company.id + '-hq',
      companyId: company.id,
      name: 'Head Office',
      code: 'HQ',
      address: 'Lucknow, UP',
      city: 'Lucknow',
      state: 'Uttar Pradesh',
      country: 'India',
      geofenceRadius: 500,
    },
  });
  console.log('  ✅ Office:', office.name);

  // 5. Create Departments
  const departments = await Promise.all([
    prisma.department.upsert({
      where: { id: 'dept-hr' },
      update: {},
      create: { id: 'dept-hr', companyId: company.id, name: 'Human Resources', code: 'HR' },
    }),
    prisma.department.upsert({
      where: { id: 'dept-eng' },
      update: {},
      create: { id: 'dept-eng', companyId: company.id, name: 'Engineering', code: 'ENG' },
    }),
    prisma.department.upsert({
      where: { id: 'dept-sales' },
      update: {},
      create: { id: 'dept-sales', companyId: company.id, name: 'Sales', code: 'SALES' },
    }),
    prisma.department.upsert({
      where: { id: 'dept-finance' },
      update: {},
      create: { id: 'dept-finance', companyId: company.id, name: 'Finance', code: 'FIN' },
    }),
  ]);
  console.log('  ✅ Departments:', departments.map((d) => d.name).join(', '));

  // 6. Create Designations
  const designations = await Promise.all([
    prisma.designation.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'CEO' } },
      update: {},
      create: { tenantId: tenant.id, name: 'CEO', level: 1 },
    }),
    prisma.designation.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'HR Manager' } },
      update: {},
      create: { tenantId: tenant.id, name: 'HR Manager', level: 3 },
    }),
    prisma.designation.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Software Engineer' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Software Engineer', level: 5 },
    }),
    prisma.designation.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Sales Executive' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Sales Executive', level: 5 },
    }),
  ]);

  // 7. Create Admin User
  const passwordHash = await bcrypt.hash('admin123', 12);
  const adminUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: 'admin@mksolar.local' } },
    update: {},
    create: {
      tenantId: tenant.id,
      email: 'admin@mksolar.local',
      passwordHash,
      firstName: 'Admin',
      lastName: 'User',
    },
  });
  console.log('  ✅ Admin user: admin@mksolar.local / admin123');

  // 8. Assign Super Admin role
  await prisma.userRole.upsert({
    where: {
      userId_roleId_companyId_officeId: {
        userId: adminUser.id,
        roleId: roles[0].id,
        companyId: company.id,
        officeId: office.id,
      },
    },
    update: {},
    create: {
      userId: adminUser.id,
      roleId: roles[0].id,
      companyId: company.id,
      officeId: office.id,
    },
  });

  // 9. Create Holiday Group
  const currentYear = new Date().getFullYear();
  const holidayGroup = await prisma.holidayGroup.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      name: `Standard Holidays ${currentYear}`,
      description: 'Default company holiday list',
    }
  }).catch(async () => await prisma.holidayGroup.findFirst({ where: { companyId: company.id } }));

  // 10. Create Holidays for current year
  const holidays = [
    { name: 'Republic Day', date: `${currentYear}-01-26` },
    { name: 'Holi', date: `${currentYear}-03-14` },
    { name: 'Independence Day', date: `${currentYear}-08-15` },
    { name: 'Gandhi Jayanti', date: `${currentYear}-10-02` },
    { name: 'Diwali', date: `${currentYear}-10-21` },
    { name: 'Christmas', date: `${currentYear}-12-25` },
  ];

  for (const h of holidays) {
    await prisma.holiday.create({
      data: {
        tenantId: tenant.id,
        companyId: company.id,
        holidayGroupId: holidayGroup?.id,
        name: h.name,
        date: new Date(h.date),
      },
    }).catch(() => {});
  }

  // 11. Create Default Shift
  const shift = await prisma.shift.upsert({
    where: { id: 'default-shift' },
    update: {},
    create: {
      id: 'default-shift',
      tenantId: tenant.id,
      companyId: company.id,
      officeId: office.id,
      name: 'General Shift',
      startTime: '09:00',
      endTime: '18:00',
      checkInBufferMin: 15,
      checkOutBufferMin: 15,
      lateThresholdMin: 30,
      isDefault: true,
    },
  });

  // 12. Create Admin Employee
  const adminEmployee = await prisma.employee.upsert({
    where: { tenantId_employeeCode: { tenantId: tenant.id, employeeCode: 'EMP001' } },
    update: {},
    create: {
      tenantId: tenant.id,
      userId: adminUser.id,
      employeeCode: 'EMP001',
      firstName: 'Admin',
      lastName: 'User',
      email: 'admin@mksolar.local',
      primaryCompanyId: company.id,
      officeId: office.id,
      departmentId: departments[0].id,
      designationId: designations[1].id,
      employmentType: 'FULL_TIME',
      status: 'ACTIVE',
      joiningDate: new Date('2024-01-01'),
      holidayGroupId: holidayGroup?.id,
    },
  });

  await prisma.shiftAssignment.create({
     data: {
        employeeId: adminEmployee.id,
        shiftId: shift.id,
        startDate: new Date('2024-01-01'),
     }
  }).catch(() => {});

  await prisma.employeeCompany.upsert({
    where: { employeeId_companyId: { employeeId: adminEmployee.id, companyId: company.id } },
    update: {},
    create: { employeeId: adminEmployee.id, companyId: company.id, isPrimary: true },
  });

  // 10. Create Leave Types
  const leaveTypes = await Promise.all([
    prisma.leaveType.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: 'CL' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Casual Leave', code: 'CL', maxDaysPerYear: 12, isCarryForward: false },
    }),
    prisma.leaveType.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: 'SL' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Sick Leave', code: 'SL', maxDaysPerYear: 12, isCarryForward: false },
    }),
    prisma.leaveType.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: 'EL' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Earned Leave', code: 'EL', maxDaysPerYear: 15, isCarryForward: true, maxCarryForward: 30 },
    }),
    prisma.leaveType.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: 'CO' } },
      update: {},
      create: { tenantId: tenant.id, name: 'Compensatory Off', code: 'CO', isCompOff: true },
    }),
  ]);

  // 11. Create Leave Allocations for admin
  const currentYearAllocation = new Date().getFullYear();
  for (const lt of leaveTypes.filter((l) => l.maxDaysPerYear)) {
    await prisma.leaveAllocation.upsert({
      where: { employeeId_leaveTypeId_year: { employeeId: adminEmployee.id, leaveTypeId: lt.id, year: currentYearAllocation } },
      update: {},
      create: {
        tenantId: tenant.id,
        employeeId: adminEmployee.id,
        leaveTypeId: lt.id,
        year: currentYearAllocation,
        allocated: lt.maxDaysPerYear!,
        balance: lt.maxDaysPerYear!,
      },
    });
  }

  // 12. Create Expense Types
  await Promise.all([
    prisma.expenseType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'LODGING' } }, update: {}, create: { tenantId: tenant.id, name: 'Lodging', code: 'LODGING' } }),
    prisma.expenseType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'MEALS' } }, update: {}, create: { tenantId: tenant.id, name: 'Meals', code: 'MEALS' } }),
    prisma.expenseType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'AIRFARE' } }, update: {}, create: { tenantId: tenant.id, name: 'Airfare', code: 'AIRFARE' } }),
    prisma.expenseType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'TRANSPORT' } }, update: {}, create: { tenantId: tenant.id, name: 'Ground Transport', code: 'TRANSPORT' } }),
    prisma.expenseType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'OFFICE_SUPPLIES' } }, update: {}, create: { tenantId: tenant.id, name: 'Office Supplies', code: 'OFFICE_SUPPLIES' } }),
    prisma.expenseType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'MISC' } }, update: {}, create: { tenantId: tenant.id, name: 'Miscellaneous', code: 'MISC' } }),
  ]);



  // 15. Create Default Salary Structure
  await prisma.salaryStructure.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      name: 'Standard CTC Structure',
      description: 'Default salary structure with Indian payroll components',
      components: {
        earnings: [
          { name: 'Basic Pay', code: 'BASIC', calcType: 'percentage', value: 40 },
          { name: 'HRA', code: 'HRA', calcType: 'percentage', value: 20 },
          { name: 'Special Allowance', code: 'SPECIAL', calcType: 'percentage', value: 25 },
          { name: 'Conveyance', code: 'CONVEYANCE', calcType: 'fixed', value: 1600 },
        ],
        deductions: [
          { name: 'EPF', code: 'EPF', calcType: 'percentage', value: 12, baseComponent: 'BASIC' },
          { name: 'Professional Tax', code: 'PT', calcType: 'fixed', value: 200 },
        ],
      },
    },
  }).catch(() => {});

  console.log('\n🎉 Seeding complete!');
  console.log('\n📝 Login credentials:');
  console.log('   Email: admin@mksolar.local');
  console.log('   Password: admin123');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
