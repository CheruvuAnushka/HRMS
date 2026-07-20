const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const stuckEmployees = await prisma.employee.findMany({
    where: { 
      status: 'EXITED',
      user: { email: { not: { contains: '#archived#' } } }
    },
    include: { user: true }
  });

  console.log(`Found ${stuckEmployees.length} exited employees that were not properly archived.`);

  for (const emp of stuckEmployees) {
    const timestamp = Date.now();
    const archivedEmail = `${emp.email}#archived#${timestamp}`;
    const archivedCode = `${emp.employeeCode}#archived#${timestamp}`;

    // Update Employee
    await prisma.employee.update({
      where: { id: emp.id },
      data: {
        email: archivedEmail,
        employeeCode: archivedCode
      }
    });

    // Update User
    if (emp.user) {
      await prisma.user.update({
        where: { id: emp.user.id },
        data: {
          email: archivedEmail,
          isActive: false
        }
      });
    }
    
    console.log(`Fixed and archived user: ${emp.firstName} ${emp.lastName} (${emp.email} -> ${archivedEmail})`);
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
