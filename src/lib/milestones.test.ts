import { describe, it, expect, beforeEach } from 'vitest';
import {
  computeDueMilestone,
  MILESTONES,
  MILESTONE_GRACE_DAYS,
  getCelebrated,
  markCelebrated,
} from './milestones';

describe('computeDueMilestone', () => {
  it('fires on the exact crossing day for every milestone', () => {
    for (const m of MILESTONES) {
      expect(computeDueMilestone(m.days, [])?.days).toBe(m.days);
    }
  });

  it('fires within the grace window after crossing', () => {
    expect(computeDueMilestone(31, [])?.days).toBe(30);
    expect(computeDueMilestone(33, [])?.days).toBe(30);
    expect(computeDueMilestone(103, [])?.days).toBe(100);
    expect(computeDueMilestone(368, [])?.days).toBe(365);
  });

  it('does not fire after the grace window (missed milestone)', () => {
    expect(computeDueMilestone(34, [])).toBeNull();
    expect(computeDueMilestone(200, [])).toBeNull();
    expect(computeDueMilestone(400, [])).toBeNull();
  });

  it('does not fire before a milestone', () => {
    expect(computeDueMilestone(29, [])).toBeNull();
    expect(computeDueMilestone(99, [])).toBeNull();
    expect(computeDueMilestone(364, [])).toBeNull();
  });

  it('does not fire for already-celebrated milestones', () => {
    expect(computeDueMilestone(30, [30])).toBeNull();
    expect(computeDueMilestone(100, [30, 100])).toBeNull();
    expect(computeDueMilestone(365, [30, 100, 365])).toBeNull();
  });

  it('never fires for future anniversaries (negative days)', () => {
    expect(computeDueMilestone(-5, [])).toBeNull();
    expect(computeDueMilestone(-1, [])).toBeNull();
  });

  it('the 1-year milestone uses the golden variant', () => {
    expect(computeDueMilestone(365, [])?.type).toBe('golden');
  });

  it('the 30/100-day milestones use the confetti variant', () => {
    expect(computeDueMilestone(30, [])?.type).toBe('confetti');
    expect(computeDueMilestone(100, [])?.type).toBe('confetti');
  });

  it('respects a custom grace window', () => {
    expect(computeDueMilestone(40, [], 10)?.days).toBe(30);
    expect(computeDueMilestone(41, [], 10)).toBeNull();
  });

  it('exposes a grace constant of 3 days', () => {
    expect(MILESTONE_GRACE_DAYS).toBe(3);
  });
});

describe('milestone localStorage persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns empty for a fresh couple', () => {
    expect(getCelebrated('c1')).toEqual([]);
  });

  it('persists and dedupes celebrated milestones', () => {
    markCelebrated('c1', 30);
    markCelebrated('c1', 30);
    markCelebrated('c1', 100);
    expect(getCelebrated('c1')).toEqual([30, 100]);
  });

  it('is isolated per couple', () => {
    markCelebrated('c1', 30);
    expect(getCelebrated('c2')).toEqual([]);
  });

  it('survives corrupt storage', () => {
    localStorage.setItem('duo:milestones:c1', '{not json');
    expect(getCelebrated('c1')).toEqual([]);
  });
});
