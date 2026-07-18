import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const data = await prisma.salarySlip.findMany({
    orderBy: [{ month: 'desc' }],
    include: {
      employee: { select: { firstName: true, lastName: true, employeeCode: true, designation: { select: { name: true } }, joiningDate: true } }
    }
  });
  console.log("Found rows:", data.length);
  
  const parsed = data.map(s => {
    let earnings = {};
    let deductions = {};
    try { earnings = JSON.parse(s.earnings || '{}'); } catch(e) { console.error('earnings fail'); }
    try { deductions = JSON.parse(s.deductions || '{}'); } catch(e) { console.error('deductions fail'); }

    return {
      ...s,
      earnings,
      deductions
    };
  });
  console.log("Success parsing");
}
main().catch(e => console.error("CRASH:", e)).finally(() => prisma.$disconnect());
