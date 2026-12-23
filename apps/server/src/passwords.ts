import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/** Slow on purpose, so that guessing from a stolen database takes very long. */
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const LENGTH = 32;
export const MIN_PASSWORD = 8;

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, LENGTH, COST, (error, key) => (error ? reject(error) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':') as [string, string];
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex'));
}

export const newToken = () => randomBytes(32).toString('base64url');
/** Only this is kept, so that the database alone can't be used to log in. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
