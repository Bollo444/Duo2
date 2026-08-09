import type { CelebrationType } from './celebrate';

export interface Milestone {
  days: number;
  count: number;
  message: string;
  type: CelebrationType;
}

/**
 * Relationship milestones celebrated with a soft confetti burst on app launch.
 * The 1-year mark is 365 calendar days from the anniversary date (handles leap
 * years via date-fns calendar-day math) and fires the golden variant.
 */
export const MILESTONES: Milestone[] = [
  { days: 30, count: 20, message: '🎉 30 days together!', type: 'confetti' },
  { days: 100, count: 26, message: '🎉 100 days together!', type: 'confetti' },
  { days: 365, count: 32, message: '🎉 Happy 1-year anniversary!', type: 'golden' },
];

/**
 * Grace window: celebrate on the crossing day or up to a few days after, so
 * opening the app a day or two late still gets the burst. Also naturally
 * prevents older missed milestones from stacking when the app is opened long
 * after a crossing.
 */
export const MILESTONE_GRACE_DAYS = 3;

/**
 * Pure milestone selection. Returns the milestone that is currently due for
 * `daysTogether` (crossing day within the grace window, not yet celebrated),
 * or null. Negative `daysTogether` (future anniversary) never matches.
 */
export function computeDueMilestone(
  daysTogether: number,
  celebrated: number[],
  graceDays = MILESTONE_GRACE_DAYS
): Milestone | null {
  if (daysTogether < 0) return null;
  return (
    MILESTONES.find(
      (m) =>
        daysTogether >= m.days &&
        daysTogether <= m.days + graceDays &&
        !celebrated.includes(m.days)
    ) ?? null
  );
}

const CELEBRATED_KEY_PREFIX = 'duo:milestones:';

export function getCelebrated(coupleId: string): number[] {
  try {
    const raw = localStorage.getItem(CELEBRATED_KEY_PREFIX + coupleId);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export function markCelebrated(coupleId: string, days: number) {
  try {
    const next = [...new Set([...getCelebrated(coupleId), days])];
    localStorage.setItem(CELEBRATED_KEY_PREFIX + coupleId, JSON.stringify(next));
  } catch {
    // Storage unavailable (private mode, quota) - the burst may replay next
    // launch; harmless.
  }
}
