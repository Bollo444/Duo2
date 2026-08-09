import { useEffect, useRef } from 'react';
import { differenceInCalendarDays } from 'date-fns';
import { celebrate, getCelebrationIntensity } from '@/lib/celebrate';
import { computeDueMilestone, getCelebrated, markCelebrated } from '@/lib/milestones';
import { toast } from 'sonner';

interface CoupleLike {
  id: string;
  anniversary_date: string | null;
}

/**
 * useMilestoneCelebration - fires a one-shot soft confetti burst (via the
 * shared celebrate() bus) when the couple crosses the 30-day, 100-day or
 * 1-year anniversary milestone, and persists the celebration in localStorage
 * so it only happens once per milestone. Safe to mount once at the app root.
 */
export function useMilestoneCelebration(couple: CoupleLike | null) {
  const firedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!couple?.anniversary_date || firedForRef.current === couple.id) return;

    // Parse as local midnight: a bare 'YYYY-MM-DD' string parses as UTC, which
    // would shift the calendar-day math by a day in timezones far from UTC.
    const anniversary = new Date(`${couple.anniversary_date}T00:00:00`);
    if (Number.isNaN(anniversary.getTime())) return;

    const daysTogether = differenceInCalendarDays(new Date(), anniversary);
    const celebrated = getCelebrated(couple.id);
    const due = computeDueMilestone(daysTogether, celebrated);

    if (due) {
      // Session guard: never re-evaluate this couple in this session, whether
      // or not the burst actually fired (intensity may be off).
      firedForRef.current = couple.id;
      if (getCelebrationIntensity(couple.id) !== 'off') {
        // Only mark celebrated when the burst actually fires - a milestone
        // suppressed by intensity 'off' stays due, so re-enabling within the
        // grace window still celebrates it (and never fires twice, since the
        // next launch computes it as already celebrated).
        markCelebrated(couple.id, due.days);
        celebrate(due.count, due.type);
        toast.success(due.message);
      }
    }
  }, [couple]);
}
