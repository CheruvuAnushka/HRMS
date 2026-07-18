import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const items = await prisma.expenseClaimItem.findMany({ take: 1, orderBy: { createdAt: 'desc' } });
  console.log("type of receiptUrls:", typeof items[0].receiptUrls);
  console.log("is array?", Array.isArray(items[0].receiptUrls));
  console.log("first element:", items[0].receiptUrls[0]);
}
main().catch(console.error).finally(() => prisma.$disconnect());
