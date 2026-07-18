import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const tenants = await prisma.tenant.findMany();
  for (const tenant of tenants) {
    const types = [
      { name: 'Travel', code: 'TRAVEL' },
      { name: 'Food & Meals', code: 'FOOD' },
      { name: 'Accommodation', code: 'ACCOMMODATION' },
      { name: 'Transport', code: 'TRANSPORT' },
      { name: 'Miscellaneous', code: 'MISC' }
    ];
    for (const t of types) {
      await prisma.expenseType.upsert({
        where: { tenantId_code: { tenantId: tenant.id, code: t.code } },
        update: {},
        create: {
          tenantId: tenant.id,
          name: t.name,
          code: t.code,
        }
      });
    }
  }
  console.log('Expense types inserted successfully!');
}
main().catch(console.error).finally(() => prisma.$disconnect());
