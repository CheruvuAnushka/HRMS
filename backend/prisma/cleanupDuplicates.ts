import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function cleanupDuplicates() {
  console.log('🧹 Starting Cleanup of Duplicate Payroll Runs and Salary Structures...');

  try {
    const tenants = await prisma.tenant.findMany();
    
    for (const tenant of tenants) {
      console.log(`Processing Tenant: ${tenant.name}`);

      // 1. Cleanup Duplicate Salary Structures
      const structures = await prisma.salaryStructure.findMany({
        where: { tenantId: tenant.id },
        orderBy: { createdAt: 'asc' }
      });

      const structureNames = new Set<string>();
      for (const structure of structures) {
        if (structureNames.has(structure.name)) {
          console.log(`Deleting duplicate SalaryStructure: ${structure.name} (ID: ${structure.id})`);
          
          // Before deleting structure, check if it has assignments and delete them if we want to be thorough,
          // but since this is just a quick cleanup, we assume the seed script just overrode or recreated them.
          await prisma.salaryStructureAssignment.deleteMany({
            where: { salaryStructureId: structure.id }
          });
          
          await prisma.salaryStructure.delete({
            where: { id: structure.id }
          });
        } else {
          structureNames.add(structure.name);
        }
      }

      // 2. Cleanup Duplicate Payroll Runs
      const payrollRuns = await prisma.payrollRun.findMany({
        where: { tenantId: tenant.id },
        orderBy: { createdAt: 'asc' }
      });

      const processedMonths = new Set<string>();
      for (const run of payrollRuns) {
        if (processedMonths.has(run.month)) {
          console.log(`Deleting duplicate PayrollRun for month: ${run.month} (ID: ${run.id})`);
          
          // Delete associated SalarySlips first
          await prisma.salarySlip.deleteMany({
            where: { payrollRunId: run.id }
          });

          // Delete PayrollRun
          await prisma.payrollRun.delete({
            where: { id: run.id }
          });
        } else {
          processedMonths.add(run.month);
        }
      }
    }

    console.log('✅ Cleanup completed successfully!');

  } catch (error) {
    console.error('❌ Cleanup failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

cleanupDuplicates();
