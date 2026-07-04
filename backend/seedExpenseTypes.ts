import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const tenants = await prisma.tenant.findMany();
  const types = ['Calls', 'Food', 'Health Insurance Premium', 'Medical', 'Travel', 'Others'];
  for (const tenant of tenants) {
    for (const type of types) {
      await prisma.expenseType.upsert({
        where: { tenantId_code: { tenantId: tenant.id, code: type.toUpperCase().replace(/ /g, '_') } },
        update: {},
        create: {
          tenantId: tenant.id,
          name: type,
          code: type.toUpperCase().replace(/ /g, '_'),
          isActive: true
        }
      });
    }
  }
  console.log('Expense types seeded.');
}
main().catch(console.error).finally(() => prisma.$disconnect());
