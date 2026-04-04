const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    await prisma.employee.update({
      where: { id: "1a9a73e1-bbb2-4132-9020-c614d559e4e0" },
      data: {
         office: { id: "123" }
      }
    });
  } catch (e) {
    console.error(e.message);
  }
}
main();
