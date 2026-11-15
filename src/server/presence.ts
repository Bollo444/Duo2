import type { Server as IOServer } from 'socket.io';

export interface PresenceState {
  online: boolean;
  last_seen_at: string | null;
}

const DEFAULT_GRACE_MS = 8000;

/**
 * Tracks which users currently have an authenticated socket.
 *
 * A user is online while at least one socket is connected. Going offline is
 * delayed by a short grace period so a page reload or navigation does not flap
 * the partner's status; reconnecting inside that window cancels the transition.
 */
export class PresenceService {
  private readonly sockets = new Map<string, Set<string>>();
  private readonly lastSeen = new Map<string, string>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Called whenever a user's effective state changes. */
  onChange: ((userId: string, state: PresenceState) => void) | null = null;

  constructor(private readonly graceMs: number = DEFAULT_GRACE_MS) {}

  connect(userId: string, socketId: string): void {
    const wasOnline = this.state(userId).online;
    const pending = this.timers.get(userId);
    if (pending) {
      clearTimeout(pending);
      this.timers.delete(userId);
    }

    const sockets = this.sockets.get(userId) ?? new Set<string>();
    sockets.add(socketId);
    this.sockets.set(userId, sockets);

    if (!wasOnline) this.onChange?.(userId, this.state(userId));
  }

  /**
   * `onIdle` runs once the grace period elapses with no socket left, so callers
   * can persist the final last-seen stamp.
   */
  disconnect(userId: string, socketId: string, onIdle?: (userId: string, lastSeen: string) => void): void {
    const sockets = this.sockets.get(userId);
    if (!sockets) return;
    sockets.delete(socketId);
    if (sockets.size > 0) return;

    const pending = this.timers.get(userId);
    if (pending) clearTimeout(pending);

    this.timers.set(
      userId,
      setTimeout(() => {
        this.timers.delete(userId);
        if ((this.sockets.get(userId)?.size ?? 0) > 0) return;
        const stamp = new Date().toISOString();
        this.lastSeen.set(userId, stamp);
        onIdle?.(userId, stamp);
        this.onChange?.(userId, this.state(userId));
      }, this.graceMs),
    );
  }

  state(userId: string | null | undefined): PresenceState {
    if (!userId) return { online: false, last_seen_at: null };
    return {
      // A pending offline transition still counts as online (grace period).
      online: (this.sockets.get(userId)?.size ?? 0) > 0 || this.timers.has(userId),
      last_seen_at: this.lastSeen.get(userId) ?? null,
    };
  }

  /** Seed the last-seen value from storage so it outlives a restart. */
  seedLastSeen(userId: string, lastSeen: string | null | undefined): void {
    if (!lastSeen || this.lastSeen.has(userId)) return;
    this.lastSeen.set(userId, lastSeen);
  }

  /** Kept for symmetry; the socket layer owns the actual server instance. */
  attach(_io: IOServer): void {}
}
