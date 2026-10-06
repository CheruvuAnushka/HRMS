const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const existing = await prisma.salaryStructure.findFirst({ where: { name: 'Standard Structure' } });
  if (existing) {
    await prisma.salaryStructure.update({
      where: { id: existing.id },
      data: {
        components: [
          { name: 'Basic', type: 'earning', calcType: 'percentage', value: 50, baseComponent: 'Gross', isStatutory: true },
          { name: 'HRA', type: 'earning', calcType: 'percentage', value: 35, baseComponent: 'Gross', isStatutory: false },
          { name: 'Conveyance', type: 'earning', calcType: 'percentage', value: 15, baseComponent: 'Gross', isStatutory: false },
          { name: 'PF', type: 'deduction', calcType: 'capped_percentage', value: 24, baseComponent: 'Basic', conditionThreshold: 15000, isStatutory: true },
          { name: 'ESI', type: 'deduction', calcType: 'capped_percentage', value: 4, baseComponent: 'Gross', conditionThreshold: 21000, isStatutory: true }
        ]
      }
    });
    console.log("Fixed standard structure components locally");
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
