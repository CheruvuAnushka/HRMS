import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const types = [
    { name: 'Calls', code: 'CALLS' },
    { name: 'Food', code: 'FOOD' },
    { name: 'Health Insurance Premium', code: 'HEALTH_INSURANCE' },
    { name: 'Medical', code: 'MEDICAL' },
    { name: 'Travel', code: 'TRAVEL' },
    { name: 'Others', code: 'OTHERS' },
  ];

  // We need to fetch the tenant ID. Assuming there's one main tenant.
  const tenant = await prisma.tenant.findFirst();
  if (!tenant) {
    console.error('No tenant found. Please ensure a tenant exists.');
    return;
  }

  console.log(`Seeding Expense Types for Tenant: ${tenant.name} (${tenant.id})`);

  for (const t of types) {
    await prisma.expenseType.upsert({
      where: {
        tenantId_code: { tenantId: tenant.id, code: t.code },
      },
      update: {},
      create: {
        tenantId: tenant.id,
        name: t.name,
        code: t.code,
        isActive: true,
      },
    });
    console.log(`- Upserted: ${t.name}`);
  }

  console.log('Seeding complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
