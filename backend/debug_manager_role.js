const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const user = await prisma.user.findUnique({
    where: { email: 'Johnnew@gmail.com' },
    include: { roles: { include: { role: true } } }
  });
  console.log(JSON.stringify(user.roles, null, 2));
}
run();
