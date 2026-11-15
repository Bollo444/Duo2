import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PresenceService } from './presence';

describe('PresenceService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is online while at least one socket is connected', () => {
    const presence = new PresenceService(1000);
    presence.connect('u1', 'a');
    expect(presence.state('u1').online).toBe(true);
    presence.connect('u1', 'b');
    presence.disconnect('u1', 'a');
    expect(presence.state('u1').online).toBe(true);
    expect(presence.state('u2').online).toBe(false);
  });

  it('waits out the grace period before reporting offline', () => {
    const presence = new PresenceService(1000);
    const changes: boolean[] = [];
    presence.onChange = (_id, state) => changes.push(state.online);

    presence.connect('u1', 'a');
    presence.disconnect('u1', 'a');
    expect(presence.state('u1').online).toBe(true);

    vi.advanceTimersByTime(999);
    expect(presence.state('u1').online).toBe(true);

    vi.advanceTimersByTime(1);
    expect(presence.state('u1').online).toBe(false);
    expect(changes).toEqual([true, false]);
  });

  it('cancels the offline transition when the user reconnects quickly', () => {
    const presence = new PresenceService(1000);
    const changes: boolean[] = [];
    presence.onChange = (_id, state) => changes.push(state.online);

    presence.connect('u1', 'a');
    presence.disconnect('u1', 'a');
    vi.advanceTimersByTime(400);
    presence.connect('u1', 'b');
    vi.advanceTimersByTime(5000);

    expect(presence.state('u1').online).toBe(true);
    expect(changes).toEqual([true]);
  });

  it('reports the last seen stamp once the user really leaves', () => {
    const presence = new PresenceService(1000);
    const idle = vi.fn();
    presence.connect('u1', 'a');
    presence.disconnect('u1', 'a', idle);
    vi.advanceTimersByTime(1000);

    expect(idle).toHaveBeenCalledTimes(1);
    expect(presence.state('u1').last_seen_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('keeps a seeded last-seen value without overriding a live one', () => {
    const presence = new PresenceService(1000);
    presence.seedLastSeen('u1', '2026-01-01T00:00:00.000Z');
    expect(presence.state('u1').last_seen_at).toBe('2026-01-01T00:00:00.000Z');
    presence.seedLastSeen('u1', '2026-02-02T00:00:00.000Z');
    expect(presence.state('u1').last_seen_at).toBe('2026-01-01T00:00:00.000Z');
  });
});
