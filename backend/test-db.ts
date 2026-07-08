import prisma from './src/config/database';

async function testConnection() {
  try {
    const count = await prisma.user.count();
    console.log('Database connected! User count:', count);
    process.exit(0);
  } catch (err) {
    console.error('Database connection error:', err);
    process.exit(1);
  }
}

testConnection();
