import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { decrypt } from './src/utils/encryption';

const prisma = new PrismaClient();

async function run() {
    const slip = await prisma.salarySlip.findFirst({
        include: { employee: true }
    });
    if (slip) {
        console.log(`Employee: ${slip.employee.firstName} ${slip.employee.lastName}`);
        console.log(`Month: ${slip.month}`);
        console.log(`Gross Salary: ${decrypt(slip.grossSalary)}`);
        console.log(`Net Salary: ${decrypt(slip.netSalary)}`);
        console.log(`Earnings: ${decrypt(slip.earnings)}`);
        console.log(`Deductions: ${decrypt(slip.deductions)}`);
        console.log(`Metadata: ${decrypt(slip.metadata!)}`);
    } else {
        console.log("No salary slip found.");
    }
}
run();
