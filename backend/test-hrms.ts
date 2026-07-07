import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:4000/api',
  validateStatus: () => true
});

async function testAll() {
  console.log('=== STARTING TESTS ===');
  let res = await api.post('/auth/login', { email: 'admin@shreekalyansolar.com', password: 'password123' });
  const token = res.data?.data?.accessToken;
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

  res = await api.get('/leave/applications');
  console.log('Leave Apps data type:', typeof res.data?.data, Array.isArray(res.data?.data));

  res = await api.get('/travel-logs');
  console.log('Travel Logs data type:', typeof res.data?.data, Array.isArray(res.data?.data));

  res = await api.get('/travel-expense');
  console.log('Expenses:', res.status);
}

testAll().catch(console.error);
