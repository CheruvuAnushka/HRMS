import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  await prisma.employee.update({
    where: { id: "1" },
    data: { officeId: "2", shiftId: "3" }
  });
}
main();
