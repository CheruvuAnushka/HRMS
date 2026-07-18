const axios = require('axios');
async function test() {
  try {
    const login = await axios.post('http://localhost:4000/api/auth/login', {
      email: 'abhishek.saini@shreekalyansolar.com',
      password: 'password123'
    });
    console.log(login.data);
  } catch (e) {
    console.error(e.response?.data || e.message);
  }
}
test();
