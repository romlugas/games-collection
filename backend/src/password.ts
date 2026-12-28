import { Algorithm, hash, verify } from '@node-rs/argon2';

// Async Argon2id with a fresh library-generated salt. Share the memory budget
// across future login, invitation and local recovery flows.
const options = { algorithm: Algorithm.Argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
let running = 0;
export class PasswordBusy extends Error {}

async function bounded<T>(work: () => Promise<T>) {
  if (running >= 2) throw new PasswordBusy('Password service busy');
  running++;
  try {
    return await work();
  } finally {
    running--;
  }
}

export function hashPassword(password: string): Promise<string> {
  if (!password || password.length > 1024) throw new RangeError('Invalid password length');
  return bounded(() => hash(password, options));
}

export async function verifyPassword(encoded: string, password: string): Promise<boolean> {
  if (!password || password.length > 1024 || !encoded.startsWith('$argon2id$')) return false;
  return bounded(() => verify(encoded, password).catch(() => false));
}
