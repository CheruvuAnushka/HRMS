const http = require('http');
const req = http.request({
  hostname: 'localhost',
  port: 4000,
  path: '/api/auth/login',
  method: 'POST',
  headers: { 'Content-Type': 'application/json' }
}, (res) => {
  let data = '';
  res.on('data', d => data += d);
  res.on('end', () => console.log(JSON.parse(data).data.token));
});
req.write(JSON.stringify({ email: 'test@cityscene.com', password: 'password123' }));
req.end();
