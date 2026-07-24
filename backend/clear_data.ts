import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting transactional data deletion...');

  try {
    // 1. Payrolls
    console.log('Deleting Salary Slips...');
    await prisma.salarySlip.deleteMany();
    
    console.log('Deleting Payroll Runs...');
    await prisma.payrollRun.deleteMany();

    console.log('Deleting Advance Salaries...');
    await prisma.advanceSalary.deleteMany();

    // 2. Expenses & Travel
    console.log('Deleting Expense Claim Items...');
    await prisma.expenseClaimItem.deleteMany();
    
    console.log('Deleting Expense Claims...');
    await prisma.expenseClaim.deleteMany();
    
    console.log('Deleting Travel Logs...');
    await prisma.travelLog.deleteMany();
    
    console.log('Deleting Travel Requests...');
    await prisma.travelRequest.deleteMany();

    // 3. Leaves
    console.log('Deleting Leave Applications...');
    await prisma.leaveApplication.deleteMany();

    // 4. Attendance
    console.log('Deleting Attendance Sessions (Check-in/out)...');
    await prisma.attendanceSession.deleteMany();
    
    console.log('Deleting Attendance Requests...');
    await prisma.attendanceRequest.deleteMany();
    
    console.log('Deleting Attendances...');
    await prisma.attendance.deleteMany();

    console.log('✅ All requested transactional data successfully deleted.');
  } catch (error) {
    console.error('❌ Error deleting transactional data:', error);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
