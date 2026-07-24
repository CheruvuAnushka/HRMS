import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

async function deleteFileSafe(filePath?: string | null) {
  if (!filePath) return;
  // If it's a relative path, assume it's in the backend folder
  const fullPath = path.isAbsolute(filePath) ? filePath : path.join(__dirname, filePath);
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      console.log(`Deleted file: ${fullPath}`);
    }
  } catch (err) {
    console.error(`Failed to delete file ${fullPath}:`, err);
  }
}

async function main() {
  console.log('Starting transactional data and document deletion...');

  try {
    // 1. Gather all file paths before deleting database records
    console.log('Gathering file paths to delete...');
    const filesToDelete: string[] = [];

    const attSessions = await prisma.attendanceSession.findMany({ select: { checkInImage: true, checkOutImage: true } });
    attSessions.forEach(s => { if(s.checkInImage) filesToDelete.push(s.checkInImage); if(s.checkOutImage) filesToDelete.push(s.checkOutImage); });

    const attendances = await prisma.attendance.findMany({ select: { checkInImage: true, checkOutImage: true } });
    attendances.forEach(a => { if(a.checkInImage) filesToDelete.push(a.checkInImage); if(a.checkOutImage) filesToDelete.push(a.checkOutImage); });

    const attRequests = await prisma.attendanceRequest.findMany({ select: { attachmentUrl: true } });
    attRequests.forEach(r => { if(r.attachmentUrl) filesToDelete.push(r.attachmentUrl); });

    const leaves = await prisma.leaveApplication.findMany({ select: { attachmentUrl: true } });
    leaves.forEach(l => { if(l.attachmentUrl) filesToDelete.push(l.attachmentUrl); });

    const travels = await prisma.travelRequest.findMany({ select: { attachmentUrl: true } });
    travels.forEach(t => { if(t.attachmentUrl) filesToDelete.push(t.attachmentUrl); });

    const expenses = await prisma.expenseClaimItem.findMany({ select: { receiptUrls: true } });
    expenses.forEach(e => { if(e.receiptUrls && e.receiptUrls.length > 0) filesToDelete.push(...e.receiptUrls); });

    // 2. Delete the physical files
    console.log(`Found ${filesToDelete.length} associated transactional files. Deleting from disk...`);
    for (const f of filesToDelete) {
      await deleteFileSafe(f);
    }

    // 3. Delete database records
    console.log('Deleting Salary Slips...');
    await prisma.salarySlip.deleteMany();
    
    console.log('Deleting Payroll Runs...');
    await prisma.payrollRun.deleteMany();

    console.log('Deleting Advance Salaries...');
    await prisma.advanceSalary.deleteMany();

    console.log('Deleting Expense Claim Items...');
    await prisma.expenseClaimItem.deleteMany();
    
    console.log('Deleting Expense Claims...');
    await prisma.expenseClaim.deleteMany();
    
    console.log('Deleting Travel Logs...');
    await prisma.travelLog.deleteMany();
    
    console.log('Deleting Travel Requests...');
    await prisma.travelRequest.deleteMany();

    console.log('Deleting Leave Applications...');
    await prisma.leaveApplication.deleteMany();

    console.log('Deleting Attendance Sessions (Check-in/out)...');
    await prisma.attendanceSession.deleteMany();
    
    console.log('Deleting Attendance Requests...');
    await prisma.attendanceRequest.deleteMany();
    
    console.log('Deleting Attendances...');
    await prisma.attendance.deleteMany();

    console.log('✅ All requested transactional data and their documents successfully deleted.');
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
