const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const axios = require('axios');

async function run() {
  const manager = await prisma.employee.findUnique({
    where: { id: '92e621cd-ef6c-4b74-8f4a-fbe64ba765f2' }
  });
  console.log("Manager:", manager.email);
  
  const login = await axios.post('http://localhost:4000/api/auth/login', {
    email: manager.email,
    password: 'password123'
  });
  const token = login.data.data.accessToken;
  
  try {
    const res = await axios.put('http://localhost:4000/api/leave/applications/27d22bd2-b470-4394-aea8-33f1833d1e83/status', {
      status: 'APPROVED'
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log("Success:", res.data);
  } catch (e) {
    console.error("Error:", e.response?.status, e.response?.data || e.message);
  }
}
run();
