const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const axios = require('axios');

async function run() {
  const employee = await prisma.employee.findFirst({
    where: { firstName: 'Test' }
  });
  
  if (employee && employee.reportingManagerId) {
    const manager = await prisma.employee.findUnique({
      where: { id: employee.reportingManagerId },
      include: { user: { include: { userRoles: { include: { role: true } } } } }
    });
    
    // Check if manager is HR
    const isHR = manager.user.userRoles.some(ur => ur.role.isSuperHR || ur.role.name.toLowerCase().includes('hr'));
    console.log("Manager:", manager.email, "isHR:", isHR);
    
    // If manager is HR, we can't test non-HR flow with them!
    if (isHR) {
      console.log("Manager is HR! We need a non-HR manager.");
      // We can temporarily remove their HR role in DB?
    }
  }
}
run();
