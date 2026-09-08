import crypto from 'crypto';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

function getKey(): Buffer {
  let buf = Buffer.from(env.ENCRYPTION_KEY, 'hex');
  if (buf.length !== 32) {
    buf = Buffer.from(env.ENCRYPTION_KEY, 'utf8');
  }
  return buf;
}

/** Encrypt a string value using AES-256-GCM */
export function encrypt(text: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  // Format: iv:authTag:encrypted
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/** Decrypt an AES-256-GCM encrypted string */
export function decrypt(encryptedText: string): string {
  if (!encryptedText || typeof encryptedText !== 'string' || !encryptedText.includes(':')) {
    return encryptedText || ''; // Fallback for unencrypted or missing values
  }

  // Fallback for unencrypted JSON strings that happen to contain colons
  const trimmed = encryptedText.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return encryptedText;
  }

  const parts = encryptedText.split(':');
  if (parts.length !== 3) return encryptedText;

  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];

  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

/** Encrypt a JSON object */
export function encryptJson(data: unknown): string {
  return encrypt(JSON.stringify(data));
}

/** Decrypt to JSON object */
export function decryptJson<T = unknown>(encryptedText: string): T {
  return JSON.parse(decrypt(encryptedText)) as T;
}
