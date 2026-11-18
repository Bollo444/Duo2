import crypto from 'crypto';
import { promisify } from 'util';
import express, { NextFunction, Request, Response, Router } from 'express';
import { rateLimit } from './middleware/rateLimit.middleware';
import { JsonStore, store as defaultStore } from './store';
import logger from './logger';

const scrypt = promisify(crypto.scrypt) as (
  password: crypto.BinaryLike,
  salt: crypto.BinaryLike,
  keylen: number,
  options: crypto.ScryptOptions,
) => Promise<Buffer>;

const SESSION_COOKIE = 'duo_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS_PER_USER = 20;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

export interface UserRecord {
  id: string;
  email: string;
  username: string;
  password_hash: string;
  couple_code: string;
  is_admin: boolean;
  created_at: string;
}

export interface SessionRecord {
  token_hash: string;
  user_id: string;
  created_at: string;
  expires_at: string;
  last_seen_at: string;
  /** Truncated user-agent at sign-in, for the device list. */
  user_agent?: string;
}

export interface ProfileRow {
  id: string;
  user_id: string;
  username: string | null;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  mood: string | null;
  couple_code: string | null;
  is_paired: boolean;
  onboarding_completed: boolean | null;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

export interface CoupleRow {
  id: string;
  user1_id: string;
  user2_id: string;
  created_at: string;
  [key: string]: unknown;
}

export interface AuthContext {
  user: UserRecord;
  session: SessionRecord;
  profile: ProfileRow | null;
  couple: CoupleRow | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/** Memoized hash used to equalize login timing for unknown accounts. */
let timingEqualizer: Promise<string> | null = null;
function timingEqualizerHash(): Promise<string> {
  timingEqualizer ??= hashPassword('timing-equalizer');
  return timingEqualizer;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const COUPLE_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Common/weak passwords that must never be accepted. */
const WEAK_PASSWORDS = new Set([
  'password', 'password1', 'password12', 'password123', 'passw0rd', 'passw0rd1', 'p@ssw0rd',
  '12345678', '123456789', '1234567890', '12341234', '12344321', '11223344',
  '11111111', '00000000', '12121212', '14725836', '98765432', '87654321',
  'qwerty123', 'qwertyuiop', '1q2w3e4r', '1qaz2wsx', 'qazwsxedc', 'asdf1234', 'asdfghjk',
  'zxcvbnm1', 'abc12345', 'abcd1234', 'abcdefgh', 'iloveyou', 'iloveyou1', 'letmein',
  'letmein1', 'trustno1', 'sunshine', 'sunshine1', 'princess1', 'football1', 'baseball1',
  'dragon123', 'monkey123', 'welcome1', 'admin123', 'admin1234', 'whatever1', 'chicken1',
]);

export function validatePassword(password: unknown): string | null {
  if (typeof password !== 'string') return null;
  if (password.length < 8 || password.length > 200) return null;
  const lowered = password.toLowerCase();
  if (WEAK_PASSWORDS.has(lowered)) return null;
  // `aaaaaaaa`, `12345678`, a single repeated character
  if (/^(.)\1+$/.test(lowered)) return null;
  return password;
}

/**
 * Per-account failed-login throttle. Keyed by email hash so one mailbox cannot
 * be brute-forced at unlimited rate regardless of how many IPs rotate.
 * 5 failures start a lockout that doubles with every further failure, capped
 * at 24 h. Successful logins clear the counter.
 */
const ACCOUNT_LOCK_BASE_MS = 15 * 60_000;
const ACCOUNT_LOCK_MAX_MS = 24 * 60 * 60_000;
const ACCOUNT_LOCK_THRESHOLD = 5;
const accountFails = new Map<string, { count: number; lockUntil: number }>();

function accountKey(email: string): string {
  return crypto.createHash('sha256').update(email).digest('hex').slice(0, 24);
}

function assertAccountNotLocked(email: string): void {
  const entry = accountFails.get(accountKey(email));
  if (!entry) return;
  if (entry.lockUntil > Date.now()) {
    const retry = Math.ceil((entry.lockUntil - Date.now()) / 1000);
    throw Object.assign(new Error('Too many failed attempts. Try again later.'), {
      statusCode: 429,
      retryAfter: retry,
    });
  }
}

function registerFailedLogin(email: string): void {
  if (accountFails.size > 50_000) {
    const now = Date.now();
    for (const [k, v] of accountFails) {
      if (v.lockUntil <= now) accountFails.delete(k);
    }
  }
  const key = accountKey(email);
  const entry = accountFails.get(key) ?? { count: 0, lockUntil: 0 };
  entry.count += 1;
  if (entry.count >= ACCOUNT_LOCK_THRESHOLD) {
    const overshoot = entry.count - ACCOUNT_LOCK_THRESHOLD;
    entry.lockUntil = Date.now() + Math.min(ACCOUNT_LOCK_BASE_MS * 2 ** overshoot, ACCOUNT_LOCK_MAX_MS);
  }
  accountFails.set(key, entry);
}

function clearFailedLogins(email: string): void {
  accountFails.delete(accountKey(email));
}

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of accountFails) {
    if (entry.lockUntil <= now) accountFails.delete(key);
  }
}, 60_000).unref();

/**
 * Disconnect every live socket belonging to a user whose session was just
 * destroyed (logout, password rotation, admin reset, account deletion).
 */
interface RevocableSocket {
  data?: { auth?: { user?: { id?: string }; session?: { token_hash?: string } } };
  disconnect: (close: boolean) => void;
}

export function disconnectUserSockets(
  io: { of: (nsp: string) => { sockets: Map<string, RevocableSocket> } } | undefined | null,
  userId: string,
  exceptTokenHash?: string,
): void {
  if (!io) return;
  for (const socket of io.of('/').sockets.values()) {
    const auth = socket.data?.auth;
    if (auth?.user?.id === userId && auth?.session?.token_hash !== exceptTokenHash) {
      socket.disconnect(true);
    }
  }
}

export function normalizeEmail(email: unknown): string | null {
  if (typeof email !== 'string') return null;
  const value = email.trim().toLowerCase();
  return EMAIL_RE.test(value) && value.length <= 254 ? value : null;
}

export function normalizeUsername(username: unknown): string | null {
  if (typeof username !== 'string') return null;
  const value = username.trim().toLowerCase();
  return USERNAME_RE.test(value) ? value : null;
}

export function generateCoupleCode(length = 8): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += COUPLE_CODE_ALPHABET[crypto.randomInt(COUPLE_CODE_ALPHABET.length)];
  }
  return out;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64, SCRYPT_PARAMS);
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltHex, hashHex] = parts;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (salt.length === 0 || expected.length === 0) return false;
  try {
    const derived = await scrypt(password, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

function cookieIsSecure(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
}

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: cookieIsSecure(),
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'strict',
    secure: cookieIsSecure(),
    path: '/',
  });
}

export class AuthService {
  constructor(private readonly store: JsonStore = defaultStore) {}

  get adminEmail(): string {
    return (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  }

  isAdmin(user: Pick<UserRecord, 'email' | 'is_admin'>): boolean {
    if (user.is_admin) return true;
    if (this.adminEmail && user.email === this.adminEmail) return true;
    return false;
  }

  async findUserByEmail(email: string): Promise<UserRecord | undefined> {
    const users = await this.store.read<UserRecord>('_users');
    return users.find((u) => u.email === email);
  }

  async findUserById(id: string): Promise<UserRecord | undefined> {
    const users = await this.store.read<UserRecord>('_users');
    return users.find((u) => u.id === id);
  }

  async listUsers(): Promise<UserRecord[]> {
    return this.store.read<UserRecord>('_users');
  }

  async unpairedCoupleCodeTaken(code: string): Promise<boolean> {
    const profiles = await this.store.read<ProfileRow>('profiles');
    return profiles.some((p) => (p.couple_code || '').toUpperCase() === code.toUpperCase());
  }

  async createUser(input: {
    email: string;
    password: string;
    username: string;
    displayName?: string;
    isAdmin?: boolean;
  }): Promise<{ user: UserRecord; profile: ProfileRow }> {
    const passwordHash = await hashPassword(input.password);
    let coupleCode = generateCoupleCode();
    for (let i = 0; i < 5 && (await this.unpairedCoupleCodeTaken(coupleCode)); i += 1) {
      coupleCode = generateCoupleCode();
    }

    const now = new Date().toISOString();
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email: input.email,
      username: input.username,
      password_hash: passwordHash,
      couple_code: coupleCode,
      // Admin only via the configured admin email — never by being first.
      is_admin: input.isAdmin ?? this.adminEmail === input.email,
      created_at: now,
    };

    const profile: ProfileRow = {
      id: crypto.randomUUID(),
      user_id: user.id,
      username: user.username,
      email: user.email,
      display_name: input.displayName?.trim() || user.username,
      avatar_url: null,
      mood: 'neutral',
      couple_code: coupleCode,
      is_paired: false,
      onboarding_completed: false,
      created_at: now,
      updated_at: now,
    };

    await this.store.mutate('_users', (rows) => ({ rows: [...rows, user], result: undefined }));
    await this.store.mutate('profiles', (rows) => ({ rows: [...rows, profile], result: undefined }));
    return { user, profile };
  }

  /**
   * Give an existing profile (created by the old client-only auth) real
   * credentials without changing its user id, so couples, messages and every
   * other couple-scoped row keep pointing at the same account.
   */
  async adoptProfile(profile: ProfileRow, password: string, isAdmin = false): Promise<UserRecord> {
    const email = normalizeEmail(profile.email);
    if (!email) throw Object.assign(new Error('Profile has no usable email'), { statusCode: 400 });
    const users = await this.listUsers();
    if (users.some((u) => u.id === profile.user_id || normalizeEmail(u.email) === email)) {
      throw Object.assign(new Error('This profile already has an account'), { statusCode: 409 });
    }
    const now = new Date().toISOString();
    const user: UserRecord = {
      id: profile.user_id,
      email,
      username: profile.username || email.split('@')[0],
      password_hash: await hashPassword(password),
      couple_code: profile.couple_code || generateCoupleCode(),
      is_admin: isAdmin,
      created_at: profile.created_at || now,
    };
    await this.store.mutate<UserRecord[]>('_users', (rows) => ({
      rows: [...(rows as UserRecord[]), user],
      result: [],
    }));
    return user;
  }

  async authenticate(email: string, password: string): Promise<UserRecord | null> {
    const user = await this.findUserByEmail(email);
    if (!user) {
      // Equalize timing so unknown emails are not trivially distinguishable.
      // The dummy hash is memoized: hashing fresh text cost two scrypts and
      // made "email exists" measurable (51 ms vs 105 ms).
      await verifyPassword(password, await timingEqualizerHash());
      return null;
    }
    const ok = await verifyPassword(password, user.password_hash);
    return ok ? user : null;
  }

  async createSession(userId: string, userAgent = ''): Promise<{ token: string; session: SessionRecord }> {
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    const session: SessionRecord = {
      token_hash: hashToken(token),
      user_id: userId,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + SESSION_TTL_MS).toISOString(),
      last_seen_at: new Date(now).toISOString(),
      user_agent: (userAgent || '').slice(0, 160) || undefined,
    };
    await this.store.mutate<SessionRecord[]>('_sessions', (rows) => {
      const live = (rows as SessionRecord[]).filter(
        (s) => new Date(s.expires_at).getTime() > now && s.user_id !== userId,
      );
      const mine = (rows as SessionRecord[]).filter(
        (s) => new Date(s.expires_at).getTime() > now && s.user_id === userId,
      );
      return { rows: [...live, ...mine.slice(-(MAX_SESSIONS_PER_USER - 1)), session], result: [] };
    });
    return { token, session };
  }

  /** Resolve a session token (from the cookie) to an auth context. */
  async resolveSession(token: string | undefined): Promise<AuthContext | null> {
    if (!token || token.length < 20) return null;
    const tokenHash = hashToken(token);
    const sessions = await this.store.read<SessionRecord>('_sessions');
    const session = sessions.find((s) => s.token_hash === tokenHash);
    if (!session) return null;
    if (new Date(session.expires_at).getTime() <= Date.now()) {
      await this.destroySession(token);
      return null;
    }

    const user = await this.findUserById(session.user_id);
    if (!user) return null;

    // Sliding expiry bookkeeping, at most once per hour to avoid write storms.
    if (Date.now() - new Date(session.last_seen_at).getTime() > 60 * 60 * 1000) {
      session.last_seen_at = new Date().toISOString();
      await this.store.mutate<SessionRecord[]>('_sessions', (rows) => ({
        rows: (rows as SessionRecord[]).map((s) => (s.token_hash === tokenHash ? session : s)),
        result: [],
      }));
    }

    return this.buildContext(user, session);
  }

  async buildContext(user: UserRecord, session: SessionRecord): Promise<AuthContext> {
    const profiles = await this.store.read<ProfileRow>('profiles');
    const profile = profiles.find((p) => p.user_id === user.id) || null;
    const couples = await this.store.read<CoupleRow>('couples');
    const couple = couples.find((c) => c.user1_id === user.id || c.user2_id === user.id) || null;
    if (profile) profile.is_paired = Boolean(couple);
    return { user, session, profile, couple };
  }

  async destroySession(token: string): Promise<void> {
    const tokenHash = hashToken(token);
    await this.store.mutate<SessionRecord[]>('_sessions', (rows) => ({
      rows: (rows as SessionRecord[]).filter((s) => s.token_hash !== tokenHash),
      result: [],
    }));
  }

  async listSessions(userId: string): Promise<SessionRecord[]> {
    return (await this.store.read<SessionRecord>('_sessions')).filter((s) => s.user_id === userId);
  }

  /** Destroy one session owned by the user. Returns false when not found. */
  async destroyUserSessionByHash(userId: string, tokenHash: string): Promise<boolean> {
    let found = false;
    await this.store.mutate<SessionRecord[]>('_sessions', (rows) => ({
      rows: (rows as SessionRecord[]).filter((s) => {
        if (s.user_id === userId && s.token_hash === tokenHash) {
          found = true;
          return false;
        }
        return true;
      }),
      result: [],
    }));
    return found;
  }

  /** Destroy all of the user's sessions except `keepHash`. */
  async destroyOtherSessions(userId: string, keepHash?: string): Promise<number> {
    let count = 0;
    await this.store.mutate<SessionRecord[]>('_sessions', (rows) => ({
      rows: (rows as SessionRecord[]).filter((s) => {
        if (s.user_id !== userId || s.token_hash === keepHash) return true;
        count += 1;
        return false;
      }),
      result: [],
    }));
    return count;
  }

  async destroyUserSessions(userId: string, exceptToken?: string): Promise<void> {
    const except = exceptToken ? hashToken(exceptToken) : null;
    await this.store.mutate<SessionRecord[]>('_sessions', (rows) => ({
      rows: (rows as SessionRecord[]).filter(
        (s) => s.user_id !== userId || (except !== null && s.token_hash === except),
      ),
      result: [],
    }));
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<boolean> {
    const user = await this.findUserById(userId);
    if (!user) return false;
    if (!(await verifyPassword(currentPassword, user.password_hash))) return false;
    const passwordHash = await hashPassword(newPassword);
    await this.store.mutate<UserRecord[]>('_users', (rows) => ({
      rows: (rows as UserRecord[]).map((u) => (u.id === userId ? { ...u, password_hash: passwordHash } : u)),
      result: [],
    }));
    return true;
  }

  /** Admin password reset. Caller must be an admin. */
  async setPassword(userId: string, newPassword: string): Promise<boolean> {
    const user = await this.findUserById(userId);
    if (!user) return false;
    const passwordHash = await hashPassword(newPassword);
    await this.store.mutate<UserRecord[]>('_users', (rows) => ({
      rows: (rows as UserRecord[]).map((u) => (u.id === userId ? { ...u, password_hash: passwordHash } : u)),
      result: [],
    }));
    await this.destroyUserSessions(userId);
    return true;
  }

  async requestPasswordReset(email: string): Promise<void> {
    if (!(await this.findUserByEmail(email))) return;
    await this.store.mutate<Record<string, unknown>[]>('_reset_requests', (rows) => ({
      rows: [
        ...(rows as Record<string, unknown>[]).filter(
          (r) => r.email !== email || r.resolved_at,
        ),
        { id: crypto.randomUUID(), email, requested_at: new Date().toISOString(), resolved_at: null },
      ],
      result: [],
    }));
  }

  async listPendingResets(): Promise<Array<{ id: string; email: string; requested_at: string }>> {
    const rows = await this.store.read<Record<string, unknown>>('_reset_requests');
    return rows
      .filter((r) => !r.resolved_at)
      .map((r) => ({ id: String(r.id), email: String(r.email), requested_at: String(r.requested_at) }));
  }

  async resolveResetRequests(email: string): Promise<void> {
    await this.store.mutate<Record<string, unknown>[]>('_reset_requests', (rows) => ({
      rows: (rows as Record<string, unknown>[]).map((r) =>
        r.email === email ? { ...r, resolved_at: new Date().toISOString() } : r,
      ),
      result: [],
    }));
  }

  sessionPayload(ctx: AuthContext) {
    const { user, profile, couple } = ctx;
    const partners = couple ? [couple.user1_id, couple.user2_id] : [];
    return {
      access_token: 'cookie-session',
      expires_at: ctx.session.expires_at,
      user: {
        id: user.id,
        email: user.email,
        is_admin: this.isAdmin(user),
        couple_id: couple?.id ?? null,
        user_metadata: {
          username: user.username,
          display_name: profile?.display_name ?? user.username,
        },
      },
      profile,
      couple,
      partner_id: couple ? partners.find((id) => id !== user.id) ?? null : null,
    };
  }

  async findUserByCoupleCode(code: string): Promise<UserRecord | undefined> {
    const profile = (await this.store.read<ProfileRow>('profiles')).find(
      (p) => (p.couple_code || '').toUpperCase() === code,
    );
    if (!profile) return undefined;
    return this.findUserById(profile.user_id);
  }
}

export function sessionMiddleware(auth: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const ctx = await auth.resolveSession(cookies[SESSION_COOKIE]);
      if (ctx) req.auth = ctx;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (!(req.app.locals.authService as AuthService).isAdmin(req.auth.user)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  next();
}

/**
 * Reject cross-site state-changing requests. SameSite=strict already keeps the
 * session cookie off cross-site requests; this is defence in depth and also
 * blocks browser-driven form posts from a compromised same-site origin list.
 */
export function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.get('origin');
  const allowed = new Set<string>();
  const clientUrl = process.env.CLIENT_URL;
  if (clientUrl) {
    try {
      allowed.add(new URL(clientUrl).origin);
    } catch {
      /* ignore malformed config */
    }
  }
  const host = req.get('host');
  if (host) {
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
  }
  if (origin && !allowed.has(origin)) {
    res.status(403).json({ error: 'Origin not allowed' });
    return;
  }
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') {
    res.status(403).json({ error: 'Cross-site request blocked' });
    return;
  }
  next();
}

function userKey(req: Request): string {
  return req.auth ? `user:${req.auth.user.id}` : `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
}

/**
 * Cloudflare Turnstile siteverify. Enforced only when TURNSTILE_SECRET_KEY is
 * configured; without it the endpoint behaves exactly as before, so local dev
 * and pre-key deployments keep working. When enforced, the check fails closed:
 * a missing/invalid token, an action or hostname mismatch, or a siteverify
 * outage all reject the request.
 */
export function verifyTurnstile(action: 'login' | 'signup') {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const secret = process.env.TURNSTILE_SECRET_KEY;
    if (!secret) {
      next();
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const token =
      typeof body.turnstile_token === 'string'
        ? body.turnstile_token
        : typeof body['cf-turnstile-response'] === 'string'
          ? (body['cf-turnstile-response'] as string)
          : '';
    const hostnames = new Set(
      (process.env.TURNSTILE_HOSTNAMES || '')
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean),
    );
    if (!token || token.length > 2048 || hostnames.size === 0) {
      res.status(403).json({ error: 'Please complete the bot check and try again.' });
      return;
    }
    try {
      const remoteip = req.get('cf-connecting-ip') || req.ip || undefined;
      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({ secret, response: token, ...(remoteip ? { remoteip } : {}) }),
      });
      if (!response.ok) throw new Error(`siteverify ${response.status}`);
      const result = (await response.json()) as {
        success?: boolean;
        action?: string;
        hostname?: string;
        metadata?: { result_with_testing_key?: boolean };
      };
      // Cloudflare's documented test keys do not echo the widget action.
      // Only skip the action check when CF itself says a testing key produced
      // this result — a real deployment secret never triggers that flag.
      const isTestingKey = result.metadata?.result_with_testing_key === true;
      const actionOk = isTestingKey || result.action === action;
      const ok =
        result.success === true &&
        actionOk &&
        hostnames.has((result.hostname || '').toLowerCase());
      if (!ok) {
        res.status(403).json({ error: 'Bot check failed. Please try again.' });
        return;
      }
      next();
    } catch (err) {
      logger.warn(`Turnstile siteverify failed: ${(err as Error).message}`);
      res.status(503).json({ error: 'Bot check unavailable. Please try again shortly.' });
    }
  };
}

export function createAuthRouter(auth: AuthService): Router {
  const router = Router();
  const loginLimiter = rateLimit({ windowMs: 15 * 60_000, max: 20, key: (req) => `login:${req.ip}` });
  const signupLimiter = rateLimit({ windowMs: 60 * 60_000, max: 20, key: (req) => `signup:${req.ip}` });
  const resetLimiter = rateLimit({ windowMs: 60 * 60_000, max: 5, key: (req) => `reset:${req.ip}` });
  const authLimiter = rateLimit({ windowMs: 60_000, max: 60, key: userKey });

  router.post('/signup', signupLimiter, verifyTurnstile('signup'), async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = validatePassword(req.body?.password);
      const username = normalizeUsername(req.body?.username);
      if (!email || !password || !username) {
        res.status(400).json({
          error: 'A valid email, a username (3-32 letters, digits, . _ -) and a password of 8+ characters are required.',
        });
        return;
      }
      if (await auth.findUserByEmail(email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      const users = await auth.listUsers();
      if (users.some((u) => u.username === username)) {
        res.status(409).json({ error: `The username "${username}" is already taken.` });
        return;
      }

      const { user } = await auth.createUser({
        email,
        password,
        username,
        displayName: typeof req.body?.display_name === 'string' ? req.body.display_name : undefined,
      });
      const { token, session } = await auth.createSession(user.id, req.headers['user-agent'] || '');
      setSessionCookie(res, token);

      const ctx = await auth.buildContext(user, session);
      res.status(201).json(auth.sessionPayload(ctx));
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode === 429) {
        res.setHeader('Retry-After', String((err as { retryAfter?: number }).retryAfter ?? 900));
        res.status(429).json({ error: (err as Error).message });
        return;
      }
      next(err);
    }
  });

  router.post('/login', loginLimiter, verifyTurnstile('login'), async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }
      // Brute-force defence that survives IP rotation: the bucket follows the
      // mailbox, not the address.
      assertAccountNotLocked(email);
      const user = await auth.authenticate(email, password);
      if (!user) {
        registerFailedLogin(email);
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      clearFailedLogins(email);
      const { token, session } = await auth.createSession(user.id, req.headers['user-agent'] || '');
      setSessionCookie(res, token);
      const ctx = await auth.buildContext(user, session);
      res.json(auth.sessionPayload(ctx));
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode === 429) {
        res.setHeader('Retry-After', String((err as { retryAfter?: number }).retryAfter ?? 900));
        res.status(429).json({ error: (err as Error).message });
        return;
      }
      next(err);
    }
  });

  /** Device list for the signed-in user. Ids are sha256 token hashes — not reversible. */
  router.get('/sessions', requireAuth, authLimiter, async (req, res, next) => {
    try {
      const currentHash = req.auth ? hashToken(String(req.auth.session.token_hash)) : null;
      const cookies = parseCookies(req.headers.cookie);
      const currentToken = cookies[SESSION_COOKIE];
      const current = currentToken ? hashToken(currentToken) : null;
      const now = Date.now();
      const sessions = (await auth.listSessions(req.auth!.user.id))
        .filter((s) => new Date(s.expires_at).getTime() > now)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .map((s) => ({
          id: s.token_hash,
          created_at: s.created_at,
          last_seen_at: s.last_seen_at,
          expires_at: s.expires_at,
          user_agent: s.user_agent ?? null,
          current: s.token_hash === current,
        }));
      void currentHash;
      res.json({ sessions });
    } catch (err) {
      next(err);
    }
  });

  /** Revoke one of the user's own sessions (device sign-out). */
  router.delete('/sessions/:sessionId', requireAuth, authLimiter, async (req, res, next) => {
    try {
      const hash = req.params.sessionId;
      const destroyed = await auth.destroyUserSessionByHash(req.auth!.user.id, hash);
      if (!destroyed) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      disconnectUserSockets(req.app.locals.socketIO, req.auth!.user.id, hash);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  /** Revoke every session except the current one ("sign out everywhere"). */
  router.delete('/sessions', requireAuth, authLimiter, async (req, res, next) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const current = cookies[SESSION_COOKIE];
      const keep = current ? hashToken(current) : undefined;
      const count = await auth.destroyOtherSessions(req.auth!.user.id, keep);
      const io = req.app.locals.socketIO;
      disconnectUserSockets(io, req.auth!.user.id, keep);
      res.json({ ok: true, revoked: count });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', authLimiter, async (req, res, next) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[SESSION_COOKIE];
      if (token) {
        await auth.destroySession(token);
        // A destroyed session must not keep receiving couple events. No
        // exception: every socket authenticated with this token goes down.
        disconnectUserSockets(req.app.locals.socketIO, req.auth?.user.id ?? '');
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/session', authLimiter, async (req, res, next) => {
    try {
      if (!req.auth) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      res.json(auth.sessionPayload(req.auth));
    } catch (err) {
      next(err);
    }
  });

  router.post('/password', requireAuth, authLimiter, async (req, res, next) => {
    try {
      const current = typeof req.body?.current_password === 'string' ? req.body.current_password : '';
      const next_ = validatePassword(req.body?.new_password);
      if (!current || !next_) {
        res.status(400).json({ error: 'Current password and a new password of 8+ characters are required.' });
        return;
      }
      const ok = await auth.changePassword(req.auth!.user.id, current, next_);
      if (!ok) {
        res.status(403).json({ error: 'Current password is incorrect.' });
        return;
      }
      const cookies = parseCookies(req.headers.cookie);
      await auth.destroyUserSessions(req.auth!.user.id, cookies[SESSION_COOKIE]);
      // Kill the sockets of the sessions we just revoked.
      disconnectUserSockets(
        req.app.locals.socketIO,
        req.auth!.user.id,
        cookies[SESSION_COOKIE] ? hashToken(cookies[SESSION_COOKIE]) : undefined,
      );
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-request', resetLimiter, async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      if (email) {
        await auth.requestPasswordReset(email);
        logger.info(`Password reset requested for ${email}`);
      }
      // Always the same response: no account-existence oracle, no code in the response.
      res.json({
        ok: true,
        message: 'If an account exists for that email, your account admin will be able to set a new password.',
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export { SESSION_COOKIE };
