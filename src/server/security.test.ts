import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import os from 'os';
import path from 'path';
import fs from 'fs/promises';
import { AuthService, createAuthRouter, requireAuth, sessionMiddleware } from './auth';
import { createDataRouter } from './dataApi';
import { PeopleService, createPeopleRouter } from './people';
import { JsonStore } from './store';

/**
 * Security regression tests for the authenticated data API.
 *
 * These exercise the properties the audit flagged: no unauthenticated access,
 * no cross-couple reads/writes, no spoofed ownership, no table traversal.
 */

let dataDir: string;
let app: express.Express;
let store: JsonStore;
let auth: AuthService;
let people: PeopleService;

async function buildApp() {
  if (dataDir) await fs.rm(dataDir, { recursive: true, force: true });
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'duo2-test-'));
  store = new JsonStore(dataDir);
  await store.init();
  auth = new AuthService(store);
  people = new PeopleService(auth, store);

  app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(sessionMiddleware(auth));
  app.use('/api/auth', createAuthRouter(auth));
  app.use('/api/db', requireAuth, createDataRouter(auth, store));
  app.use('/api', createPeopleRouter(auth, people));
  app.locals.authService = auth;
}

describe('authenticated data API', () => {
  let alice: ReturnType<typeof request.agent>;
  let bob: ReturnType<typeof request.agent>;
  let mallory: ReturnType<typeof request.agent>;

  let aliceId = '';
  let bobId = '';
  let malloryId = '';

  beforeAll(async () => {
    process.env.ADMIN_EMAIL = 'alice@example.test';
    await buildApp();

    alice = request.agent(app);
    bob = request.agent(app);
    mallory = request.agent(app);

    const aliceSignup = await alice.post('/api/auth/signup').send({
      email: 'alice@example.test',
      password: 'correct horse battery',
      username: 'alice',
    });
    expect(aliceSignup.status).toBe(201);
    aliceId = aliceSignup.body.user.id;
    expect(aliceSignup.body.user.is_admin).toBe(true);

    const bobSignup = await bob.post('/api/auth/signup').send({
      email: 'bob@example.test',
      password: 'another long password',
      username: 'bob',
    });
    expect(bobSignup.status).toBe(201);
    bobId = bobSignup.body.user.id;

    const mallorySignup = await mallory.post('/api/auth/signup').send({
      email: 'mallory@example.test',
      password: 'uninvited guest pass',
      username: 'mallory',
    });
    expect(mallorySignup.status).toBe(201);
    malloryId = mallorySignup.body.user.id;
  });

  afterAll(async () => {
    await fs.rm(dataDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated access to the data API', async () => {
    const anon = request(app);
    const res = await anon.get('/api/db/profiles');
    expect(res.status).toBe(401);
    const write = await anon.post('/api/db/messages').send({ data: [] });
    expect(write.status).toBe(401);
  });

  it('rejects unknown and path-traversal table names', async () => {
    for (const table of ['secrets', '..%2F..%2Fpackage', 'profiles%2F..%2Fusers', '_users']) {
      const res = await alice.get(`/api/db/${table}`);
      expect(res.status).toBe(404);
    }
  });

  it('does not leak another account profile before pairing', async () => {
    const res = await alice.get('/api/db/profiles');
    expect(res.status).toBe(200);
    const ids = res.body.data.map((row: { user_id: string }) => row.user_id);
    expect(ids).toContain(aliceId);
    expect(ids).not.toContain(bobId);
  });

  it('requires the other side to accept before a couple exists', async () => {
    const bobProfile = (await store.read<{ user_id: string; couple_code: string }>('profiles')).find(
      (profile) => profile.user_id === bobId,
    )!;
    const sent = await alice.post('/api/pair/requests').send({ code: bobProfile.couple_code });
    expect(sent.status).toBe(201);

    // Alice is still unpaired: no couple row visible, and writes to a couple fail.
    const beforeAccept = await alice.get('/api/db/couples');
    expect(beforeAccept.body.data).toHaveLength(0);
    const prematureWrite = await alice
      .post('/api/db/messages')
      .send({ data: [{ id: 'm-early', couple_id: 'whatever', sender_id: aliceId, content: 'hi' }] });
    expect(prematureWrite.status).toBe(403);

    const incoming = await bob.get('/api/pair/requests');
    expect(incoming.body.incoming).toHaveLength(1);
    const accepted = await bob.post(`/api/pair/requests/${incoming.body.incoming[0].id}/accept`).send({});
    expect(accepted.status).toBe(200);

    const couples = await alice.get('/api/db/couples');
    expect(couples.body.data).toHaveLength(1);

    // Pairing finishes onboarding for both sides, so a refresh lands in the app
    // instead of the onboarding success screen.
    const profiles = await store.read<{ user_id: string; onboarding_completed: boolean }>('profiles');
    expect(profiles.find((p) => p.user_id === aliceId)?.onboarding_completed).toBe(true);
    expect(profiles.find((p) => p.user_id === bobId)?.onboarding_completed).toBe(true);
  });

  it('scopes couple data and pins ownership', async () => {
    const coupleId = (await alice.get('/api/db/couples')).body.data[0].id;

    // Alice inserts a message but tries to impersonate Bob.
    const insert = await alice.post('/api/db/messages').send({
      data: [{ id: 'm1', couple_id: coupleId, sender_id: bobId, content: 'spoofed', message_type: 'text' }],
    });
    expect(insert.status).toBe(200);
    const stored = insert.body.data.find((row: { id: string }) => row.id === 'm1');
    expect(stored.sender_id).toBe(aliceId);

    // Bob can read it (same couple).
    const bobView = await bob.get('/api/db/messages');
    expect(bobView.body.data.map((row: { id: string }) => row.id)).toContain('m1');

    // Mallory cannot read or write that couple's data.
    const malloryView = await mallory.get('/api/db/messages');
    expect(malloryView.body.data).toHaveLength(0);
    const malloryWrite = await mallory
      .post('/api/db/messages')
      .send({ data: [{ id: 'm2', couple_id: coupleId, sender_id: malloryId, content: 'intrusion' }] });
    expect(malloryWrite.status).toBe(403);
  });

  it('prevents writing another account profile and protects server fields', async () => {
    const spoof = await alice.post('/api/db/profiles').send({
      data: [{ id: 'p-bob', user_id: bobId, display_name: 'Hacked' }],
    });
    expect(spoof.status).toBe(403);

    const aliceProfileId = (await store.read<{ user_id: string; id: string }>('profiles')).find(
      (profile) => profile.user_id === aliceId,
    )!.id;
    const selfUpdate = await alice.post('/api/db/profiles').send({
      data: [
        {
          id: aliceProfileId,
          user_id: aliceId,
          display_name: 'Alice',
          email: 'attacker-controlled@example.test',
          couple_code: 'AAAAAAAA',
          is_paired: true,
        },
      ],
    });
    expect(selfUpdate.status).toBe(200);
    const row = selfUpdate.body.data.find((profile: { user_id: string }) => profile.user_id === aliceId);
    expect(row.email).toBe('alice@example.test');
    expect(row.couple_code).not.toBe('AAAAAAAA');

    // A second profile row for the same account would pollute search and make
    // lookups order-dependent; creating one is rejected.
    const duplicate = await alice.post('/api/db/profiles').send({
      data: [{ id: 'p-alice-dup', user_id: aliceId, display_name: 'Dup' }],
    });
    expect(duplicate.status).toBe(403);
  });

  it('ignores client attempts to grant premium', async () => {
    const coupleId = (await alice.get('/api/db/couples')).body.data[0].id;
    const res = await alice.post('/api/db/couples').send({
      data: [{ id: coupleId, is_premium: true, premium_until: '2999-01-01T00:00:00Z' }],
    });
    expect(res.status).toBe(200);
    const row = res.body.data.find((couple: { id: string }) => couple.id === coupleId);
    expect(row.is_premium).not.toBe(true);
  });

  it('restricts the admin API to admins', async () => {
    const denied = await bob.get('/api/admin/overview');
    expect(denied.status).toBe(403);
    const allowed = await alice.get('/api/admin/overview');
    expect(allowed.status).toBe(200);
    expect(allowed.body.users.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(allowed.body)).not.toContain('password_hash');
  });

  it('invalidates the session on logout', async () => {
    const signout = await mallory.post('/api/auth/logout').send({});
    expect(signout.status).toBe(200);
    const after = await mallory.get('/api/db/profiles');
    expect(after.status).toBe(401);
  });

  it('rejects weak passwords and duplicate accounts', async () => {
    const weak = await request(app).post('/api/auth/signup').send({
      email: 'weak@example.test',
      password: 'short',
      username: 'weak',
    });
    expect(weak.status).toBe(400);

    const duplicate = await request(app).post('/api/auth/signup').send({
      email: 'alice@example.test',
      password: 'another long password',
      username: 'alice2',
    });
    expect(duplicate.status).toBe(409);
  });

  it('does not return reset codes or reveal account existence', async () => {
    const known = await request(app).post('/api/auth/reset-request').send({ email: 'alice@example.test' });
    const unknown = await request(app).post('/api/auth/reset-request').send({ email: 'nobody@example.test' });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(JSON.stringify(known.body)).not.toMatch(/\b\d{6}\b/);
    expect(known.body.message).toBe(unknown.body.message);
  });

  it('lets an admin adopt a legacy profile without orphaning its couple', async () => {
    // Data created by the old client-only auth has profiles and couples but no
    // credentials. Adoption must attach a login to the existing user id.
    const now = new Date().toISOString();
    const legacyUserId = '11111111-1111-4111-8111-111111111111';
    const legacyProfileId = '22222222-2222-4222-8222-222222222222';
    const legacyCoupleId = '33333333-3333-4333-8333-333333333333';

    await store.mutate('profiles', (rows) => ({
      rows: [
        ...rows,
        {
          id: legacyProfileId,
          user_id: legacyUserId,
          username: 'legacy',
          email: 'legacy@example.test',
          display_name: 'Legacy',
          couple_code: 'LEGACY01',
          is_paired: true,
          created_at: now,
          updated_at: now,
        },
      ],
      result: null,
    }));
    await store.mutate('couples', (rows) => ({
      rows: [
        ...rows,
        {
          id: legacyCoupleId,
          user1_id: legacyUserId,
          user2_id: malloryId,
          created_at: now,
          updated_at: now,
        },
      ],
      result: null,
    }));

    const overview = await alice.get('/api/admin/overview');
    const legacy = overview.body.profiles.find((p: { id: string }) => p.id === legacyProfileId);
    expect(legacy.has_account).toBe(false);

    const stolen = await bob.post(`/api/admin/profiles/${legacyProfileId}/adopt`).send({
      password: 'legacy long password',
    });
    expect(stolen.status).toBe(403);

    const adopted = await alice.post(`/api/admin/profiles/${legacyProfileId}/adopt`).send({
      password: 'legacy long password',
    });
    expect(adopted.status).toBe(201);
    expect(adopted.body.user.id).toBe(legacyUserId);
    expect(JSON.stringify(adopted.body)).not.toContain('password_hash');

    const again = await alice.post(`/api/admin/profiles/${legacyProfileId}/adopt`).send({
      password: 'another long password',
    });
    expect(again.status).toBe(409);

    const legacyAgent = request.agent(app);
    const login = await legacyAgent.post('/api/auth/login').send({
      email: 'legacy@example.test',
      password: 'legacy long password',
    });
    expect(login.status).toBe(200);
    const couples = await legacyAgent.get('/api/db/couples');
    expect(couples.status).toBe(200);
    expect(couples.body.data.map((c: { id: string }) => c.id)).toContain(legacyCoupleId);

    const refresh = await alice.get('/api/admin/overview');
    expect(refresh.body.profiles.find((p: { id: string }) => p.id === legacyProfileId).has_account).toBe(true);
  });

  it('filters reads by ids and bounds the write echo', async () => {
    const coupleId = (await alice.get('/api/db/couples')).body.data[0].id;
    const ids = ['q1', 'q2', 'q3'];
    await alice.post('/api/db/messages').send({
      data: ids.map((id) => ({ id, couple_id: coupleId, sender_id: aliceId, content: 'x' })),
    });
    const fetched = await alice.get('/api/db/messages?ids=q1,q3');
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.map((r: { id: string }) => r.id).sort()).toEqual(['q1', 'q3']);
    const limited = await alice.get('/api/db/messages?ids=q1,q2,q3&limit=1');
    expect(limited.body.data).toHaveLength(1);
  });

  it('locks an account after repeated failed logins', async () => {
    for (let i = 0; i < 5; i += 1) {
      const bad = await request(app).post('/api/auth/login').send({
        email: 'bob@example.test',
        password: `wrong-password-${i}`,
      });
      expect(bad.status).toBe(401);
    }
    // Even the correct password is refused while the lockout is active.
    const correct = await request(app).post('/api/auth/login').send({
      email: 'bob@example.test',
      password: 'another long password',
    });
    expect(correct.status).toBe(429);
    expect(correct.headers['retry-after']).toBeDefined();
    // A different mailbox is unaffected.
    const other = await request(app).post('/api/auth/login').send({
      email: 'mallory-lock@example.test',
      password: 'wrong password again',
    });
    expect(other.status).toBe(401);
  });

  it('rejects common and repeated-character passwords', async () => {
    for (const password of ['12345678', 'aaaaaaaa', 'password1', 'qwerty123']) {
      const res = await request(app).post('/api/auth/signup').send({
        email: `deny.${password}@example.test`,
        password,
        username: `deny_${password}`.replace(/[^a-z0-9_]/g, '_').slice(0, 32),
      });
      expect(res.status).toBe(400);
    }
  });

  it('purges couple data when the pair is undone', async () => {
    const coupleId = (await alice.get('/api/db/couples')).body.data[0].id;
    await alice.post('/api/db/messages').send({
      data: [{ id: 'doomed', couple_id: coupleId, sender_id: aliceId, content: 'secret' }],
    });
    const before = await alice.get('/api/db/messages?ids=doomed');
    expect(before.body.data).toHaveLength(1);

    const unpair = await bob.post('/api/pair/unpair').send({});
    expect(unpair.status).toBe(200);

    const after = await alice.get('/api/db/messages?ids=doomed');
    expect(after.body.data).toHaveLength(0);
    const persisted = await store.read<{ id: string }>('messages');
    expect(persisted.find((r) => r.id === 'doomed')).toBeUndefined();
    expect(await people.findCoupleForUser(aliceId)).toBeUndefined();
  });

  it('does not make the first signup an admin when no admin email is configured', async () => {
    delete process.env.ADMIN_EMAIL;
    await buildApp();
    try {
      const res = await request(app).post('/api/auth/signup').send({
        email: 'stranger@example.test',
        password: 'stranger danger pass',
        username: 'stranger',
      });
      expect(res.status).toBe(201);
      expect(res.body.user.is_admin).toBe(false);
      const overview = await request(app)
        .post('/api/auth/login')
        .send({ email: 'stranger@example.test', password: 'stranger danger pass' });
      expect(overview.status).toBe(200);
    } finally {
      process.env.ADMIN_EMAIL = 'alice@example.test';
    }
  });
});
