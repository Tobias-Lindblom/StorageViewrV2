import 'server-only';

import { randomBytes } from 'node:crypto';

const cost = { memoryCost: 19 * 1024, timeCost: 2, parallelism: 1, hashLength: 32, version: 19 };
const header = `$argon2id$v=${cost.version}$m=${cost.memoryCost},t=${cost.timeCost},p=${cost.parallelism}$`;

export function isLoginPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 &&
    value.isWellFormed() && Buffer.byteLength(value) <= 512;
}

export function isSupportedPasswordHash(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== header.length + 66 || !value.startsWith(header)) return false;
  const [salt, digest, extra] = value.slice(header.length).split('$');
  return extra === undefined && /^[A-Za-z0-9+/]{22}$/u.test(salt) && /^[A-Za-z0-9+/]{43}$/u.test(digest) &&
    Buffer.from(salt, 'base64').toString('base64').replace(/=+$/u, '') === salt &&
    Buffer.from(digest, 'base64').toString('base64').replace(/=+$/u, '') === digest;
}

export async function hashLoginPassword(password: string): Promise<string> {
  if (!isLoginPassword(password)) throw new Error('Lösenordet har ogiltigt format eller längd.');
  const { argon2id, hash } = await import('argon2');
  return hash(password, { ...cost, type: argon2id, salt: randomBytes(16) });
}

export async function verifyLoginPassword(hash: string, password: string): Promise<boolean> {
  if (!isSupportedPasswordHash(hash) || !isLoginPassword(password)) return false;
  const { verify } = await import('argon2');
  return verify(hash, password);
}
