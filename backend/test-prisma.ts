import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  try {
    const where: any = {
      OR: [
        { lead: { tenantId: '70f38798-3532-4388-9cff-529ad7808ca1' } },
        { dealer: { tenantId: '70f38798-3532-4388-9cff-529ad7808ca1' } },
        { company: { tenantId: '70f38798-3532-4388-9cff-529ad7808ca1' } },
        { template: { config: { tenantId: '70f38798-3532-4388-9cff-529ad7808ca1' } } }
      ]
    };
    const quotations = await prisma.quotation.findMany({
      where,
      include: {
        lineItems: true,
        template: true,
        company: true,
        office: { include: { company: true } },
        dealer: true,
        payments: true,
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        updatedBy: { select: { id: true, firstName: true, lastName: true } },
        lead: { include: { contact: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    console.log("Success", quotations.length);
  } catch (e) {
    console.error(e);
  } finally {
    await prisma.$disconnect();
  }
}

main();
