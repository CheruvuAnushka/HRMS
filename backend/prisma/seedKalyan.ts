import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import path from 'path';

const prisma = new PrismaClient();

function randomDate(start: Date, end: Date) {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

async function seedKalyan() {
  console.log('🌱 Starting Deep Seeding for SHREE KALYAN SOLAR...');

  try {
    // 1. Create Tenant
    const tenant = await prisma.tenant.upsert({
      where: { domain: 'shreekalyansolar.local' },
      update: {},
      create: {
        name: 'Shree Kalyan Solar',
        domain: 'shreekalyansolar.local',
        settings: { probationPeriodDays: 90, geofenceRadiusMeters: 500 }
      }
    });

    // 2. Roles
    const rolePermissionsMap: Record<string, string[]> = {
      'Super Admin': [
        'tenant:manage', 'company:create', 'company:edit', 'company:delete',
        'office:create', 'office:edit', 'office:delete',
        'department:create', 'department:edit', 'department:delete',
        'designation:create', 'designation:edit', 'designation:delete',
        'employee:create', 'employee:edit', 'employee:transfer', 'employee:exit', 'employee:view',
        'leave:manage', 'leave:approve',
        'attendance:manage', 'attendance:approve',
        'holiday:manage', 'recruitment:manage',
        'payroll:manage', 'salary:view', 'salary:process', 'salary:manage_structure',
        'document:delete', 'asset:manage',
        'travel:approve', 'expense:manage', 'expense:approve',
        'performance:manage', 'audit:view',
      ],
      'HR Manager': [
        'employee:create', 'employee:edit', 'employee:transfer', 'employee:exit', 'employee:view',
        'leave:manage', 'leave:approve',
        'attendance:manage', 'attendance:approve',
        'holiday:manage', 'recruitment:manage',
        'payroll:manage', 'salary:view', 'salary:process',
        'document:delete', 'asset:manage',
        'travel:approve', 'expense:manage', 'expense:approve',
        'performance:manage',
      ],
      'Manager': [
        'employee:edit', 'employee:view',
        'leave:approve', 'attendance:approve',
        'travel:approve', 'expense:approve',
        'performance:manage', 'salary:view',
      ],
      'Employee': ['salary:view'],
    };

    const roles = ['Employee', 'Manager', 'HR Manager', 'Super Admin'];
    const roleMap: Record<string, string> = {};
    for (const role of roles) {
      const r = await prisma.role.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: role } },
        update: { permissions: rolePermissionsMap[role] },
        create: {
          tenantId: tenant.id,
          name: role,
          description: `${role} Role`,
          isSuperHR: role === 'Super Admin' || role === 'HR Manager',
          scope: role === 'Super Admin' ? 'TENANT' : (role === 'HR Manager' ? 'COMPANY' : 'OFFICE'),
          permissions: rolePermissionsMap[role],
          isSystem: true,
        }
      });
      roleMap[role] = r.id;
    }

    // 3. Company & Office
    let company = await prisma.company.findFirst({
      where: { tenantId: tenant.id, name: 'Shree Kalyan Solar Energy Pvt. Ltd.' }
    });
    if (!company) {
      company = await prisma.company.create({
        data: { tenantId: tenant.id, name: 'Shree Kalyan Solar Energy Pvt. Ltd.', code: 'SKS' }
      });
    }

    let office = await prisma.office.findFirst({
      where: { companyId: company.id, name: 'HQ - Jaipur' }
    });
    if (!office) {
      office = await prisma.office.create({
        data: { companyId: company.id, name: 'HQ - Jaipur', address: 'Jaipur, Rajasthan', latitude: 26.9124, longitude: 75.7873 }
      });
    }

    // 4. Default Leave Types & Shift & Structure
    const leaveTypes = await Promise.all([
      prisma.leaveType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'PL' } }, update: {}, create: { tenantId: tenant.id, name: 'Paid Leave', code: 'PL', maxDaysPerYear: 18, isCarryForward: true } }),
      prisma.leaveType.upsert({ where: { tenantId_code: { tenantId: tenant.id, code: 'CL' } }, update: {}, create: { tenantId: tenant.id, name: 'Casual Leave', code: 'CL', maxDaysPerYear: 12, isCarryForward: false } }),
    ]);

    const shift = await prisma.shift.upsert({
      where: { id: 'kalyan-default-shift' },
      update: {},
      create: {
        id: 'kalyan-default-shift', tenantId: tenant.id, companyId: company.id, officeId: office.id,
        name: 'General Shift', startTime: '09:30', endTime: '18:30',
        checkInBufferMin: 30, checkOutBufferMin: 30, lateThresholdMin: 30, isDefault: true,
      },
    });

    let salaryStructure = await prisma.salaryStructure.findFirst({
      where: { tenantId: tenant.id, name: 'Standard Structure FY 2026-27' }
    });
    if (!salaryStructure) {
      salaryStructure = await prisma.salaryStructure.create({
        data: {
          tenantId: tenant.id,
          name: 'Standard Structure FY 2026-27',
          description: 'Basic 50%, HRA 35%, Conveyance 15%',
          components: [
            { name: 'Basic', type: 'earning', calcType: 'percentage', value: 50 },
            { name: 'HRA', type: 'earning', calcType: 'percentage', value: 35 },
            { name: 'Conveyance', type: 'earning', calcType: 'percentage', value: 15 },
            { name: 'PF', type: 'deduction', calcType: 'conditional_percentage', value: 12, conditionThreshold: 15000, conditionComponent: 'Basic' },
            { name: 'ESI', type: 'deduction', calcType: 'conditional_percentage', value: 0.75, conditionThreshold: 21000, conditionComponent: 'Gross' }
          ],
        }
      });
    }

    // 5. Read Excel & Generate Employees
    const workbook = new ExcelJS.Workbook();
    const filePath = path.resolve('../SALARY SHEET- 2026-27-NEW- Shree Kalyan Solar Energy Pvt. Ltd..xlsx');
    await workbook.xlsx.readFile(filePath);
    const worksheet = workbook.worksheets[0];
    const pwHash = await bcrypt.hash('password123', 10);

    const generatedEmployees = [];
    let rowNum = 5;

    // Super Admin explicitly (first row is usually an employee, let's make a super admin)
    const adminUser = await prisma.user.upsert({
        where: { tenantId_email: { tenantId: tenant.id, email: 'admin@shreekalyansolar.in' } },
        update: {}, create: { tenantId: tenant.id, email: 'admin@shreekalyansolar.in', passwordHash: pwHash, firstName: 'Admin', lastName: 'Kalyan' }
    });
    await prisma.userRole.upsert({ where: { userId_roleId_companyId_officeId: { userId: adminUser.id, roleId: roleMap['Super Admin'], companyId: company.id, officeId: office.id } }, update: {}, create: { userId: adminUser.id, roleId: roleMap['Super Admin'], companyId: company.id, officeId: office.id } });

    while (true) {
      const row = worksheet.getRow(rowNum);
      const empIdStr = row.getCell(2).value?.toString();
      if (!empIdStr || empIdStr.trim() === '') break;

      const empName = row.getCell(3).value?.toString() || 'Unknown';
      const designationStr = row.getCell(4).value?.toString() || 'Employee';
      const baseSalaryVal = row.getCell(10).value;

      let baseSalaryNum = 0;
      if (typeof baseSalaryVal === 'object' && baseSalaryVal !== null && 'result' in baseSalaryVal) {
        baseSalaryNum = (baseSalaryVal as any).result;
      } else if (typeof baseSalaryVal === 'number') {
        baseSalaryNum = baseSalaryVal;
      }

      const nameParts = empName.split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || '.';
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase().replace(/[^a-z0-9]/g, '')}@shreekalyansolar.in`;

      const user = await prisma.user.upsert({
        where: { tenantId_email: { tenantId: tenant.id, email } },
        update: {}, create: { tenantId: tenant.id, email, passwordHash: pwHash, firstName, lastName }
      });
      await prisma.userRole.upsert({ where: { userId_roleId_companyId_officeId: { userId: user.id, roleId: roleMap['Employee'], companyId: company.id, officeId: office.id } }, update: {}, create: { userId: user.id, roleId: roleMap['Employee'], companyId: company.id, officeId: office.id } });

      let designation = await prisma.designation.findFirst({ where: { tenantId: tenant.id, name: designationStr } });
      if (!designation) { designation = await prisma.designation.create({ data: { tenantId: tenant.id, name: designationStr, level: 5 } }); }

      const employee = await prisma.employee.upsert({
        where: { tenantId_employeeCode: { tenantId: tenant.id, employeeCode: empIdStr } },
        update: { designationId: designation.id },
        create: {
          tenantId: tenant.id, userId: user.id, employeeCode: empIdStr, firstName, lastName, email,
          primaryCompanyId: company.id, officeId: office.id, designationId: designation.id, employmentType: 'FULL_TIME', status: 'ACTIVE'
        }
      });

      await prisma.shiftAssignment.create({ data: { employeeId: employee.id, shiftId: shift.id, startDate: new Date('2024-01-01') } }).catch(()=>{});

      await prisma.salaryStructureAssignment.deleteMany({ where: { employeeId: employee.id } });
      await prisma.salaryStructureAssignment.create({
        data: { employeeId: employee.id, salaryStructureId: salaryStructure.id, baseSalary: baseSalaryNum.toString(), effectiveFrom: new Date('2025-01-01') }
      });

      generatedEmployees.push(employee);
      rowNum++;
    }

    console.log(`✅ Loaded ${generatedEmployees.length} employees from Excel.`);

    // 6. Generate 6 Months Historical Data (Jan 2026 - June 2026)
    console.log(`⏳ Generating 6 Months of Historical Data... This might take a moment.`);
    
    const months = [0, 1, 2, 3, 4, 5]; // Jan to June
    const year = 2026;

    for (const month of months) {
      console.log(`Processing Month: ${month + 1}/${year}`);
      
      const startDate = new Date(year, month, 1);
      const endDate = new Date(year, month + 1, 0);
      
      let currentDay = new Date(startDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0); // Start of today
      
      // Attendance Generation
      while (currentDay <= endDate && currentDay <= today) {
        // Skip Sundays
        if (currentDay.getDay() !== 0) {
          const attendanceData = [];
          for (const emp of generatedEmployees) {
            // 90% chance of present, 10% absent/leave
            const isPresent = Math.random() > 0.1;
            if (isPresent) {
              const checkIn = new Date(currentDay);
              // Check in around 9:30 AM (9:15 to 9:45)
              checkIn.setHours(9, Math.floor(Math.random() * 30) + 15, 0);
              const checkOut = new Date(currentDay);
              // Check out around 18:30 PM (18:30 to 19:30)
              checkOut.setHours(18, Math.floor(Math.random() * 60) + 30, 0);

              const isLate = checkIn.getHours() === 9 && checkIn.getMinutes() > 45;

              attendanceData.push({
                tenantId: tenant.id,
                employeeId: emp.id,
                date: new Date(Date.UTC(currentDay.getFullYear(), currentDay.getMonth(), currentDay.getDate())),
                checkInTime: checkIn,
                checkOutTime: checkOut,
                status: isLate ? 'LATE' : 'PRESENT'
              });
            } else {
                attendanceData.push({
                    tenantId: tenant.id,
                    employeeId: emp.id,
                    date: new Date(Date.UTC(currentDay.getFullYear(), currentDay.getMonth(), currentDay.getDate())),
                    status: 'ABSENT'
                });
            }
          }
          await prisma.attendance.createMany({ data: attendanceData, skipDuplicates: true });
        }
        currentDay.setDate(currentDay.getDate() + 1);
      }

      // Leaves and Expenses (Random per month)
      for (const emp of generatedEmployees) {
          // Check if leave already exists for this month
          const existingLeave = await prisma.leaveApplication.findFirst({
              where: { employeeId: emp.id, startDate: { gte: new Date(year, month, 1), lte: new Date(year, month + 1, 0) } }
          });
          if (!existingLeave && Math.random() > 0.8) {
              await prisma.leaveApplication.create({
                  data: {
                      tenantId: tenant.id,
                      employeeId: emp.id,
                      leaveTypeId: leaveTypes[0].id,
                      startDate: new Date(year, month, Math.floor(Math.random() * 20) + 1),
                      endDate: new Date(year, month, Math.floor(Math.random() * 20) + 2),
                      totalDays: 2,
                      leaveUnit: 'FULL_DAY',
                      workflowStatus: 'COMPLETED',
                      reason: 'Family function'
                  }
              })
          }

          const existingExpense = await prisma.expenseClaim.findFirst({
              where: { employeeId: emp.id, createdAt: { gte: new Date(year, month, 1), lte: new Date(year, month + 1, 0) } }
          });
          if (!existingExpense && Math.random() > 0.8) {
              await prisma.expenseClaim.create({
                  data: {
                      tenantId: tenant.id,
                      employeeId: emp.id,
                      title: 'Site Visit Expense',
                      totalAmount: Math.floor(Math.random() * 5000) + 500,
                      workflowStatus: 'COMPLETED',
                      createdAt: new Date(year, month, Math.floor(Math.random() * 28) + 1)
                  }
              })
          }
      }

      // Generate Payroll Run for the month
      const runDate = new Date(year, month + 1, 0); // last day of month
      const payrollMonthStr = `${year}-${(month + 1).toString().padStart(2, '0')}`;
      
      let payrollRun = await prisma.payrollRun.findFirst({
          where: { tenantId: tenant.id, month: payrollMonthStr }
      });
      if (payrollRun) {
          console.log(`Payroll Run for ${payrollMonthStr} already exists. Skipping slips generation.`);
          continue;
      }

      payrollRun = await prisma.payrollRun.create({
          data: {
              tenantId: tenant.id,
              month: payrollMonthStr,
              status: 'PROCESSED',
              processedBy: adminUser.id,
              processedAt: runDate
          }
      });

      // Generate Slips
      const slipsData = [];
      for (const emp of generatedEmployees) {
          const assignment = await prisma.salaryStructureAssignment.findFirst({ where: { employeeId: emp.id } });
          if (!assignment) continue;
          
          const base = parseFloat(assignment.baseSalary);
          const gross = base;
          const basic = base * 0.50;
          const hra = base * 0.35;
          const conv = base * 0.15;
          let pf = 0;
          let esi = 0;

          if (basic <= 15000) pf = basic * 0.12;
          if (gross <= 21000) esi = gross * 0.0075;

          const net = gross - pf - esi;

          slipsData.push({
              tenantId: tenant.id,
              payrollRunId: payrollRun.id,
              employeeId: emp.id,
              month: `${year}-${(month + 1).toString().padStart(2, '0')}`,
              grossSalary: gross.toString(),
              netSalary: net.toString(),
              earnings: JSON.stringify({ Basic: basic, HRA: hra, Conveyance: conv }),
              deductions: JSON.stringify({ PF: pf, ESI: esi }),
              totalDeductions: (pf + esi).toString()
          });
      }
      // Create slips via Prisma createMany doesn't support JSON well in sqlite sometimes, but let's try
      for (const slip of slipsData) {
          await prisma.salarySlip.create({ data: slip as any });
      }
    }

    console.log('🎉 Shree Kalyan Solar Seeding complete!');
    console.log('Login credentials:');
    console.log('  Admin: admin@shreekalyansolar.in');
    console.log('  Employees: firstname.lastname@shreekalyansolar.in');
    console.log('  PW: password123');

  } catch (error) {
    console.error('❌ Seeding failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

seedKalyan();
