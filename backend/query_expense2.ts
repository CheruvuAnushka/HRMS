import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const items = await prisma.expenseClaimItem.findMany();
  for (const item of items) {
    if (item.receiptUrls.length > 0 && item.receiptUrls[0].includes('zeuBonoVc09')) {
      console.log(JSON.stringify(item, null, 2));
    }
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
