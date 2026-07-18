import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const slip = await prisma.salarySlip.findFirst();
  console.log(slip);
}
main().catch(console.error).finally(() => prisma.$disconnect());
