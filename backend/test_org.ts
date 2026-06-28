import { orgService } from './src/modules/organization/org.service';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findFirst({ where: { email: 'admin@shreekalyansolar.com' } });
  try {
    const res = await orgService.getCompanies(user!.tenantId, { page: 1, pageSize: 20, skip: 0, take: 20 });
    console.log(res);
  } catch(e) {
    console.error(e);
  }
}
main();
