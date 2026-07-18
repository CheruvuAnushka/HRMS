const axios = require('axios');
async function test() {
  try {
    const login = await axios.post('http://localhost:4000/api/auth/login', {
      email: 'abhishek.saini@shreekalyansolar.com',
      password: 'password123'
    });
    const token = login.data.data.accessToken;
    
    // Now trigger the 500 error!
    const res = await axios.put('http://localhost:4000/api/leave/applications/b4a0beac-633c-46ed-bd96-adaadd68cd20/status', {
      status: 'APPROVED'
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log(res.data);
  } catch (e) {
    console.error(e.response?.data || e.message);
  }
}
test();
