import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { secret } from '../middleware/auth';

export const verificationLifetime = 10 * 60 * 1000;
export const verificationCooldown = 60 * 1000;
export const invalidCode =
  'This code is incorrect, expired, or has too many attempts. Request a new code.';

const digest = (email: string, salt: string, code: string) =>
  createHmac('sha256', secret()).update(`${email}:${salt}:${code}`).digest('hex');

export function createVerification(email: string) {
  const code = randomInt(0, 1000000).toString().padStart(6, '0');
  const salt = randomBytes(16).toString('hex');
  return {
    code,
    verificationHash: `${salt}:${digest(email, salt, code)}`,
    verificationExpires: new Date(Date.now() + verificationLifetime),
    verificationAttempts: 0,
  };
}

export function matchesVerification(email: string, code: string, stored: string) {
  const [salt, expected] = stored.split(':');
  if (!/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{64}$/.test(expected || '')) return false;
  return timingSafeEqual(
    Buffer.from(expected, 'hex'),
    Buffer.from(digest(email, salt, code), 'hex'),
  );
}
