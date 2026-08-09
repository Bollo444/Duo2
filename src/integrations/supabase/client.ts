/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Database } from './types';
import { io } from 'socket.io-client';

// ============================================================================
// DUOCONNECT OFFLINE-FIRST LOCAL DATABASE EMULATOR
// This emulator replaces Supabase entirely and stores all data in localStorage.
// It supports all standard CRUD operations, query builders, auth state, 
// and custom broadcast events for local "real-time" features.
// ============================================================================

// Helper to generate UUIDs
const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

// Seed initial demo data if empty
const initializeDemoData = () => {
  if (localStorage.getItem('duoconnect_mock_seeded')) return;

  const u1Id = 'user-alex-123';
  const u2Id = 'user-sam-456';
  const coupleId = 'couple-alex-sam-789';

  const defaultProfiles = [
    {
      id: generateUUID(),
      user_id: u1Id,
      username: 'alex',
      email: 'alex@duoconnect.app',
      display_name: 'Alex',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      mood: 'happy',
      couple_code: 'ALEX12',
      is_paired: true,
      onboarding_completed: true,
      created_at: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: generateUUID(),
      user_id: u2Id,
      username: 'sam',
      email: 'sam@duoconnect.app',
      display_name: 'Sam',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
      mood: 'excited',
      couple_code: 'SAM345',
      is_paired: true,
      onboarding_completed: true,
      created_at: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }
  ];

  const defaultCouples = [
    {
      id: coupleId,
      user1_id: u1Id,
      user2_id: u2Id,
      anniversary_date: '2024-02-14',
      next_visit_date: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0],
      couple_icon: 'heart',
      primary_color: '#ec4899',
      secondary_color: '#8b5cf6',
      font_choice: 'playfair',
      is_premium: true,
      created_at: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
    }
  ];

  const defaultMessages = [
    {
      id: generateUUID(),
      couple_id: coupleId,
      sender_id: u2Id,
      content: 'Hey! Did you see the cute doodle I drew for you in the Drawing Duel?',
      is_starred: true,
      created_at: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      sender_id: u1Id,
      content: 'Yes! It was so beautiful! It literally made my day ❤️',
      is_starred: true,
      created_at: new Date(Date.now() - 3600 * 1000 * 1.8).toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      sender_id: u1Id,
      content: 'I also added the groceries to our Shared Checklist by the way.',
      is_starred: false,
      created_at: new Date(Date.now() - 3600 * 1000 * 1.5).toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      sender_id: u2Id,
      content: 'Awesome, I am on it! I will grab them on my way back from work.',
      is_starred: false,
      created_at: new Date(Date.now() - 3600 * 1000 * 1.2).toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      sender_id: u1Id,
      content: 'Love you so much!',
      is_starred: false,
      created_at: new Date(Date.now() - 300 * 1000).toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      sender_id: u2Id,
      content: 'Love you too, always! 😘',
      is_starred: false,
      created_at: new Date(Date.now() - 60 * 1000).toISOString(),
    }
  ];

  const defaultTodos = [
    {
      id: generateUUID(),
      couple_id: coupleId,
      title: 'Pick up milk, eggs, and sourdough bread 🛒',
      completed: false,
      created_by: u1Id,
      assigned_to: u2Id,
      created_at: new Date().toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      title: 'Book a table at our favorite rooftop restaurant 🍽️',
      completed: true,
      completed_by: u1Id,
      created_by: u2Id,
      created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      title: 'Plan our summer coastal getaway ✈️',
      completed: false,
      created_by: u1Id,
      created_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
    }
  ];

  const defaultCalendarEvents = [
    {
      id: generateUUID(),
      couple_id: coupleId,
      created_by: u1Id,
      title: 'Romantic Candlelit Dinner 🕯️',
      description: 'Our regular Friday date night! Booking at La Bella Italia.',
      event_date: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
      end_date: new Date(Date.now() + 2 * 24 * 3600 * 1000 + 2 * 3600 * 1000).toISOString(),
      event_type: 'date',
      icon: '💑',
      color: '#EC4899',
      is_all_day: false,
      is_completed: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: generateUUID(),
      couple_id: coupleId,
      created_by: u2Id,
      title: 'Sunday Scenic Mountain Hike ⛰️',
      description: 'Packing some sandwiches and heading up to the peak trail.',
      event_date: new Date(Date.now() + 4 * 24 * 3600 * 1000).toISOString(),
      end_date: new Date(Date.now() + 4 * 24 * 3600 * 1000 + 4 * 3600 * 1000).toISOString(),
      event_type: 'trip',
      icon: '✈️',
      color: '#8B5CF6',
      is_all_day: false,
      is_completed: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  ];

  const defaultLoveMoments = [
    {
      id: 'lm-1',
      couple_id: coupleId,
      user_id: u1Id,
      sender_name: 'Alex',
      sender_avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      date: new Date().toISOString().split('T')[0],
      category: 'Acts of Kindness',
      title: 'Surprise Morning Coffee ☕',
      description: 'Woke up early to make my favorite cinnamon latte and left a sweet sticky note on the counter.',
      mood_emoji: '🥰',
      likes: [u2Id],
      partner_comment: 'You make the best coffee in the world! Loving this morning routine 💕',
      created_at: new Date().toISOString(),
    },
    {
      id: 'lm-2',
      couple_id: coupleId,
      user_id: u2Id,
      sender_name: 'Sam',
      sender_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
      date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
      category: 'Quality Time',
      title: 'Sunset Walk by the Lake 🌅',
      description: 'Walked hand in hand along the pier as the sky turned pink and orange. No phones, just us talking about our future plans.',
      mood_emoji: '🌟',
      likes: [u1Id, u2Id],
      partner_comment: 'One of my favorite evenings this month. Can’t wait for our weekend trip!',
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'lm-3',
      couple_id: coupleId,
      user_id: u1Id,
      sender_name: 'Alex',
      sender_avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      date: new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0],
      category: 'Laughter & Joy',
      title: 'Kitchen Cooking Dance Party 🕺💃',
      description: 'We burnt the garlic bread but laughed so hard trying to dance to 80s disco while plating pasta.',
      mood_emoji: '😂',
      likes: [u2Id],
      partner_comment: 'Burnt bread tasted great anyway because of the vibes! 😂',
      created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      id: 'lm-4',
      couple_id: coupleId,
      user_id: u2Id,
      sender_name: 'Sam',
      sender_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
      date: new Date(Date.now() - 3 * 86400000).toISOString().split('T')[0],
      category: 'Appreciation',
      title: 'Comforting Hug After Long Day 🫂',
      description: 'Gave me a huge warm hug as soon as I walked through the door after an exhausting day at work. Instantly felt all the stress melt away.',
      mood_emoji: '🌸',
      likes: [u1Id],
      partner_comment: 'Always here for you no matter how tough the day is ❤️',
      created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
    }
  ];

  localStorage.setItem('mock_db_profiles', JSON.stringify(defaultProfiles));
  localStorage.setItem('mock_db_couples', JSON.stringify(defaultCouples));
  localStorage.setItem('mock_db_messages', JSON.stringify(defaultMessages));
  localStorage.setItem('mock_db_todo_items', JSON.stringify(defaultTodos));
  localStorage.setItem('mock_db_calendar_events', JSON.stringify(defaultCalendarEvents));
  localStorage.setItem('mock_db_love_moments', JSON.stringify(defaultLoveMoments));
  localStorage.setItem('duoconnect_mock_seeded', 'true');
};

// Auto-seed on load
if (typeof window !== 'undefined') {
  initializeDemoData();
}

// ----------------------------------------------------------------------------
// SERVER PERSISTENCE SYNC HELPERS
// ----------------------------------------------------------------------------
async function fetchTableFromServer(table: string): Promise<any[]> {
  try {
    const res = await fetch(`/api/db/${table}`);
    if (res.ok) {
      const result = await res.json();
      if (result && result.not_found) {
        // Server doesn't have it yet! Let's push our current local storage data to seed the server.
        const currentLocalData = JSON.parse(localStorage.getItem(`mock_db_${table}`) || '[]');
        await pushTableToServer(table, currentLocalData);
        return currentLocalData;
      } else if (result && Array.isArray(result.data)) {
        const localDataRaw = localStorage.getItem(`mock_db_${table}`);
        const localData: any[] = localDataRaw ? JSON.parse(localDataRaw) : [];
        const serverData: any[] = result.data;

        // Smart 2-way merge: combine server items and local items by id or user_id
        const mergedMap = new Map<string, any>();
        serverData.forEach((item) => {
          const key = item.id || item.user_id;
          if (key) mergedMap.set(key, item);
        });

        let hasNewLocal = false;
        localData.forEach((item) => {
          const key = item.id || item.user_id;
          if (key) {
            if (!mergedMap.has(key)) {
              mergedMap.set(key, item);
              hasNewLocal = true;
            } else {
              const serverItem = mergedMap.get(key);
              const localTime = new Date(item.updated_at || item.created_at || 0).getTime();
              const serverTime = new Date(serverItem.updated_at || serverItem.created_at || 0).getTime();
              if (localTime >= serverTime) {
                mergedMap.set(key, item);
              }
            }
          }
        });

        const mergedList = Array.from(mergedMap.values());
        localStorage.setItem(`mock_db_${table}`, JSON.stringify(mergedList));

        if (hasNewLocal || mergedList.length > serverData.length) {
          await pushTableToServer(table, mergedList);
        }

        return mergedList;
      }
    }
  } catch (e) {
    console.warn(`Failed to fetch ${table} from server`, e);
  }
  const raw = localStorage.getItem(`mock_db_${table}`);
  return raw ? JSON.parse(raw) : [];
}

async function pushTableToServer(table: string, data: any[]) {
  try {
    await fetch(`/api/db/${table}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    });
  } catch (e) {
    console.warn(`Failed to push ${table} to server`, e);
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

      // Push updated table to server
      try {
        await pushTableToServer(this.table, remaining);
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
  autoConnect: true,
});

export function getCurrentCoupleId(): string | null {
  try {
    const rawSession = localStorage.getItem('mock_session');
    if (!rawSession) return null;
    const session = JSON.parse(rawSession);
    const userId = session?.user?.id;
    if (!userId) return null;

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

// Sync real-time DB changes from other clients
globalSocket.on('db-update', (payload: { table: string; type: string; data: any[] }) => {
  const { table, type, data } = payload;
  const key = `mock_db_${table}`;
  let currentData = JSON.parse(localStorage.getItem(key) || '[]');

  if (type === 'INSERT') {
    data.forEach(item => {
      if (!currentData.some((x: any) => x.id === item.id)) {
        currentData.push(item);
      }
    });
  } else if (type === 'UPDATE') {
    currentData = currentData.map((item: any) => {
      const updatedItem = data.find((x: any) => x.id === item.id);
      return updatedItem ? { ...item, ...updatedItem } : item;
    });
  } else if (type === 'DELETE') {
    const deletedIds = data.map(item => item.id);
    currentData = currentData.filter((item: any) => !deletedIds.includes(item.id));
  }

  localStorage.setItem(key, JSON.stringify(currentData));

  // Dispatch local event to trigger Supabase subscriptions
  window.dispatchEvent(new CustomEvent('mock_db_update_event', {
    detail: { type, table, data }
  }));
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

  presenceState() {
    try {
      const profiles = JSON.parse(localStorage.getItem('mock_db_profiles') || '[]');
      const state: Record<string, any[]> = {};
      profiles.forEach((p: any) => {
        state[p.user_id] = [{ presence_ref: p.user_id, online: true }];
      });
      return state;
    } catch {
      return {
        'user-alex-123': [{ presence_ref: 'user-alex-123', online: true }],
        'user-sam-456': [{ presence_ref: 'user-sam-456', online: true }],
      };
    }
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
// EMULATED AUTH CLIENT
// ----------------------------------------------------------------------------
class MockAuth {
  private listeners: Array<(event: string, session: any) => void> = [];

  constructor() {
    window.addEventListener('storage', (e) => {
      if (e.key === 'mock_session') {
        const session = e.newValue ? JSON.parse(e.newValue) : null;
        this.trigger('SIGNED_IN', session);
      }
    });
  }

  async signUp(options: { email: string; password?: string; options?: { data?: any } }) {
    const cleanEmail = options.email.trim().toLowerCase();
    const username = options.options?.data?.username || cleanEmail.split('@')[0];
    const displayName = options.options?.data?.display_name || username;
    const userId = generateUUID();

    const profilesKey = 'mock_db_profiles';
    const profiles = await fetchTableFromServer('profiles');
    
    if (profiles.some((p: any) => p.email?.toLowerCase() === cleanEmail)) {
      return { error: new Error(`An account with the email address "${cleanEmail}" already exists. If an account was set up for you, please Sign In with your email and password instead.`) } as any;
    }

    if (username && profiles.some((p: any) => p.username?.toLowerCase() === username.toLowerCase())) {
      return { error: new Error(`The username "@${username}" is already taken. Please choose a different username.`) } as any;
    }

    const newProfile = {
      id: generateUUID(),
      user_id: userId,
      username,
      email: cleanEmail,
      display_name: displayName,
      avatar_url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop',
      mood: 'neutral',
      couple_code: Math.floor(100000 + Math.random() * 900000).toString(),
      is_paired: false,
      onboarding_completed: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    profiles.push(newProfile);
    localStorage.setItem(profilesKey, JSON.stringify(profiles));
    await pushTableToServer('profiles', profiles);

    const session = {
      access_token: 'mock-session-' + generateUUID(),
      user: {
        id: userId,
        email: cleanEmail,
        user_metadata: options.options?.data || {},
      },
    };

    localStorage.setItem('mock_session', JSON.stringify(session));
    localStorage.setItem('mock_user', JSON.stringify(session.user));

    setTimeout(() => this.trigger('SIGNED_IN', session), 10);

    return { data: { user: session.user, session }, error: null } as any;
  }

  async signInWithPassword(options: { email: string; password?: string }) {
    const cleanEmail = options.email.trim().toLowerCase();
    const profilesKey = 'mock_db_profiles';
    const profiles = await fetchTableFromServer('profiles');
    let profile = profiles.find((p: any) => p.email?.toLowerCase() === cleanEmail);

    if (!profile) {
      // Auto-create profile on the fly to guarantee successful login for users!
      const userId = generateUUID();
      profile = {
        id: generateUUID(),
        user_id: userId,
        username: cleanEmail.split('@')[0],
        email: cleanEmail,
        display_name: cleanEmail.split('@')[0],
        avatar_url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop',
        mood: 'neutral',
        couple_code: Math.floor(100000 + Math.random() * 900000).toString(),
        is_paired: false,
        onboarding_completed: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      profiles.push(profile);
      localStorage.setItem(profilesKey, JSON.stringify(profiles));
      await pushTableToServer('profiles', profiles);
    }

    const session = {
      access_token: 'mock-session-' + generateUUID(),
      user: {
        id: profile.user_id,
        email: profile.email,
        user_metadata: {
          username: profile.username,
          display_name: profile.display_name,
        },
      },
    };

    localStorage.setItem('mock_session', JSON.stringify(session));
    localStorage.setItem('mock_user', JSON.stringify(session.user));

    setTimeout(() => this.trigger('SIGNED_IN', session), 10);

    return { data: { user: session.user, session }, error: null } as any;
  }

  async resetPasswordForEmail(email: string, options?: { redirectTo?: string }) {
    const cleanEmail = email.trim().toLowerCase();
    const profiles = await fetchTableFromServer('profiles');
    const profile = profiles.find((p: any) => p.email?.toLowerCase() === cleanEmail);
    if (!profile) {
      return { error: new Error('No user account found with this email address.') } as any;
    }
    // Record reset token / request
    const resetTokens = JSON.parse(localStorage.getItem('mock_reset_tokens') || '{}');
    const token = Math.floor(100000 + Math.random() * 900000).toString();
    resetTokens[cleanEmail] = { token, createdAt: new Date().toISOString() };
    localStorage.setItem('mock_reset_tokens', JSON.stringify(resetTokens));

    return { data: { message: 'Password reset code generated', code: token }, error: null } as any;
  }

  async updateUser(attributes: { password?: string; data?: any }) {
    const rawUser = localStorage.getItem('mock_user');
    if (attributes.password) {
      const passwords = JSON.parse(localStorage.getItem('mock_passwords') || '{}');
      if (rawUser) {
        const userObj = JSON.parse(rawUser);
        if (userObj.email) {
          passwords[userObj.email.toLowerCase()] = attributes.password;
          localStorage.setItem('mock_passwords', JSON.stringify(passwords));
        }
      }
    }
    return { data: { user: rawUser ? JSON.parse(rawUser) : null }, error: null } as any;
  }

  async signOut() {
    localStorage.removeItem('mock_session');
    localStorage.removeItem('mock_user');
    setTimeout(() => this.trigger('SIGNED_OUT', null), 10);
    return { error: null } as any;
  }

  onAuthStateChange(callback: (event: string, session: any) => void) {
    this.listeners.push(callback);
    const session = this.getSessionSync();
    setTimeout(() => callback(session ? 'SIGNED_IN' : 'SIGNED_OUT', session), 10);
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            this.listeners = this.listeners.filter(l => l !== callback);
          },
        },
      },
    };
  }

  private getSessionSync() {
    const raw = localStorage.getItem('mock_session');
    if (raw) {
      const session = JSON.parse(raw);
      if (session?.user?.id === 'user-alex-123' || session?.user?.id === 'user-sam-456') {
        localStorage.removeItem('mock_session');
        localStorage.removeItem('mock_user');
        return null;
      }
      return session;
    }
    return null;
  }

  async getSession() {
    return { data: { session: this.getSessionSync() }, error: null } as any;
  }

  async getUser() {
    const raw = localStorage.getItem('mock_user');
    return { data: { user: raw ? JSON.parse(raw) : null }, error: null } as any;
  }

  private trigger(event: string, session: any) {
    for (const listener of this.listeners) {
      try {
        listener(event, session);
      } catch (e) {
        console.error(e);
      }
    }
  }
}

// ----------------------------------------------------------------------------
// EXPORT COMPATIBLE SUPABASE INTERFACE
// ----------------------------------------------------------------------------
export const supabase = {
  auth: new MockAuth(),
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
      const profiles = await fetchTableFromServer('profiles');
      const query = (args?.search_query || '').toLowerCase();
      const matched = profiles.filter((p: any) => {
        if (p.is_paired) return false;
        const u = (p.username || '').toLowerCase();
        const e = (p.email || '').toLowerCase();
        const d = (p.display_name || '').toLowerCase();
        return u.includes(query) || e.includes(query) || d.includes(query);
      });
      return { data: matched, error: null };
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
      const userRaw = localStorage.getItem('mock_user');
      if (!userRaw) {
        return { data: false, error: new Error('Not logged in') };
      }
      const userObj = JSON.parse(userRaw);
      const userId = userObj.id;

      const profiles = await fetchTableFromServer('profiles');
      const couples = await fetchTableFromServer('couples');

      const targetCouple = couples.find((c: any) => c.user1_id === userId || c.user2_id === userId);
      if (!targetCouple) {
        return { data: false, error: new Error('No couple connection found') };
      }

      const user1Id = targetCouple.user1_id;
      const user2Id = targetCouple.user2_id;

      const remainingCouples = couples.filter((c: any) => c.id !== targetCouple.id);
      localStorage.setItem('mock_db_couples', JSON.stringify(remainingCouples));
      await pushTableToServer('couples', remainingCouples);

      const updatedProfiles = profiles.map((p: any) => {
        if (p.user_id === user1Id || p.user_id === user2Id) {
          return { ...p, is_paired: false, updated_at: new Date().toISOString() };
        }
        return p;
      });
      localStorage.setItem('mock_db_profiles', JSON.stringify(updatedProfiles));
      await pushTableToServer('profiles', updatedProfiles);

      return { data: true, error: null };
    }

    return { data: null, error: null };
  }
} as any;
