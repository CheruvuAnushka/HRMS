import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany();
  let count = 0;
  for (const user of users) {
    if (user.email !== user.email.toLowerCase()) {
      await prisma.user.update({
        where: { id: user.id },
        data: { email: user.email.toLowerCase() }
      });
      count++;
    }
  }
  console.log(`Updated ${count} users`);

  const employees = await prisma.employee.findMany();
  let empCount = 0;
  for (const emp of employees) {
    if (emp.email && emp.email !== emp.email.toLowerCase()) {
      await prisma.employee.update({
        where: { id: emp.id },
        data: { email: emp.email.toLowerCase() }
      });
      empCount++;
    }
  }
  console.log(`Updated ${empCount} employees`);
}
main().finally(() => prisma.$disconnect());
