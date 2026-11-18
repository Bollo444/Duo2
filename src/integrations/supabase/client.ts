/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Database } from './types';
import { io } from 'socket.io-client';

// ============================================================================
// LOCAL CACHE + AUTHENTICATED SERVER API
//
// The UI reads from a localStorage cache so it stays responsive, but identity,
// authorization and persistence are enforced by the server. The session cookie
// is httpOnly; JavaScript only keeps a copy of the user identity for rendering.
// ============================================================================

const SESSION_KEY = 'mock_session';
const USER_KEY = 'mock_user';
const COUPLE_KEY = 'mock_couple';

export interface SessionUser {
  id: string;
  email: string;
  is_admin?: boolean;
  couple_id?: string | null;
  user_metadata?: { username?: string; display_name?: string };
}

export interface SessionPayload {
  access_token: string;
  expires_at?: string;
  user: SessionUser;
  profile?: any;
  couple?: any;
  partner_id?: string | null;
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getStoredSession(): SessionPayload | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.user?.id) return null;
    // Sessions minted by the pre-cookie client have no server-side counterpart.
    if (parsed.access_token && parsed.access_token !== 'cookie-session') {
      clearLocalSession();
      return null;
    }
    return { ...parsed, access_token: 'cookie-session' } as SessionPayload;
  } catch {
    return null;
  }
}

function cacheSession(payload: SessionPayload): void {
  const session = {
    access_token: 'cookie-session',
    expires_at: payload.expires_at,
    user: payload.user,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  localStorage.setItem(USER_KEY, JSON.stringify(payload.user));
  if (payload.couple) {
    localStorage.setItem(COUPLE_KEY, JSON.stringify(payload.couple));
    localStorage.setItem('mock_db_couples', JSON.stringify([payload.couple]));
  } else {
    localStorage.removeItem(COUPLE_KEY);
  }
  if (payload.profile) {
    localStorage.setItem('mock_db_profiles', JSON.stringify([payload.profile]));
  }
  // The socket may have been rejected before sign-in; reconnect now that the
  // session cookie exists.
  try {
    globalSocket.connect();
  } catch {
    /* socket not initialised yet */
  }
}

export function clearLocalSession(): void {
  // Drop identity and cached personal data so a shared device cannot read the
  // previous account's messages from localStorage after logout.
  for (const key of [
    SESSION_KEY,
    USER_KEY,
    COUPLE_KEY,
    'mock_db_profiles',
    'mock_db_couples',
    'mock_db_messages',
    'mock_db_todo_items',
    'mock_db_todo_lists',
    'mock_db_calendar_events',
    'mock_db_love_moments',
    'mock_db_nudges',
    'mock_db_message_reactions',
    'mock_db_scheduled_messages',
    'mock_db_location_shares',
    'mock_db_push_subscriptions',
    'mock_db_webrtc_signals',
    'mock_db_daily_questions',
    'mock_db_couple_daily_questions',
    'mock_db_trivia_games',
    'mock_db_stories',
    'mock_db_turns',
    'mock_passwords',
    'mock_reset_tokens',
  ]) {
    localStorage.removeItem(key);
  }
}

export interface ApiResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
}

async function apiRequest<T = any>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        'X-Requested-With': 'XMLHttpRequest',
        ...(init.headers || {}),
      },
    });
    let data: any = null;
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    return { ok: response.ok, status: response.status, data: data as T };
  } catch (err) {
    console.warn(`API request failed: ${path}`, err);
    return { ok: false, status: 0, data: null };
  }
}

export { apiRequest };

// ----------------------------------------------------------------------------
// SERVER PERSISTENCE SYNC HELPERS
// ----------------------------------------------------------------------------
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function mergeServerAndLocal(serverData: any[], localData: any[]) {
  const map = new Map<string, any>();
  for (const item of serverData) {
    const key = item?.id || item?.user_id;
    if (key) map.set(key, item);
  }
  let hasNewLocal = false;
  for (const item of localData) {
    const key = item?.id || item?.user_id;
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      hasNewLocal = true;
      continue;
    }
    const localTime = Date.parse(item.updated_at || item.created_at || 0);
    const serverTime = Date.parse(existing.updated_at || existing.created_at || 0);
    if (Number.isFinite(localTime) && localTime > serverTime) map.set(key, item);
  }
  return { rows: Array.from(map.values()), hasNewLocal };
}

async function fetchTableFromServer(table: string): Promise<any[]> {
  const localRaw = localStorage.getItem(`mock_db_${table}`);
  const localData: any[] = localRaw ? JSON.parse(localRaw) : [];

  const res = await apiRequest(`/api/db/${table}`);
  if (res.status === 401) {
    // Not signed in (or session expired): the local cache is read-only. If we
    // believed we had a session, drop it so the UI returns to sign-in.
    if (getStoredSession()) unauthorizedHandler?.();
    return localData;
  }
  if (!res.ok || !res.data || !Array.isArray((res.data as any).data)) {
    return localData;
  }

  const serverData: any[] = (res.data as any).data;
  const { rows, hasNewLocal } = mergeServerAndLocal(serverData, localData);
  localStorage.setItem(`mock_db_${table}`, JSON.stringify(rows));

  if (hasNewLocal) {
    // Offline edits are uploaded as upserts only; deletion is explicit so a
    // stale client can never erase rows it simply had not seen yet.
    await pushTableToServer(table, rows);
  }
  return rows;
}

async function pushTableToServer(table: string, data: any[], deletedIds: string[] = []): Promise<void> {
  const res = await apiRequest(`/api/db/${table}`, {
    method: 'POST',
    body: JSON.stringify({ data, deleted: deletedIds }),
  });
  if (res.status === 401) {
    unauthorizedHandler?.();
    return;
  }
  if (res.status === 403) {
    console.warn(`Server rejected ${table} write (out of scope for this account)`);
    return;
  }
  if (res.ok && res.data && Array.isArray((res.data as any).data)) {
    localStorage.setItem(`mock_db_${table}`, JSON.stringify((res.data as any).data));
  }
}

// ----------------------------------------------------------------------------
// MOCK BUILDER FOR DATABASE ACTIONS
// ----------------------------------------------------------------------------
class MockQueryBuilder {
  private table: string;
  private filters: Array<(item: any) => boolean> = [];
  private limitCount: number | null = null;
  private isSingle = false;
  private orderCol: string | null = null;
  private orderAsc = true;
  private operation: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private inputData: any = null;

  constructor(table: string) {
    this.table = table;
  }

  select(fields?: string) {
    if (this.operation === 'select') {
      this.operation = 'select';
    }
    return this;
  }

  insert(data: any) {
    this.operation = 'insert';
    this.inputData = data;
    return this;
  }

  update(data: any) {
    this.operation = 'update';
    this.inputData = data;
    return this;
  }

  delete() {
    this.operation = 'delete';
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push((item) => item[column] === value);
    return this;
  }

  neq(column: string, value: any) {
    this.filters.push((item) => item[column] !== value);
    return this;
  }

  not(column: string, operator: string, value: any) {
    if (operator === 'is' && value === null) {
      this.filters.push((item) => item[column] !== null && item[column] !== undefined);
    } else {
      this.filters.push((item) => item[column] !== value);
    }
    return this;
  }

  in(column: string, values: any[]) {
    this.filters.push((item) => Array.isArray(values) && values.includes(item[column]));
    return this;
  }

  gt(column: string, value: any) {
    this.filters.push((item) => item[column] > value);
    return this;
  }

  lt(column: string, value: any) {
    this.filters.push((item) => item[column] < value);
    return this;
  }

  gte(column: string, value: any) {
    this.filters.push((item) => item[column] >= value);
    return this;
  }

  lte(column: string, value: any) {
    this.filters.push((item) => item[column] <= value);
    return this;
  }

  or(expression: string) {
    // Or parser (e.g. "user1_id.eq.abc,user2_id.eq.abc")
    const parts = expression.split(',');
    this.filters.push((item) => {
      return parts.some((part) => {
        const subparts = part.trim().split('.');
        if (subparts.length >= 3) {
          const [col, op, val] = subparts;
          if (op === 'eq') {
            return String(item[col]) === String(val);
          }
        }
        return false;
      });
    });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderCol = column;
    this.orderAsc = options?.ascending !== false;
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  private getTableData(): any[] {
    const key = `mock_db_${this.table}`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  }

  private saveTableData(data: any[]) {
    const key = `mock_db_${this.table}`;
    localStorage.setItem(key, JSON.stringify(data));
  }

  async execute() {
    // Sync with the server first
    try {
      await fetchTableFromServer(this.table);
    } catch (e) {
      console.warn(`Error during pre-execute fetch of ${this.table}:`, e);
    }

    let data = this.getTableData();

    if (this.operation === 'select') {
      // Apply filters
      for (const filter of this.filters) {
        data = data.filter(filter);
      }

      // Apply ordering
      if (this.orderCol) {
        const col = this.orderCol;
        const asc = this.orderAsc;
        data.sort((a, b) => {
          if (a[col] < b[col]) return asc ? -1 : 1;
          if (a[col] > b[col]) return asc ? 1 : -1;
          return 0;
        });
      }

      // Apply limit
      if (this.limitCount !== null) {
        data = data.slice(0, this.limitCount);
      }

      if (this.isSingle) {
        return { data: data[0] || null, error: null };
      }

      return { data, error: null };
    }

    if (this.operation === 'insert') {
      const itemsToInsert = Array.isArray(this.inputData) ? this.inputData : [this.inputData];
      const inserted: any[] = [];
      for (const item of itemsToInsert) {
        const newItem = {
          id: item.id || generateUUID(),
          created_at: new Date().toISOString(),
          ...item,
        };
        data.push(newItem);
        inserted.push(newItem);
      }
      this.saveTableData(data);
      
      // Push updated table to server
      try {
        await pushTableToServer(this.table, data);
      } catch (e) {
        console.warn(`Failed to push insert to server for ${this.table}:`, e);
      }
      
      // Real-time custom event
      window.dispatchEvent(new CustomEvent('mock_db_update_event', {
        detail: { type: 'INSERT', table: this.table, data: inserted }
      }));

      // Emit socket event for real-time synchronization
      const coupleId = getCurrentCoupleId();
      if (coupleId) {
        globalSocket.emit('db-update', { roomId: coupleId, table: this.table, type: 'INSERT', data: inserted });
      }

      return { data: Array.isArray(this.inputData) ? inserted : inserted[0], error: null };
    }

    if (this.operation === 'update') {
      let updatedCount = 0;
      const updatedItems: any[] = [];
      data = data.map((item) => {
        const matches = this.filters.every(filter => filter(item));
        if (matches) {
          updatedCount++;
          const updatedItem = { ...item, ...this.inputData, updated_at: new Date().toISOString() };
          updatedItems.push(updatedItem);
          return updatedItem;
        }
        return item;
      });
      this.saveTableData(data);

      // Push updated table to server
      try {
        await pushTableToServer(this.table, data);
      } catch (e) {
        console.warn(`Failed to push update to server for ${this.table}:`, e);
      }

      if (updatedItems.length > 0) {
        window.dispatchEvent(new CustomEvent('mock_db_update_event', {
          detail: { type: 'UPDATE', table: this.table, data: updatedItems }
        }));
        
        // Emit socket event for real-time synchronization
        const coupleId = getCurrentCoupleId();
        if (coupleId) {
          globalSocket.emit('db-update', { roomId: coupleId, table: this.table, type: 'UPDATE', data: updatedItems });
        }
      }

      return { data: this.isSingle ? updatedItems[0] || null : updatedItems, error: null };
    }

    if (this.operation === 'delete') {
      const remaining: any[] = [];
      const deleted: any[] = [];
      for (const item of data) {
        const matches = this.filters.every(filter => filter(item));
        if (matches) {
          deleted.push(item);
        } else {
          remaining.push(item);
        }
      }
      this.saveTableData(remaining);

      // Push the deletion explicitly; rows the client never saw are untouched.
      try {
        await pushTableToServer(
          this.table,
          remaining,
          deleted.map((item) => item.id).filter((id): id is string => typeof id === 'string'),
        );
      } catch (e) {
        console.warn(`Failed to push delete to server for ${this.table}:`, e);
      }

      if (deleted.length > 0) {
        window.dispatchEvent(new CustomEvent('mock_db_update_event', {
          detail: { type: 'DELETE', table: this.table, data: deleted }
        }));
        
        // Emit socket event for real-time synchronization
        const coupleId = getCurrentCoupleId();
        if (coupleId) {
          globalSocket.emit('db-update', { roomId: coupleId, table: this.table, type: 'DELETE', data: deleted });
        }
      }

      return { data: deleted, error: null };
    }

    return { data: null, error: null };
  }

  // Promise thenable interface for direct await support
  then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    return this.execute().then(onfulfilled, onrejected);
  }
}

// ----------------------------------------------------------------------------
// SOCKET.IO REAL-TIME REPLICATION & GLOBAL CONTEXT
// ----------------------------------------------------------------------------
const socketUrl = import.meta.env.VITE_SERVER_URL || window.location.origin || '/';
export const globalSocket = io(socketUrl, {
  // Server is websocket-only (see app.ts Socket.IO config); matching it here
  // avoids the failed polling handshake noise (400s) on every connect.
  transports: ['websocket'],
  withCredentials: true,
  autoConnect: true,
});

// The socket authenticates with the same httpOnly session cookie. If the server
// rejects it, drop the cached identity so the UI returns to the sign-in screen.
globalSocket.on('connect_error', (err: Error) => {
  if (/unauthor/i.test(err?.message || '') && getStoredSession()) {
    authClient.handleUnauthorized();
  }
});

export function getCurrentCoupleId(): string | null {
  try {
    const session = getStoredSession();
    if (!session) return null;
    if (session.user.couple_id) return session.user.couple_id;

    const cachedCouple = JSON.parse(localStorage.getItem(COUPLE_KEY) || 'null');
    if (cachedCouple?.id) return cachedCouple.id;

    const userId = session.user.id;
    const couples = JSON.parse(localStorage.getItem('mock_db_couples') || '[]');
    const couple = couples.find((c: any) => c.user1_id === userId || c.user2_id === userId);
    return couple ? couple.id : null;
  } catch {
    return null;
  }
}

// Join the socket room automatically on connection or change
globalSocket.on('connect', () => {
  const coupleId = getCurrentCoupleId();
  if (coupleId) {
    globalSocket.emit('join-room', coupleId);
    console.log('[Socket] Connected & joined room:', coupleId);
  }
});

// Sync real-time DB changes from other clients.
//
// The relay is not trustworthy by itself: a malicious peer socket can emit
// rows that were never persisted. Before applying anything we ask the server
// for the authoritative state of exactly those row ids — rows the server does
// not know are dropped, and relayed content is replaced with what the server
// actually stores. The emitting client pushes to /api/db before it emits, so
// the verification read cannot race the write.
globalSocket.on('db-update', (payload: { table: string; type: string; data: any[] }) => {
  const { table, type, data } = payload;
  const key = `mock_db_${table}`;
  let currentData = JSON.parse(localStorage.getItem(key) || '[]');

  const apply = (rows: any[]) => {
    if (type === 'INSERT') {
      rows.forEach(item => {
        if (!currentData.some((x: any) => x.id === item.id)) {
          currentData.push(item);
        }
      });
    } else if (type === 'UPDATE') {
      currentData = currentData.map((item: any) => {
        const updatedItem = rows.find((x: any) => x.id === item.id);
        return updatedItem ? { ...item, ...updatedItem } : item;
      });
    } else if (type === 'DELETE') {
      const deletedIds = rows.map(item => item.id);
      currentData = currentData.filter((item: any) => !deletedIds.includes(item.id));
    }

    localStorage.setItem(key, JSON.stringify(currentData));

    // Dispatch local event to trigger Supabase subscriptions
    window.dispatchEvent(new CustomEvent('mock_db_update_event', {
      detail: { type, table, data: rows }
    }));
  };

  const ids = Array.from(
    new Set(data.map((item: any) => item?.id).filter((v: unknown): v is string => typeof v === 'string')),
  ).slice(0, 200);

  if (ids.length === 0) {
    apply([]);
    return;
  }

  fetch(`/api/db/${encodeURIComponent(table)}?ids=${encodeURIComponent(ids.join(','))}`, {
    credentials: 'same-origin',
  })
    .then(res => (res.ok ? res.json() : null))
    .then((body: { data?: any[] } | null) => {
      const serverRows = body?.data ?? [];
      const serverById = new Map<string, any>(serverRows.map((row: any) => [row.id, row]));
      if (type === 'DELETE') {
        // Only drop ids the server confirms are actually gone.
        apply(data.filter((item: any) => !serverById.has(item.id)));
      } else {
        // Substitute server truth; conjured rows disappear here.
        apply(data.filter((item: any) => serverById.has(item.id)).map((item: any) => serverById.get(item.id)));
      }
    })
    .catch(() => apply(data)); // offline: keep the optimistic behaviour
});

// Receive custom real-time broadcasts
globalSocket.on('broadcast', (payload: { channelName: string; event: string; payload: any }) => {
  window.dispatchEvent(new CustomEvent(`mock_broadcast:${payload.channelName}`, {
    detail: { event: payload.event, payload: payload.payload }
  }));
});

// ----------------------------------------------------------------------------
// MOCK CHANNEL FOR REAL-TIME EVENTS
// ----------------------------------------------------------------------------
class MockChannel {
  private name: string;
  private callbacks: Array<{ event: string; filter: any; callback: (payload: any) => void }> = [];
  private dbUpdateListener: (e: any) => void;
  private broadcastListener: (e: any) => void;

  constructor(name: string) {
    this.name = name;

    // Join room when subscribing
    const coupleId = getCurrentCoupleId();
    if (coupleId) {
      globalSocket.emit('join-room', coupleId);
    }

    this.dbUpdateListener = (e: any) => {
      const { type, table, data } = e.detail;
      const isSyncDisabled = localStorage.getItem('duoconnect_realtime_sync_enabled') === 'false';
      if (isSyncDisabled && (table === 'messages' || table === 'message_reactions')) {
        return;
      }
      this.callbacks.forEach(cb => {
        if (cb.event === 'postgres_changes' && cb.filter?.table === table) {
          data.forEach((item: any) => {
            cb.callback({
              eventType: type,
              new: type !== 'DELETE' ? item : {},
              old: type === 'DELETE' ? item : {},
            });
          });
        }
      });
    };

    this.broadcastListener = (e: any) => {
      const { event, payload } = e.detail;
      this.callbacks.forEach(cb => {
        if (cb.event === 'broadcast' && cb.filter?.event === event) {
          cb.callback({ payload });
        }
      });
    };

    window.addEventListener('mock_db_update_event', this.dbUpdateListener);
    window.addEventListener(`mock_broadcast:${this.name}`, this.broadcastListener);
  }

  on(event: string, filter: any, callback: (payload: any) => void) {
    this.callbacks.push({ event, filter, callback });
    return this;
  }

  subscribe(statusCallback?: (status: string) => void) {
    setTimeout(() => {
      if (statusCallback) statusCallback('SUBSCRIBED');
      
      const isPresence = this.name.startsWith('presence:');
      if (isPresence) {
        const presenceSyncCb = this.callbacks.find(cb => cb.event === 'presence' && cb.filter?.event === 'sync');
        if (presenceSyncCb) {
          presenceSyncCb.callback({});
        }
      }
    }, 50);
    return this;
  }

  unsubscribe() {
    window.removeEventListener('mock_db_update_event', this.dbUpdateListener);
    window.removeEventListener(`mock_broadcast:${this.name}`, this.broadcastListener);
    return this;
  }

  async send(payload: any) {
    window.dispatchEvent(new CustomEvent(`mock_broadcast:${this.name}`, {
      detail: { event: payload.event, payload: payload.payload }
    }));

    // Emit broadcast to partner via Socket.IO
    const coupleId = getCurrentCoupleId();
    if (coupleId) {
      globalSocket.emit('broadcast', {
        roomId: coupleId,
        channelName: this.name,
        event: payload.event,
        payload: payload.payload,
      });
    }
    return 'ok';
  }

  track(state: any) {
    return this;
  }

  untrack() {
    return this;
  }

  presenceState(): Record<string, any[]> {
    // Presence is authoritative on the server (see /api/presence and the
    // `presence:update` socket event); never invent local "online" entries.
    return {};
  }
}

// ----------------------------------------------------------------------------
// MOCK STORAGE UPLOAD / GET
// ----------------------------------------------------------------------------
class MockStorage {
  from(bucket: string) {
    return {
      upload: async (pathStr: string, file: File, options?: any) => {
        const readDataUrl = (f: File): Promise<string> => {
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(f);
          });
        };

        try {
          const dataUrl = await readDataUrl(file);
          const storageKey = `mock_storage_${bucket}_${pathStr}`;
          localStorage.setItem(storageKey, dataUrl);
          return { data: { path: pathStr }, error: null };
        } catch (e) {
          return { data: null, error: e as Error };
        }
      },
      getPublicUrl: (pathStr: string) => {
        const storageKey = `mock_storage_${bucket}_${pathStr}`;
        const dataUrl = localStorage.getItem(storageKey);
        return {
          data: {
            publicUrl: dataUrl || 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?w=500&auto=format&fit=crop'
          }
        };
      }
    };
  }
}

// ----------------------------------------------------------------------------
// SERVER-BACKED AUTH CLIENT
// The httpOnly session cookie is the credential; nothing here is trusted by the
// server, so a forged localStorage entry only breaks the forger's own UI.
// ----------------------------------------------------------------------------
class ServerAuth {
  private listeners: Array<(event: string, session: any) => void> = [];

  private buildSession(payload: SessionPayload) {
    return {
      access_token: 'cookie-session',
      expires_at: payload.expires_at,
      user: payload.user,
      profile: payload.profile,
      couple: payload.couple,
      partner_id: payload.partner_id ?? null,
    };
  }

  private errorMessage(data: any, fallback: string): Error {
    const message = typeof data?.error === 'string' ? data.error : fallback;
    return new Error(message);
  }

  async signUp(options: { email: string; password?: string; options?: { data?: any; turnstile_token?: string } }) {
    const metadata = options.options?.data || {};
    const res = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: options.email,
        password: options.password,
        username: metadata.username || String(options.email).split('@')[0],
        display_name: metadata.display_name,
        turnstile_token: options.options?.turnstile_token,
      }),
    });
    if (!res.ok || !res.data) {
      return { data: { user: null, session: null }, error: this.errorMessage(res.data, 'Sign up failed') } as any;
    }
    const payload = res.data as unknown as SessionPayload;
    cacheSession(payload);
    const session = this.buildSession(payload);
    setTimeout(() => this.trigger('SIGNED_IN', session), 10);
    return { data: { user: session.user, session }, error: null } as any;
  }

  async signInWithPassword(options: { email: string; password?: string; turnstile_token?: string }) {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: options.email,
        password: options.password,
        turnstile_token: options.turnstile_token,
      }),
    });
    if (!res.ok || !res.data) {
      return { data: { user: null, session: null }, error: this.errorMessage(res.data, 'Sign in failed') } as any;
    }
    const payload = res.data as unknown as SessionPayload;
    cacheSession(payload);
    const session = this.buildSession(payload);
    setTimeout(() => this.trigger('SIGNED_IN', session), 10);
    return { data: { user: session.user, session }, error: null } as any;
  }

  async resetPasswordForEmail(email: string) {
    const res = await apiRequest('/api/auth/reset-request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      return { data: null, error: this.errorMessage(res.data, 'Could not submit the reset request') } as any;
    }
    return { data: { message: (res.data as any)?.message ?? 'Request submitted' }, error: null } as any;
  }

  async updateUser(attributes: { password?: string; current_password?: string; data?: any }) {
    const session = getStoredSession();
    if (!session) return { data: { user: null }, error: new Error('Not signed in') } as any;
    if (attributes.password) {
      if (!attributes.current_password) {
        return {
          data: { user: null },
          error: new Error('Enter your current password to choose a new one.'),
        } as any;
      }
      const res = await apiRequest('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: attributes.current_password,
          new_password: attributes.password,
        }),
      });
      if (!res.ok) return { data: { user: null }, error: this.errorMessage(res.data, 'Password change failed') } as any;
    }
    return { data: { user: session.user }, error: null } as any;
  }

  async signOut() {
    await apiRequest('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) });
    this.handleUnauthorized();
    return { error: null } as any;
  }

  handleUnauthorized(): void {
    clearLocalSession();
    try {
      globalSocket.disconnect();
    } catch {
      /* socket may not be initialised yet */
    }
    setTimeout(() => this.trigger('SIGNED_OUT', null), 10);
  }

  onAuthStateChange(callback: (event: string, session: any) => void) {
    this.listeners.push(callback);
    const session = getStoredSession();
    setTimeout(() => callback(session ? 'SIGNED_IN' : 'SIGNED_OUT', session ? this.buildSession(session) : null), 10);
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            this.listeners = this.listeners.filter((listener) => listener !== callback);
          },
        },
      },
    };
  }

  private getSessionSync() {
    return getStoredSession();
  }

  /** Ask the server whether the cookie is still valid and refresh cached identity. */
  async refreshSession() {
    const res = await apiRequest('/api/auth/session');
    if (res.ok && res.data) {
      const payload = res.data as unknown as SessionPayload;
      cacheSession(payload);
      const session = this.buildSession(payload);
      this.trigger('SIGNED_IN', session);
      return { data: { session }, error: null } as any;
    }
    if (res.status === 401) {
      clearLocalSession();
      this.trigger('SIGNED_OUT', null);
    }
    return { data: { session: null }, error: null } as any;
  }

  async getSession() {
    const stored = this.getSessionSync();
    const res = await apiRequest('/api/auth/session');
    if (res.ok && res.data) {
      const payload = res.data as unknown as SessionPayload;
      cacheSession(payload);
      const session = this.buildSession(payload);
      return { data: { session }, error: null } as any;
    }
    if (res.status === 401) {
      // No valid cookie: never keep a cached identity around.
      if (stored) clearLocalSession();
      return { data: { session: null }, error: null } as any;
    }
    // Server unreachable — let the app render from cache (offline/PWA).
    if (stored) return { data: { session: this.buildSession(stored) }, error: null } as any;
    return { data: { session: null }, error: null } as any;
  }

  async getUser() {
    const session = this.getSessionSync();
    return { data: { user: session?.user ?? null }, error: null } as any;
  }
}

// ----------------------------------------------------------------------------
// EXPORT COMPATIBLE SUPABASE INTERFACE
// ----------------------------------------------------------------------------
export const authClient = new ServerAuth();
setUnauthorizedHandler(() => authClient.handleUnauthorized());

export const supabase = {
  auth: authClient,
  storage: new MockStorage(),

  from(table: string) {
    return new MockQueryBuilder(table) as any;
  },

  channel(name: string, options?: any) {
    return new MockChannel(name) as any;
  },

  removeChannel(channel: any) {
    if (channel && typeof channel.unsubscribe === 'function') {
      channel.unsubscribe();
    }
  },

  async rpc(name: string, args?: any) {
    if (name === 'search_partner') {
      const query = String(args?.search_query || '').trim();
      const res = await apiRequest(`/api/partner/search?q=${encodeURIComponent(query)}`);
      if (!res.ok) {
        return { data: null, error: new Error((res.data as any)?.error || 'Search failed') };
      }
      return { data: (res.data as any)?.results ?? [], error: null };
    }

    if (name === 'toggle_message_star') {
      const messageId = args?.message_id ?? args?.messageId ?? args?.p_message_id;
      if (typeof messageId !== 'string') {
        return { data: null, error: new Error('message_id is required') };
      }
      const rows = await fetchTableFromServer('messages');
      const target = rows.find((row: any) => row.id === messageId);
      if (!target) return { data: null, error: new Error('Message not found') };
      const next = rows.map((row: any) =>
        row.id === messageId
          ? { ...row, is_starred: !row.is_starred, updated_at: new Date().toISOString() }
          : row,
      );
      localStorage.setItem('mock_db_messages', JSON.stringify(next));
      await pushTableToServer('messages', next);
      return { data: !target.is_starred, error: null };
    }

    if (name === 'get_or_assign_daily_question') {
      const coupleId = args?.p_couple_id;
      const questions = [
        { id: 'q1', question_id: '1', question_text: 'What is your absolute favorite memory together?', question_type: 'memory', category: 'Romantic' },
        { id: 'q2', question_id: '2', question_text: 'What is one thing your partner does that always makes you smile?', question_type: 'habit', category: 'Appreciation' },
        { id: 'q3', question_id: '3', question_text: 'Where would you like to go on our next dream vacation?', question_type: 'future', category: 'Dreams' },
        { id: 'q4', question_id: '4', question_text: 'What was your very first impression of your partner when you met?', question_type: 'memory', category: 'Romantic' },
        { id: 'q5', question_id: '5', question_text: 'What is a small, unique habit of your partner that you secretly love?', question_type: 'habit', category: 'Love' },
      ];

      // Load all questions from couple_daily_questions table
      const key = 'mock_db_couple_daily_questions';
      const currentList = JSON.parse(localStorage.getItem(key) || '[]');
      
      // Find one assigned today or the latest one
      const todayStr = new Date().toISOString().split('T')[0];
      let assigned = currentList.find((q: any) => q.couple_id === coupleId && q.assigned_date === todayStr);
      
      if (!assigned) {
        // If there's none assigned today, get the latest one assigned overall for this couple, or assign a new one
        assigned = currentList.find((q: any) => q.couple_id === coupleId);
        if (!assigned) {
          const randomQ = questions[Math.floor(Math.random() * questions.length)];
          assigned = {
            id: generateUUID(),
            couple_id: coupleId,
            question_id: randomQ.question_id,
            question: randomQ.question_text,
            category: randomQ.category,
            assigned_date: todayStr,
            user1_answer: null,
            user2_answer: null,
            is_revealed: false,
            created_at: new Date().toISOString(),
          };
          currentList.push(assigned);
          localStorage.setItem(key, JSON.stringify(currentList));
          await pushTableToServer('couple_daily_questions', currentList);
        }
      }

      return { data: assigned, error: null };
    }

    if (name === 'unpair_users') {
      const res = await apiRequest('/api/pair/unpair', { method: 'POST', body: '{}' });
      if (!res.ok) {
        return { data: false, error: new Error((res.data as any)?.error || 'Unpair failed') };
      }
      localStorage.removeItem(COUPLE_KEY);
      localStorage.setItem('mock_db_couples', JSON.stringify([]));
      localStorage.setItem('mock_db_profiles', JSON.stringify([]));
      return { data: true, error: null };
    }

    return { data: null, error: null };
  }
} as any;
