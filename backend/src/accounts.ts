import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { DB } from './db.js';
import { actor, stillActive } from './context.js';
import { digestToken, normalLogin, randomToken } from './auth.js';
import { hashPassword, verifyPassword } from './password.js';
import { HttpError } from './errors.js';
import { rateLimitConfig } from './security.js';

function deny(): never {
  throw new HttpError(400, 'Invalid or expired code.');
}
function codeHash(raw: unknown) {
  if (typeof raw !== 'string' || raw.length !== 43) return deny();
  return digestToken(raw);
}
export function revokeAll(db: DB, id: string) {
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
  db.prepare('DELETE FROM account_tokens WHERE user_id=? OR issued_by=?').run(id, id);
}
function issue(
  db: DB,
  purpose: 'invite' | 'recovery' | 'backup',
  id: string | null,
  issuer: string,
  ttl?: number,
) {
  const token = randomToken();
  const now = Date.now();
  if (id) db.prepare('DELETE FROM account_tokens WHERE user_id=? AND purpose=?').run(id, purpose);
  db.prepare(
    `INSERT INTO account_tokens(token_hash,purpose,user_id,issued_by,created_at,expires_at)
    VALUES (?,?,?,?,?,?)`,
  ).run(digestToken(token), purpose, id, issuer, now, ttl ? now + ttl : null);
  return token;
}
export function resetPassword(db: DB, id: string, passwordHash: string) {
  db.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').run(passwordHash, Date.now(), id);
  revokeAll(db, id);
  return { backup: issue(db, 'backup', id, id) };
}
function password(value: unknown): string {
  if (typeof value !== 'string' || value.length > 1024 || !value.trim())
    throw new HttpError(400, 'Enter a password.');
  return value;
}

export function registerAccounts(app: FastifyInstance, db: DB) {
  const limited = { config: { rateLimit: rateLimitConfig(10) } };
  const getUser = (id: string) => {
    const row = db.prepare('SELECT id,role,status,password_hash FROM users WHERE id=?').get(id) as
      | { id: string; role: string; status: string; password_hash: string }
      | undefined;
    if (!row) throw new HttpError(404, 'User not found.');
    return row;
  };
  const lookup = (raw: unknown, purpose: string) => {
    const code = codeHash(raw);
    const token = db
      .prepare(
        `SELECT user_id FROM account_tokens WHERE token_hash=? AND purpose=?
      AND revoked_at IS NULL AND consumed_at IS NULL AND (expires_at IS NULL OR expires_at>?)`,
      )
      .get(code, purpose, Date.now()) as { user_id: string | null } | undefined;
    if (!token) return deny();
    return token.user_id;
  };
  app.get('/api/admin/users', async () => ({
    users: db.prepare('SELECT id,display_name AS name,login,role,status FROM users ORDER BY login').all(),
    invitations: db
      .prepare(
        `SELECT rowid AS id,expires_at AS expires FROM account_tokens
      WHERE purpose='invite' AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC`,
      )
      .all(Date.now()),
  }));
  app.post('/api/admin/invitations', limited, async () => ({
    code: issue(db, 'invite', null, actor().userId, 86400000),
  }));
  app.delete<{ Params: { id: string } }>('/api/admin/invitations/:id', async (req, reply) => {
    db.prepare("DELETE FROM account_tokens WHERE purpose='invite' AND rowid=?").run(req.params.id);
    return reply.code(204).send();
  });
  app.post<{ Body: { code: string; login: string; password: string } }>(
    '/api/invitations/accept',
    limited,
    async ({ body }) => {
      lookup(body?.code, 'invite');
      const login = normalLogin(body.login);
      if (!/^[\p{L}\p{N}._-]{1,64}$/u.test(login)) throw new HttpError(400, 'Choose a valid login.');
      const encoded = await hashPassword(password(body.password));
      return db
        .transaction(() => {
          lookup(body.code, 'invite');
          if (db.prepare('SELECT 1 FROM users WHERE login=?').get(login))
            throw new HttpError(409, 'Login is unavailable.');
          const id = randomUUID(),
            collection = randomUUID(),
            now = Date.now();
          db.prepare(
            `INSERT INTO users(id,login,display_name,password_hash,role,created_at,updated_at)
        VALUES(?,?,?,?,'member',?,?)`,
          ).run(id, login, body.login.normalize('NFKC').trim(), encoded, now, now);
          db.prepare('INSERT INTO collections(id,owner_user_id,created_at) VALUES(?,?,?)').run(
            collection,
            id,
            now,
          );
          db.prepare('INSERT INTO steam_settings(collection_id) VALUES(?)').run(collection);
          db.prepare(
            "INSERT INTO virtual_library_changes(collection_id,provider,at) VALUES(?,'Steam',?)",
          ).run(collection, now);
          db.prepare('DELETE FROM account_tokens WHERE token_hash=?').run(codeHash(body.code));
          return { backup: issue(db, 'backup', id, id) };
        })
        .immediate();
    },
  );
  app.patch<{ Params: { id: string }; Body: { status: string } }>(
    '/api/admin/users/:id',
    async ({ params, body }) => {
      const user = getUser(params.id);
      if (user.id === actor().userId || user.role === 'admin')
        throw new HttpError(403, 'Cannot suspend this account.');
      if (body?.status !== 'active' && body?.status !== 'suspended')
        throw new HttpError(400, 'Invalid status.');
      db.transaction(() => {
        db.prepare('UPDATE users SET status=?,updated_at=? WHERE id=?').run(body.status, Date.now(), user.id);
        if (body.status === 'suspended') {
          db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
          db.prepare("DELETE FROM account_tokens WHERE user_id=? AND purpose='recovery'").run(user.id);
        }
      })();
      return { status: body.status };
    },
  );
  app.post<{ Params: { id: string } }>('/api/admin/users/:id/recovery', limited, async ({ params }) => {
    const user = getUser(params.id);
    if (user.role !== 'member' || user.status !== 'active') throw new HttpError(403, 'Account unavailable.');
    return { code: issue(db, 'recovery', user.id, actor().userId, 1800000) };
  });
  app.post<{ Body: { code: string; backup: string; password: string } }>(
    '/api/recovery/complete',
    limited,
    async ({ body }) => {
      const check = () => {
        const id = lookup(body?.code, 'recovery');
        if (!id || id !== lookup(body.backup, 'backup') || getUser(id).status !== 'active') return deny();
        return id;
      };
      check();
      const encoded = await hashPassword(password(body.password));
      return db.transaction(() => resetPassword(db, check(), encoded)).immediate();
    },
  );
  async function confirm(current: string) {
    const user = getUser(actor().userId);
    if (!(await verifyPassword(user.password_hash, password(current))))
      throw new HttpError(400, 'Current password is incorrect.');
    return stillActive().userId;
  }
  app.post<{ Body: { current: string } }>('/api/me/backup', limited, async ({ body }) => {
    const id = await confirm(body?.current);
    return db.transaction(() => ({ backup: issue(db, 'backup', id, id) }))();
  });
  app.post<{ Body: { current: string; password: string } }>('/api/me/password', limited, async ({ body }) => {
    const id = await confirm(body?.current);
    const encoded = await hashPassword(password(body.password));
    stillActive();
    return db.transaction(() => resetPassword(db, id, encoded))();
  });
}
