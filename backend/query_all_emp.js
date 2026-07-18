const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const data = await prisma.attendance.findMany({
    where: { employeeId: '9c705fab-e2f4-4729-807a-36248c127d17' },
    orderBy: { date: 'desc' }
  });
  console.log(data);
}
main().catch(console.error).finally(() => prisma.$disconnect());
