const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
    const emp = await prisma.employee.findFirst({where: {employeeCode: 'Emp. ID.'}});
    if (emp) {
        await prisma.salarySlip.deleteMany({where: {employeeId: emp.id}});
        await prisma.employee.delete({where: {id: emp.id}});
        console.log("Deleted bad employee");
    }
}
run();
