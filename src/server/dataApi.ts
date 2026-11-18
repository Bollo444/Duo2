import { Router } from 'express';
import crypto from 'crypto';
import { JsonStore, isValidTableName, store as defaultStore } from './store';
import { AuthService, AuthContext, CoupleRow, ProfileRow, requireAuth, normalizeUsername } from './auth';
import { rateLimit } from './middleware/rateLimit.middleware';

/**
 * Authenticated, per-couple data API.
 *
 * The client keeps a local cache, but the server is authoritative: every row a
 * caller may read or write is decided here from the *session*, never from a
 * client-supplied couple id.
 */

// Rows are untyped JSON blobs shaped by TABLE_RULES below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

type ScopeKind =
  /** Only the caller's own row, plus their partner's, is visible. */
  | 'profile'
  /** Only the caller's couple row is visible; membership fields are immutable. */
  | 'couple'
  /** Rows owned by the caller (e.g. push subscriptions). */
  | 'user'
  /** Rows whose `couple_id` is the caller's couple. */
  | 'couple_child'
  /** Rows linked to a parent message that belongs to the caller's couple. */
  | 'message_reaction'
  /** Rows linked to a parent todo list that belongs to the caller's couple. */
  | 'todo_item';

const TABLE_RULES: Record<string, ScopeKind> = {
  profiles: 'profile',
  couples: 'couple',
  push_subscriptions: 'user',
  message_reactions: 'message_reaction',
  todo_items: 'todo_item',
  messages: 'couple_child',
  nudges: 'couple_child',
  todo_lists: 'couple_child',
  love_moments: 'couple_child',
  scheduled_messages: 'couple_child',
  calendar_events: 'couple_child',
  location_shares: 'couple_child',
  webrtc_signals: 'couple_child',
  daily_questions: 'couple_child',
  couple_daily_questions: 'couple_child',
  trivia_games: 'couple_child',
  stories: 'couple_child',
  turns: 'couple_child',
};

export const ALLOWED_TABLES = Object.keys(TABLE_RULES);

const COUPLE_IMMUTABLE_FIELDS = new Set([
  'id',
  'user1_id',
  'user2_id',
  'created_at',
  'is_premium',
  'premium_until',
  'stripe_customer_id',
  'stripe_subscription_id',
]);

const PROFILE_IMMUTABLE_FIELDS = new Set([
  'id',
  'user_id',
  'email',
  'couple_code',
  'is_paired',
  'created_at',
]);

const OWNER_FIELDS = ['sender_id', 'user_id', 'created_by', 'creator_id'];

function rowKey(row: Row): string {
  if (typeof row.id === 'string' && row.id.length > 0) return `id:${row.id}`;
  if (typeof row.user_id === 'string' && row.user_id.length > 0) return `user:${row.user_id}`;
  return `hash:${crypto.createHash('sha1').update(JSON.stringify(row)).digest('hex')}`;
}

function ensureValidRow(row: unknown): Row | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const candidate = row as Row;
  if (candidate.id !== undefined && (typeof candidate.id !== 'string' || candidate.id.length > 128)) {
    return null;
  }
  if (candidate.user_id !== undefined && (typeof candidate.user_id !== 'string' || candidate.user_id.length > 128)) {
    return null;
  }
  if (candidate.couple_id !== undefined && (typeof candidate.couple_id !== 'string' || candidate.couple_id.length > 128)) {
    return null;
  }
  return candidate;
}

class Authorization {
  constructor(
    private readonly store: JsonStore,
    private readonly auth: AuthService,
    private readonly ctx: AuthContext,
  ) {}

  get userId(): string {
    return this.ctx.user.id;
  }

  get coupleId(): string | null {
    return this.ctx.couple?.id ?? null;
  }

  get partnerId(): string | null {
    if (!this.ctx.couple) return null;
    return this.ctx.couple.user1_id === this.userId ? this.ctx.couple.user2_id : this.ctx.couple.user1_id;
  }

  async parentCoupleId(table: string, row: Row): Promise<string | null> {
    if (table === 'message_reactions') {
      if (typeof row.message_id !== 'string') return null;
      const messages = await this.store.read<Row>('messages');
      return messages.find((m) => m.id === row.message_id)?.couple_id ?? null;
    }
    if (table === 'todo_items') {
      if (typeof row.list_id !== 'string') return null;
      const lists = await this.store.read<Row>('todo_lists');
      return lists.find((l) => l.id === row.list_id)?.couple_id ?? null;
    }
    return null;
  }

  async canRead(table: string, row: Row): Promise<boolean> {
    const scope = TABLE_RULES[table];
    switch (scope) {
      case 'profile':
        return row.user_id === this.userId || (this.partnerId !== null && row.user_id === this.partnerId);
      case 'couple':
        return this.coupleId !== null && row.id === this.coupleId;
      case 'user':
        return row.user_id === this.userId;
      case 'couple_child':
        return this.coupleId !== null && row.couple_id === this.coupleId;
      case 'message_reaction':
      case 'todo_item': {
        if (this.coupleId === null) return false;
        const parent = await this.parentCoupleId(table, row);
        return parent === this.coupleId;
      }
      default:
        return false;
    }
  }

  async canWrite(table: string, row: Row, existing: Row | undefined, allRows: Row[] = []): Promise<boolean> {
    const scope = TABLE_RULES[table];
    if (scope === 'profile') {
      if (row.user_id !== this.userId) return false;
      // One profile row per account: creating a second row (new id, same user)
      // would pollute search results and make lookups order-dependent.
      if (!existing && allRows.some((r) => r !== row && r.user_id === this.userId)) return false;
      return true;
    }
    if (scope === 'couple') {
      return this.coupleId !== null && row.id === this.coupleId;
    }
    if (scope === 'user') {
      return row.user_id === this.userId;
    }
    if (existing) {
      // Rows may not be moved between couples or re-owned by another user.
      if (typeof existing.couple_id === 'string' && row.couple_id !== existing.couple_id) return false;
      for (const field of OWNER_FIELDS) {
        if (typeof existing[field] === 'string' && row[field] !== existing[field]) return false;
      }
    }
    return this.canRead(table, row);
  }

  /** Strip fields the client must never control, and pin ownership. */
  sanitize(table: string, incoming: Row, existing: Row | undefined): Row {
    const row: Row = { ...incoming };
    const now = new Date().toISOString();

    if (table === 'profiles') {
      for (const field of PROFILE_IMMUTABLE_FIELDS) {
        row[field] = existing ? existing[field] : row[field];
      }
      if (existing) {
        row.username = existing.username;
        row.email = existing.email;
        row.couple_code = existing.couple_code;
      } else {
        row.user_id = this.userId;
        row.email = this.ctx.user.email;
        row.couple_code = this.ctx.user.couple_code;
        row.is_paired = this.coupleId !== null;
      }
      if (typeof row.updated_at !== 'string') row.updated_at = now;
      return row;
    }

    if (table === 'couples') {
      for (const field of COUPLE_IMMUTABLE_FIELDS) {
        row[field] = existing ? existing[field] : row[field];
      }
      if (!existing) {
        row.id = this.coupleId ?? '';
        row.user1_id = this.ctx.couple?.user1_id;
        row.user2_id = this.ctx.couple?.user2_id;
      }
      if (typeof row.updated_at !== 'string') row.updated_at = now;
      return row;
    }

    // Couple-scoped and user-scoped tables: pin the owner fields to the caller
    // on creation and keep them stable on update.
    for (const field of OWNER_FIELDS) {
      if (existing && typeof existing[field] === 'string') {
        row[field] = existing[field];
      } else if (typeof row[field] === 'string') {
        if (field === 'user_id' && TABLE_RULES[table] === 'user') {
          row[field] = this.userId;
        } else if (row[field] !== this.userId) {
          row[field] = this.userId;
        }
      }
    }
    if (typeof row.couple_id !== 'string' && this.coupleId) {
      row.couple_id = this.coupleId;
    }
    if (!existing && typeof row.created_at !== 'string') row.created_at = now;
    if (table !== 'webrtc_signals') row.updated_at = now;
    return row;
  }

}

export function createDataRouter(auth: AuthService, store: JsonStore = defaultStore): Router {
  const router = Router();
  const readLimiter = rateLimit({ windowMs: 60_000, max: 600, name: 'db-read' });
  const writeLimiter = rateLimit({ windowMs: 60_000, max: 180, name: 'db-write' });

  /** Per-couple (or per-user) row budget per table. */
  const COUPLE_ROW_CAP = 5_000;
  /** Upper bound for a table file, so one write can never balloon storage. */
  const TABLE_MAX_BYTES = 16 * 1024 * 1024;

  const resolveTable = (req: import('express').Request, res: import('express').Response): string | null => {
    const table = String(req.params.table || '');
    if (!isValidTableName(table) || !(table in TABLE_RULES)) {
      res.status(404).json({ error: 'Unknown table' });
      return null;
    }
    return table;
  };

  router.get('/:table', readLimiter, async (req, res, next) => {
    try {
      const table = resolveTable(req, res);
      if (!table) return;
      const az = new Authorization(store, auth, req.auth!);
      const rows = await store.read<Row>(table);
      // Optional targeted fetch: only these row ids (used by the realtime layer
      // to verify relayed events before applying them).
      let ids: Set<string> | null = null;
      if (typeof req.query.ids === 'string' && req.query.ids.length <= 4096) {
        ids = new Set(
          req.query.ids
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 200),
        );
      }
      const limitRaw = Number(req.query.limit);
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 1000) : null;
      const visible: Row[] = [];
      for (const row of rows) {
        if (ids && !(typeof row.id === 'string' && ids.has(row.id))) continue;
        if (await az.canRead(table, row)) visible.push(table === 'profiles' ? { ...row } : row);
        if (limit !== null && visible.length >= limit) break;
      }
      if (table === 'profiles') {
        for (const profile of visible) {
          profile.is_paired = az.partnerId !== null && profile.user_id !== az.userId ? true : profile.is_paired;
        }
      }
      res.json({ data: visible, error: null });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:table', writeLimiter, async (req, res, next) => {
    try {
      const table = resolveTable(req, res);
      if (!table) return;
      const body = req.body as { data?: unknown; deleted?: unknown };
      const incoming = Array.isArray(body?.data) ? body.data : [];
      const deletedIds = Array.isArray(body?.deleted)
        ? body.deleted.filter((id): id is string => typeof id === 'string').slice(0, 1000)
        : [];

      if (incoming.length > 5000) {
        res.status(413).json({ error: 'Too many rows in one request' });
        return;
      }

      const az = new Authorization(store, auth, req.auth!);
      if (table === 'couples' && az.coupleId === null) {
        res.status(403).json({ error: 'Not paired' });
        return;
      }
      if (deletedIds.length > 0 && (table === 'profiles' || table === 'couples')) {
        // Membership and account lifecycle are server operations (pairing,
        // admin endpoints), never a side effect of a data sync.
        res.status(403).json({ error: 'Deletion is not allowed for this table' });
        return;
      }

      const written = await store.mutate<Row[]>(table, async (rows) => {
        const byKey = new Map<string, Row>();
        for (const row of rows as Row[]) byKey.set(rowKey(row), row);
        const wrote: Row[] = [];

        for (const raw of incoming) {
          const row = ensureValidRow(raw);
          if (!row) continue;
          const existingRow = byKey.get(rowKey(row));
          const allowed = await az.canWrite(table, row, existingRow, rows as Row[]);
          if (!allowed) {
            throw Object.assign(new Error(`Not allowed to write ${table}`), { statusCode: 403 });
          }
          const sanitized = az.sanitize(table, row, existingRow);
          byKey.set(rowKey(sanitized), sanitized);
          wrote.push(sanitized);
        }

        for (const id of deletedIds) {
          const key = `id:${id}`;
          const existingRow = byKey.get(key);
          if (!existingRow) continue;
          const allowed = await az.canWrite(table, existingRow, existingRow, rows as Row[]);
          if (!allowed) {
            throw Object.assign(new Error(`Not allowed to delete from ${table}`), { statusCode: 403 });
          }
          byKey.delete(key);
        }

        const nextRows = Array.from(byKey.values());

        // Storage quotas: a couple cannot balloon a table, and a table file
        // itself stays bounded so a single sync can never exhaust the disk.
        const mine = nextRows.filter((r) =>
          az.coupleId !== null ? r.couple_id === az.coupleId : r.user_id === az.userId,
        ).length;
        if (mine > COUPLE_ROW_CAP) {
          throw Object.assign(new Error('Table quota exceeded for this couple'), { statusCode: 413 });
        }
        if (JSON.stringify(nextRows).length > TABLE_MAX_BYTES) {
          throw Object.assign(new Error('Table storage quota exceeded'), { statusCode: 413 });
        }

        return { rows: nextRows, result: wrote };
      });

      // Return only the rows this write touched (the caller already has its
      // own copy): echoing the whole table back amplified every write.
      const visible: Row[] = [];
      for (const row of written) {
        if (await az.canRead(table, row)) visible.push(row);
      }
      res.json({ success: true, data: visible, error: null });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode === 403) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      if (statusCode === 413) {
        res.status(413).json({ error: (err as Error).message });
        return;
      }
      next(err);
    }
  });

  return router;
}
