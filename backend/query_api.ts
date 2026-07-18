import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const claim = await prisma.expenseClaim.findFirst({
    include: { items: { include: { expenseType: true } } },
    orderBy: { createdAt: 'desc' }
  });
  console.log(JSON.stringify(claim, null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
