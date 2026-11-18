import { Router } from 'express';
import crypto from 'crypto';
import { JsonStore, store as defaultStore } from './store';
import {
  AuthService,
  CoupleRow,
  ProfileRow,
  UserRecord,
  disconnectUserSockets,
  requireAdmin,
  requireAuth,
  normalizeEmail,
  normalizeUsername,
  validatePassword,
} from './auth';
import { rateLimit } from './middleware/rateLimit.middleware';

interface PairRequest {
  id: string;
  requester_id: string;
  target_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  created_at: string;
  resolved_at: string | null;
}

const PAIR_REQUEST_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const COUPLE_DATA_TABLES = [
  'messages',
  'nudges',
  'todo_lists',
  'todo_items',
  'love_moments',
  'scheduled_messages',
  'calendar_events',
  'location_shares',
  'webrtc_signals',
  'daily_questions',
  'couple_daily_questions',
  'trivia_games',
  'message_reactions',
  'stories',
  'turns',
];

export class PeopleService {
  constructor(
    private readonly auth: AuthService,
    private readonly store: JsonStore = defaultStore,
  ) {}

  async findCoupleForUser(userId: string): Promise<CoupleRow | undefined> {
    const couples = await this.store.read<CoupleRow>('couples');
    return couples.find((c) => c.user1_id === userId || c.user2_id === userId);
  }

  async findProfile(userId: string): Promise<ProfileRow | undefined> {
    const profiles = await this.store.read<ProfileRow>('profiles');
    return profiles.find((p) => p.user_id === userId);
  }

  private async setPairedFlags(userIds: string[], paired: boolean): Promise<void> {
    await this.store.mutate<ProfileRow[]>('profiles', (rows) => ({
      rows: (rows as ProfileRow[]).map((p) =>
        userIds.includes(p.user_id)
          ? {
              ...p,
              is_paired: paired,
              // Being paired means the onboarding flow has nothing left to ask.
              onboarding_completed: paired ? true : p.onboarding_completed,
              updated_at: new Date().toISOString(),
            }
          : p,
      ),
      result: [],
    }));
  }

  /** Re-derive profiles.is_paired for one user from the couples table. */
  async recomputePairedFlag(userId: string): Promise<void> {
    const paired = Boolean(await this.findCoupleForUser(userId));
    await this.setPairedFlags([userId], paired);
  }

  async createCouple(a: string, b: string): Promise<CoupleRow> {
    if (a === b) throw Object.assign(new Error('Cannot pair a user with themselves'), { statusCode: 400 });
    if (!(await this.auth.findUserById(a)) || !(await this.auth.findUserById(b))) {
      throw Object.assign(new Error('User not found'), { statusCode: 404 });
    }
    if (await this.findCoupleForUser(a)) throw Object.assign(new Error('One user is already paired'), { statusCode: 409 });
    if (await this.findCoupleForUser(b)) throw Object.assign(new Error('One user is already paired'), { statusCode: 409 });

    const now = new Date().toISOString();
    const couple: CoupleRow = {
      id: crypto.randomUUID(),
      user1_id: a,
      user2_id: b,
      anniversary_date: null,
      next_visit_date: null,
      couple_icon: '💕',
      primary_color: '350 89% 60%',
      secondary_color: '350 80% 95%',
      font_choice: 'default',
      created_at: now,
      updated_at: now,
    };
    await this.store.mutate<CoupleRow[]>('couples', (rows) => ({
      rows: [...(rows as CoupleRow[]), couple],
      result: [],
    }));
    await this.setPairedFlags([a, b], true);
    await this.cancelPairRequestsFor([a, b], 'accepted');
    return couple;
  }

  async removeCouple(userId: string): Promise<CoupleRow | null> {
    const couple = await this.findCoupleForUser(userId);
    if (!couple) return null;
    await this.store.mutate<CoupleRow[]>('couples', (rows) => ({
      rows: (rows as CoupleRow[]).filter((c) => c.id !== couple.id),
      result: [],
    }));
    await this.setPairedFlags([couple.user1_id, couple.user2_id], false);
    // The couple's shared rows would otherwise be orphaned: visible to nobody,
    // retained forever, and unreachable after a re-pair (new couple id).
    for (const table of COUPLE_DATA_TABLES) {
      await this.store.mutate(table, (rows) => ({
        rows: (rows as Array<Record<string, unknown>>).filter((r) => r.couple_id !== couple.id),
        result: undefined,
      }));
    }
    return couple;
  }

  async createPairRequest(requesterId: string, input: { code?: string; userId?: string }): Promise<PairRequest> {
    if (await this.findCoupleForUser(requesterId)) {
      throw Object.assign(new Error('You are already paired'), { statusCode: 409 });
    }

    let target: UserRecord | undefined;
    if (input.userId) {
      target = await this.auth.findUserById(input.userId);
    } else if (input.code) {
      target = await this.auth.findUserByCoupleCode(input.code.trim().toUpperCase());
    }
    if (!target) throw Object.assign(new Error('No matching user'), { statusCode: 404 });
    if (target.id === requesterId) throw Object.assign(new Error("You can't pair with yourself"), { statusCode: 400 });
    if (await this.findCoupleForUser(target.id)) {
      throw Object.assign(new Error('That user is already paired'), { statusCode: 409 });
    }

    const existing = await this.store.read<PairRequest>('_pair_requests');
    const pendingFromCaller = existing.filter(
      (r) => r.status === 'pending' && r.requester_id === requesterId,
    ).length;
    if (pendingFromCaller >= 20) {
      throw Object.assign(new Error('Too many pending pairing requests'), { statusCode: 429 });
    }
    const duplicate = existing.find(
      (r) =>
        r.status === 'pending' &&
        ((r.requester_id === requesterId && r.target_id === target!.id) ||
          (r.requester_id === target!.id && r.target_id === requesterId)),
    );
    if (duplicate) return duplicate;

    const request: PairRequest = {
      id: crypto.randomUUID(),
      requester_id: requesterId,
      target_id: target.id,
      status: 'pending',
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    await this.store.mutate<PairRequest[]>('_pair_requests', (rows) => ({
      rows: [...(rows as PairRequest[]), request],
      result: [],
    }));
    return request;
  }

  async listPairRequests(userId: string): Promise<{
    incoming: Array<PairRequest & { requester: { username: string; display_name: string; avatar_url: string | null } }>;
    outgoing: Array<PairRequest & { target: { username: string; display_name: string; avatar_url: string | null } }>;
  }> {
    const now = Date.now();
    const requests = (await this.store.read<PairRequest>('_pair_requests')).filter(
      (r) => r.status === 'pending' && now - new Date(r.created_at).getTime() < PAIR_REQUEST_TTL_MS,
    );
    const profiles = await this.store.read<ProfileRow>('profiles');
    const publicProfile = (userId: string) => {
      const p = profiles.find((profile) => profile.user_id === userId);
      return {
        username: p?.username || '',
        display_name: p?.display_name || p?.username || '',
        avatar_url: p?.avatar_url || null,
      };
    };
    return {
      incoming: requests
        .filter((r) => r.target_id === userId)
        .map((r) => ({ ...r, requester: publicProfile(r.requester_id) })),
      outgoing: requests
        .filter((r) => r.requester_id === userId)
        .map((r) => ({ ...r, target: publicProfile(r.target_id) })),
    };
  }

  private async cancelPairRequestsFor(userIds: string[], status: PairRequest['status']): Promise<void> {
    await this.store.mutate<PairRequest[]>('_pair_requests', (rows) => ({
      rows: (rows as PairRequest[]).map((r) =>
        r.status === 'pending' && (userIds.includes(r.requester_id) || userIds.includes(r.target_id))
          ? { ...r, status, resolved_at: new Date().toISOString() }
          : r,
      ),
      result: [],
    }));
  }

  async resolvePairRequest(requestId: string, userId: string, action: 'accept' | 'decline' | 'cancel'): Promise<PairRequest> {
    const requests = await this.store.read<PairRequest>('_pair_requests');
    const request = requests.find((r) => r.id === requestId);
    if (!request || request.status !== 'pending') {
      throw Object.assign(new Error('Request not found'), { statusCode: 404 });
    }
    if (action === 'cancel' && request.requester_id !== userId) {
      throw Object.assign(new Error('Not found'), { statusCode: 404 });
    }
    if (action !== 'cancel' && request.target_id !== userId) {
      throw Object.assign(new Error('Not found'), { statusCode: 404 });
    }

    if (action === 'accept') {
      await this.createCouple(request.requester_id, request.target_id);
    }

    const status: PairRequest['status'] = action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'cancelled';
    const updated: PairRequest = { ...request, status, resolved_at: new Date().toISOString() };
    await this.store.mutate<PairRequest[]>('_pair_requests', (rows) => ({
      rows: (rows as PairRequest[]).map((r) => {
        if (r.id === requestId) return updated;
        // A pending counter-request becomes moot once one side accepts/declines.
        if (
          r.status === 'pending' &&
          ((r.requester_id === request.requester_id && r.target_id === request.target_id) ||
            (r.requester_id === request.target_id && r.target_id === request.requester_id))
        ) {
          return { ...r, status, resolved_at: updated.resolved_at };
        }
        return r;
      }),
      result: [],
    }));
    return updated;
  }

  /** Exact-match search only: no wildcard enumeration of the user base. */
  async searchPartner(userId: string, query: string): Promise<Array<Record<string, unknown>>> {
    const raw = query.trim().toLowerCase();
    if (raw.length < 3) return [];
    const profiles = await this.store.read<ProfileRow>('profiles');
    const couples = await this.store.read<CoupleRow>('couples');
    const paired = new Set<string>();
    for (const couple of couples) {
      paired.add(couple.user1_id);
      paired.add(couple.user2_id);
    }
    return profiles
      .filter((p) => {
        if (p.user_id === userId || paired.has(p.user_id)) return false;
        return (
          (p.email || '').toLowerCase() === raw ||
          (p.username || '').toLowerCase() === raw ||
          (p.display_name || '').toLowerCase() === raw
        );
      })
      .slice(0, 5)
      .map((p) => ({
        user_id: p.user_id,
        username: p.username,
        display_name: p.display_name,
        avatar_url: p.avatar_url,
        is_paired: false,
      }));
  }

  async listProfiles(): Promise<ProfileRow[]> {
    return this.store.read<ProfileRow>('profiles');
  }

  async listCouples(): Promise<CoupleRow[]> {
    return this.store.read<CoupleRow>('couples');
  }

  async deleteUser(userId: string): Promise<void> {
    await this.removeCouple(userId);
    await this.deleteUserData(userId);
    await this.store.mutate<UserRecord[]>('_users', (rows) => ({
      rows: (rows as UserRecord[]).filter((u) => u.id !== userId),
      result: [],
    }));
    await this.store.mutate<ProfileRow[]>('profiles', (rows) => ({
      rows: (rows as ProfileRow[]).filter((p) => p.user_id !== userId),
      result: [],
    }));
    await this.store.mutate('_sessions', (rows) => ({
      rows: (rows as Array<Record<string, unknown>>).filter((s) => s.user_id !== userId),
      result: undefined,
    }));
    await this.store.mutate<PairRequest[]>('_pair_requests', (rows) => ({
      rows: (rows as PairRequest[]).filter((r) => r.requester_id !== userId && r.target_id !== userId),
      result: [],
    }));
  }

  async deleteUserData(userId: string): Promise<void> {
    // Remove rows the user authored in couple-scoped tables.
    for (const table of COUPLE_DATA_TABLES) {
      await this.store.mutate(table, (rows) => ({
        rows: (rows as Array<Record<string, unknown>>).filter(
          (row) =>
            row.sender_id !== userId &&
            row.user_id !== userId &&
            row.created_by !== userId &&
            row.creator_id !== userId,
        ),
        result: undefined,
      }));
    }
    await this.store.mutate('push_subscriptions', (rows) => ({
      rows: (rows as Array<Record<string, unknown>>).filter((row) => row.user_id !== userId),
      result: undefined,
    }));
  }
}

function publicUser(user: UserRecord, isAdmin: boolean) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    couple_code: user.couple_code,
    is_admin: isAdmin,
    created_at: user.created_at,
  };
}

export function createPeopleRouter(auth: AuthService, people: PeopleService): Router {
  const router = Router();

  const requestLimiter = rateLimit({ windowMs: 60_000, max: 10, name: 'pair' });
  const searchLimiter = rateLimit({ windowMs: 60_000, max: 20, name: 'search' });
  const adminLimiter = rateLimit({ windowMs: 60_000, max: 60, name: 'admin' });

  router.post('/pair/requests', requireAuth, requestLimiter, async (req, res, next) => {
    try {
      const request = await people.createPairRequest(req.auth!.user.id, {
        code: typeof req.body?.code === 'string' ? req.body.code : undefined,
        userId: typeof req.body?.user_id === 'string' ? req.body.user_id : undefined,
      });
      res.status(201).json({ request });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode) {
        res.status(statusCode).json({ error: (err as Error).message });
        return;
      }
      next(err);
    }
  });

  router.get('/pair/requests', requireAuth, requestLimiter, async (req, res, next) => {
    try {
      res.json(await people.listPairRequests(req.auth!.user.id));
    } catch (err) {
      next(err);
    }
  });

  router.post('/pair/requests/:id/:action', requireAuth, requestLimiter, async (req, res, next) => {
    try {
      const action = req.params.action;
      if (action !== 'accept' && action !== 'decline' && action !== 'cancel') {
        res.status(400).json({ error: 'Unknown action' });
        return;
      }
      const request = await people.resolvePairRequest(req.params.id, req.auth!.user.id, action);
      res.json({ request });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode) {
        res.status(statusCode).json({ error: (err as Error).message });
        return;
      }
      next(err);
    }
  });

  router.post('/pair/unpair', requireAuth, requestLimiter, async (req, res, next) => {
    try {
      const couple = await people.removeCouple(req.auth!.user.id);
      if (!couple) {
        res.status(404).json({ error: 'No couple connection found' });
        return;
      }
      // Both sockets still hold the old couple room; drop them so they
      // reconnect with a fresh (post-unpair) session context.
      const io = req.app.locals.socketIO;
      if (io) {
        disconnectUserSockets(io, couple.user1_id);
        disconnectUserSockets(io, couple.user2_id);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  /** Legacy code-based pairing, kept only for admin/config tooling. Disabled. */
  router.post('/pair', requireAuth, requestLimiter, (_req, res) => {
    res.status(410).json({ error: 'Direct pairing is disabled. Send a pairing request instead.' });
  });

  router.get('/partner/search', requireAuth, searchLimiter, async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      res.json({ results: await people.searchPartner(req.auth!.user.id, q) });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // Admin
  // ---------------------------------------------------------------------------
  router.get('/admin/overview', requireAuth, requireAdmin, adminLimiter, async (_req, res, next) => {
    try {
      const users = await auth.listUsers();
      const profiles = await people.listProfiles();
      const couples = await people.listCouples();
      const accountIds = new Set(users.map((u) => u.id));
      const accountEmails = new Set(users.map((u) => (u.email || '').toLowerCase()).filter(Boolean));
      res.json({
        profiles: profiles.map((p) => ({
          ...p,
          has_account:
            accountIds.has(p.user_id) || accountEmails.has((p.email || '').toLowerCase()),
        })),
        couples,
        users: users.map((u) => publicUser(u, auth.isAdmin(u))),
        pending_resets: await auth.listPendingResets(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/users', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = validatePassword(req.body?.password);
      const username = normalizeUsername(req.body?.username);
      if (!email || !password || !username) {
        res.status(400).json({ error: 'Valid email, username (3-32 chars) and password (8+ chars) are required.' });
        return;
      }
      if (await auth.findUserByEmail(email)) {
        res.status(409).json({ error: 'Email already exists' });
        return;
      }
      if ((await auth.listUsers()).some((u) => u.username === username)) {
        res.status(409).json({ error: 'Username already taken' });
        return;
      }
      const { user, profile } = await auth.createUser({
        email,
        password,
        username,
        displayName: typeof req.body?.display_name === 'string' ? req.body.display_name : undefined,
      });
      res.status(201).json({ user: publicUser(user, auth.isAdmin(user)), profile });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/profiles/:profileId/adopt', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const profileId = req.params.profileId;
      const profile = (await people.listProfiles()).find((p) => p.id === profileId);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const password = validatePassword(req.body?.password);
      if (!password) {
        res.status(400).json({ error: 'Password must be 8-200 characters' });
        return;
      }
      const user = await auth.adoptProfile(profile, password, auth.adminEmail === (profile.email || '').toLowerCase());
      await people.recomputePairedFlag(user.id);
      res.status(201).json({ user: publicUser(user, auth.isAdmin(user)) });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode) {
        res.status(statusCode).json({ error: (err as Error).message });
        return;
      }
      next(err);
    }
  });

  router.post('/admin/users/:userId/password', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const password = validatePassword(req.body?.password);
      if (!password) {
        res.status(400).json({ error: 'Password must be 8+ characters' });
        return;
      }
      const user = await auth.findUserById(req.params.userId);
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      await auth.setPassword(user.id, password);
      await auth.resolveResetRequests(user.email);
      disconnectUserSockets(req.app.locals.socketIO, user.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/admin/users/:userId', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const user = await auth.findUserById(req.params.userId);
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      if (req.auth!.user.id === user.id) {
        res.status(400).json({ error: 'Delete your own account from another admin session' });
        return;
      }
      await people.deleteUserData(user.id);
      const removedCouple = await people.findCoupleForUser(user.id);
      await people.deleteUser(user.id);
      await auth.resolveResetRequests(user.email);
      disconnectUserSockets(req.app.locals.socketIO, user.id);
      if (removedCouple) {
        disconnectUserSockets(req.app.locals.socketIO,
          removedCouple.user1_id === user.id ? removedCouple.user2_id : removedCouple.user1_id);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/pair', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const user1 = typeof req.body?.user1_id === 'string' ? req.body.user1_id : '';
      const user2 = typeof req.body?.user2_id === 'string' ? req.body.user2_id : '';
      if (!user1 || !user2) {
        res.status(400).json({ error: 'user1_id and user2_id are required' });
        return;
      }
      const couple = await people.createCouple(user1, user2);
      res.status(201).json({ couple });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode) {
        res.status(statusCode).json({ error: (err as Error).message });
        return;
      }
      next(err);
    }
  });

  router.post('/admin/unpair', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const userId = typeof req.body?.user_id === 'string' ? req.body.user_id : '';
      if (!userId) {
        res.status(400).json({ error: 'user_id is required' });
        return;
      }
      const ok = await people.removeCouple(userId);
      if (!ok) {
        res.status(404).json({ error: 'No couple found' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export { PAIR_REQUEST_TTL_MS };
