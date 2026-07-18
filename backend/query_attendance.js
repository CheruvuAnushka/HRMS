const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const data = await prisma.attendance.findMany({
    orderBy: { date: 'desc' },
    take: 5
  });
  console.log(data);
}
main().catch(console.error).finally(() => prisma.$disconnect());
