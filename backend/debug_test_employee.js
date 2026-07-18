const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const employee = await prisma.employee.findFirst({
    where: { firstName: 'Test' }
  });
  console.log("Employee:", employee);
  if (employee) {
    const apps = await prisma.leaveApplication.findMany({
      where: { employeeId: employee.id }
    });
    console.log("Apps:", apps);
  }
}
run();
