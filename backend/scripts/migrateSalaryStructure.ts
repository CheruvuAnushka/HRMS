import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  console.log("Migrating default salary structure...");
  
  // Find or create a default structure
  const tenantId = 'TENANT_A'; // Default tenant
  
  const existing = await prisma.salaryStructure.findFirst({
    where: { name: 'Standard Structure' }
  });

  const components = [
    { name: 'Basic', type: 'earning', calcType: 'percentage', value: 50, baseComponent: 'Gross', isStatutory: true },
    { name: 'PF', type: 'deduction', calcType: 'capped_percentage', value: 24, baseComponent: 'Basic', conditionThreshold: 15000, isStatutory: true },
    { name: 'ESI', type: 'deduction', calcType: 'capped_percentage', value: 4, baseComponent: 'Gross', conditionThreshold: 21000, isStatutory: true }
  ];

  if (existing) {
    await prisma.salaryStructure.update({
      where: { id: existing.id },
      data: { components }
    });
    console.log("Updated existing Standard Structure:", existing.id);
  } else {
    const newStruct = await prisma.salaryStructure.create({
      data: {
        name: 'Standard Structure',
        tenantId,
        components
      }
    });
    console.log("Created new Standard Structure:", newStruct.id);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
