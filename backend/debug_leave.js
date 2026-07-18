const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const app = await prisma.leaveApplication.findFirst({
    include: { employee: true }
  });
  console.log(app);
}
run();
