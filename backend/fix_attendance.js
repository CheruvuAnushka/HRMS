const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const badRecord = await prisma.attendance.findUnique({
    where: { id: 'f88f7852-5700-426e-8465-c9e58e87fa54' }
  });
  if (badRecord) {
    await prisma.attendance.update({
      where: { id: 'f88f7852-5700-426e-8465-c9e58e87fa54' },
      data: { date: new Date('2026-07-17') }
    });
    console.log("Fixed!");
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
