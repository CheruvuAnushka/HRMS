const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const stuckEmployees = await prisma.employee.findMany({
    where: { 
      OR: [
        { status: 'EXITED', isActive: true },
        { status: 'ON_NOTICE' },
        { status: 'EXITED', user: { email: { not: { contains: '#archived#' } } } }
      ]
    },
    include: { user: true }
  });
  console.log("Stuck Employees:", JSON.stringify(stuckEmployees, null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
