require('dotenv').config();
const crypto = require('crypto');
try {
  const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  console.log('Key length:', key.length);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  console.log('Cipher created successfully!');
} catch (e) {
  console.error(e);
}
