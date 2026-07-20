const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const emails = [
    'bhim.singh@shreekalyansolar.com',
    'nemi.chand@shreekalyansolar.com'
  ];

  for (const emailBase of emails) {
    const users = await prisma.user.findMany({
      where: {
        email: { startsWith: emailBase, contains: '#archived#' }
      }
    });

    for (const user of users) {
      console.log(`Processing archived user: ${user.email}`);

      try { await prisma.userRole.deleteMany({ where: { userId: user.id } }); } catch(e){}

      console.log(`- Deleting User ${user.id}`);
      try {
        await prisma.user.delete({ where: { id: user.id } });
        console.log(`  Success!`);
      } catch (e) {
        console.error(`  Failed:`, e.message);
      }
    }
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
