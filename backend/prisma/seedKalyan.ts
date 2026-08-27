import { PrismaClient, EmploymentType, EmployeeStatus, Gender, AttendanceStatus, WorkflowStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function seed() {
  console.log('🌱 Starting database seed...');
  
  // Get existing Tenant, Company, Office
  const tenant = await prisma.tenant.findFirst();
  const company = await prisma.company.findFirst();
  const office = await prisma.office.findFirst();
  const employeeRole = await prisma.role.findFirst({ where: { name: 'Employee' } });
  
  if (!tenant || !company || !office || !employeeRole) {
    console.error('❌ Base data (Tenant/Company/Office/Role) not found. Run resetDB first.');
    return;
  }

  // Create Departments
  const devDept = await prisma.department.create({
    data: { officeId: office.id, name: 'Development' }
  });
  const salesDept = await prisma.department.create({
    data: { officeId: office.id, name: 'Sales' }
  });

  // Create Designations
  const devDesig = await prisma.designation.create({
    data: { tenantId: tenant.id, name: 'Software Engineer', level: 1 }
  });
  const salesDesig = await prisma.designation.create({
    data: { tenantId: tenant.id, name: 'Sales Executive', level: 1 }
  });

  // Create 5 Employees
  const pwHash = await bcrypt.hash('password123', 10);
  const employeesData = [
    { fn: 'John', ln: 'Doe', email: 'john@esunscopesolar.com', dept: devDept.id, desig: devDesig.id },
    { fn: 'Jane', ln: 'Smith', email: 'jane@esunscopesolar.com', dept: devDept.id, desig: devDesig.id },
    { fn: 'Alice', ln: 'Johnson', email: 'alice@esunscopesolar.com', dept: salesDept.id, desig: salesDesig.id },
    { fn: 'Bob', ln: 'Williams', email: 'bob@esunscopesolar.com', dept: salesDept.id, desig: salesDesig.id },
    { fn: 'Charlie', ln: 'Brown', email: 'charlie@esunscopesolar.com', dept: devDept.id, desig: devDesig.id },
  ];

  const employees = [];

  for (let i = 0; i < employeesData.length; i++) {
    const data = employeesData[i];
    
    // User
    const user = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: data.email,
        passwordHash: pwHash,
        firstName: data.fn,
        lastName: data.ln,
      }
    });

    // UserRole
    await prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: employeeRole.id,
        companyId: company.id,
        officeId: office.id
      }
    });

    // Employee
    const emp = await prisma.employee.create({
      data: {
        tenantId: tenant.id,
        userId: user.id,
        employeeCode: `EMP00${i + 1}`,
        firstName: data.fn,
        lastName: data.ln,
        email: data.email,
        primaryCompanyId: company.id,
        officeId: office.id,
        departmentId: data.dept,
        designationId: data.desig,
        employmentType: 'FULL_TIME',
        status: 'ACTIVE',
        joiningDate: new Date('2023-01-01'),
      }
    });
    
    // EmployeeCompany
    await prisma.employeeCompany.create({
      data: {
        employeeId: emp.id,
        companyId: company.id,
        isPrimary: true,
      }
    });

    employees.push(emp);
  }
  
  console.log(`✅ Created 5 Employees.`);

  // Create Attendance for the last 30 days
  console.log('📅 Generating Attendance for last 30 days...');
  const today = new Date();
  for (let d = 30; d >= 0; d--) {
    const date = new Date(today);
    date.setDate(date.getDate() - d);
    date.setHours(0,0,0,0);
    
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;

    for (const emp of employees) {
      if (isWeekend) {
        await prisma.attendance.create({
          data: {
            tenantId: tenant.id,
            employeeId: emp.id,
            date: date,
            status: 'WEEK_OFF',
            isManual: false
          }
        });
      } else {
        // Randomly present or absent (90% present)
        const isPresent = Math.random() > 0.1;
        if (isPresent) {
          const checkIn = new Date(date);
          checkIn.setHours(9, Math.floor(Math.random() * 30), 0);
          
          const checkOut = new Date(date);
          checkOut.setHours(17 + Math.floor(Math.random() * 2), Math.floor(Math.random() * 60), 0);
          
          await prisma.attendance.create({
            data: {
              tenantId: tenant.id,
              employeeId: emp.id,
              date: date,
              status: 'PRESENT',
              checkInTime: checkIn,
              checkOutTime: checkOut,
              workingHours: 8,
              isManual: false
            }
          });
        } else {
          await prisma.attendance.create({
            data: {
              tenantId: tenant.id,
              employeeId: emp.id,
              date: date,
              status: 'ABSENT',
              isManual: false
            }
          });
        }
      }
    }
  }

  // Create Payroll Run for previous month
  console.log('💰 Generating Payroll Data...');
  const lastMonthDate = new Date();
  lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
  const monthStr = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}`;
  
  const payrollRun = await prisma.payrollRun.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      month: monthStr,
      status: 'COMPLETED',
      employeeCount: 5,
    }
  });

  for (const emp of employees) {
    await prisma.salarySlip.create({
      data: {
        tenantId: tenant.id,
        payrollRunId: payrollRun.id,
        employeeId: emp.id,
        month: monthStr,
        earnings: JSON.stringify({ Basic: 50000, HRA: 20000 }),
        deductions: JSON.stringify({ PF: 1800, Tax: 2000 }),
        grossSalary: "70000",
        totalDeductions: "3800",
        netSalary: "66200",
        workingDays: 22,
        paidDays: 22,
      }
    });
  }

  // Generate some leaves and expenses
  console.log('🏖️ Generating Leave and Expenses...');
  const leaveType = await prisma.leaveType.create({
    data: {
      tenantId: tenant.id,
      name: 'Sick Leave',
      code: 'SL',
      maxDaysPerYear: 12
    }
  });

  for (const emp of employees) {
    await prisma.leaveAllocation.create({
      data: {
        tenantId: tenant.id,
        employeeId: emp.id,
        leaveTypeId: leaveType.id,
        year: 2026, // hardcoded for demo
        allocated: 12,
        balance: 10,
        used: 2
      }
    });
  }

  const expenseType = await prisma.expenseType.create({
    data: {
      tenantId: tenant.id,
      name: 'Travel',
      code: 'TRV'
    }
  });

  await prisma.expenseClaim.create({
    data: {
      tenantId: tenant.id,
      employeeId: employees[0].id,
      title: 'Client Meeting Trip',
      totalAmount: 1500,
      workflowStatus: 'COMPLETED',
      items: {
        create: [
          { expenseTypeId: expenseType.id, amount: 1500, date: new Date() }
        ]
      }
    }
  });

  console.log('✅ Seeding completed successfully!');
}

seed().catch(e => {
  console.error(e);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
