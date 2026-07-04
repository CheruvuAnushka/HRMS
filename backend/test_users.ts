import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findFirst({ where: { email: 'admin@shreekalyansolar.com' } });
  if (!user) throw new Error('User not found');
  
  const token = jwt.sign(
    { userId: user.id, tenantId: user.tenantId, email: user.email },
    process.env.JWT_ACCESS_SECRET || 'generate_a_very_long_secure_random_string_here_access',
    { expiresIn: '1h' }
  );

  const res = await fetch(`http://localhost:4000/api/org/companies`, { headers: { Authorization: `Bearer ${token}` } });
  console.log("Status:", res.status);
  const data = await res.json();
  console.log("Companies Response:", JSON.stringify(data, null, 2));
}
main();
