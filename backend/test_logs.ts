import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const emp = await prisma.employee.findFirst({
    include: { user: true }
  });
  console.log("Found Employee:", emp?.id, emp?.user?.email);
}
main().catch(console.error).finally(() => prisma.$disconnect());
