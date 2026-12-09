import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateSecureHandoverCode(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return `CLF-${suffix}`;
}

export function normalizeHandoverCode(code: string): string {
  return code.trim().toUpperCase();
}

export function hashVerificationCode(code: string): string {
  return crypto.createHash('sha256').update(normalizeHandoverCode(code)).digest('hex');
}

export function verifyCodeHash(inputCode: string, expectedHash: string): boolean {
  const inputHash = hashVerificationCode(inputCode);
  const a = Buffer.from(inputHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptHandoverCode(plainCode: string, secret: string): string {
  const key = deriveAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainCode, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptHandoverCode(token: string | null | undefined, secret: string): string | undefined {
  if (!token) return undefined;
  try {
    const parts = token.split(':');
    if (parts.length !== 3) return undefined;
    const [ivHex, tagHex, encHex] = parts;
    const key = deriveAesKey(secret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return undefined;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface JwtClaims {
  sub: string;
  email?: string;
  role?: string;
}

export function signSessionJwt(claims: JwtClaims, secret: string, expiresInSeconds: number = 60 * 60 * 24 * 7): string {
  return jwt.sign(claims, secret, {
    algorithm: 'HS256',
    expiresIn: expiresInSeconds,
    issuer: 'campus-lost-found-portal',
  });
}

export function verifyJwtToken(token: string, secret: string): JwtClaims | null {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof decoded === 'object' && decoded !== null && typeof decoded.sub === 'string') {
      return decoded as JwtClaims;
    }
    return null;
  } catch {
    return null;
  }
}
