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
  res.on('end', () => {
    console.log('Login res:', data);
    const parsed = JSON.parse(data);
    if (!parsed.data || !parsed.data.token) return;
    const token = parsed.data.token;
    
    http.get({
      hostname: 'localhost',
      port: 4000,
      path: '/api/payroll/slips',
      headers: { 'Authorization': 'Bearer ' + token }
    }, (res2) => {
      let data2 = '';
      res2.on('data', d => data2 += d);
      res2.on('end', () => console.log('Slips response:', res2.statusCode, data2));
    });
  });
});
req.write(JSON.stringify({ email: 'sainiabhishek132@gmail.com', password: 'password123' }));
req.end();
