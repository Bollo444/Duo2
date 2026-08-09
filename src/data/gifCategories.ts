// ============================================================================
// GIF CATEGORIES — SINGLE SOURCE OF TRUTH
// ----------------------------------------------------------------------------
// This module is imported by BOTH sides of the app:
//   - Client:  `@/data/gifCategories`   (GifPicker chips + search)
//   - Server:  `../data/gifCategories`   (/api/gifs/search reaction mapping)
//
// Adding a category here (or adding a query / reaction to an existing one)
// updates the picker's chips AND the live GIF search in one place.
// ============================================================================

export interface GifCategory {
  id: string;
  label: string;
  emoji: string;
  /** Free-text terms shown as chips / used to match typed searches. */
  queries: string[];
  /** Valid OtakuGIFs reaction slugs to fetch for this category. */
  reactions: string[];
}

export const GIF_CATEGORIES: GifCategory[] = [
  {
    id: 'romance',
    label: 'Romance',
    emoji: '💘',
    queries: ['love', 'kiss', 'hug', 'heart', 'thinking of you'],
    reactions: ['love', 'kiss', 'hug', 'cuddle', 'blush', 'handhold', 'airkiss'],
  },
  {
    id: 'everyday',
    label: 'Everyday',
    emoji: '🌞',
    queries: ['good morning', 'good night', 'miss you', 'cute'],
    reactions: ['happy', 'smile', 'wave', 'wink', 'sleep', 'yawn', 'nuzzle'],
  },
  {
    id: 'celebrate',
    label: 'Celebrate',
    emoji: '🎉',
    queries: ['dance', 'cheers', 'happy'],
    reactions: ['dance', 'celebrate', 'cheers', 'clap', 'yay'],
  },
  {
    id: 'spicy',
    label: 'Spicy',
    emoji: '😈',
    queries: ['spicy', 'blush', 'airkiss'],
    reactions: ['blush', 'airkiss', 'kiss', 'smug', 'wink', 'shy'],
  },
];

/** Every reaction slug the OtakuGIFs API accepts (used for fuzzy matching). */
export const OTAKU_REACTIONS = [
  'airkiss', 'angrystare', 'bite', 'bleh', 'blush', 'brofist', 'celebrate', 'cheers', 'clap',
  'confused', 'cool', 'cry', 'cuddle', 'dance', 'drool', 'evillaugh', 'facepalm', 'handhold',
  'happy', 'headbang', 'hug', 'huh', 'kiss', 'laugh', 'lick', 'love', 'mad', 'nervous', 'no',
  'nom', 'nosebleed', 'nuzzle', 'nyah', 'pat', 'peek', 'pinch', 'poke', 'pout', 'punch', 'roll',
  'run', 'sad', 'scared', 'shout', 'shrug', 'shy', 'sigh', 'sing', 'sip', 'slap', 'sleep',
  'slowclap', 'smack', 'smile', 'smug', 'sneeze', 'sorry', 'stare', 'stop', 'surprised',
  'sweat', 'thumbsup', 'tickle', 'tired', 'wave', 'wink', 'woah', 'yawn', 'yay', 'yes',
];

/** Reactions shown for an empty / "all" / "featured" browse. */
export const FEATURED_REACTIONS = ['love', 'kiss', 'hug', 'cuddle', 'blush', 'happy', 'dance', 'cheers', 'wink'];

/** Fallback when nothing else matches (kept from the original server logic). */
const DEFAULT_REACTIONS = ['love', 'happy', 'blush', 'dance', 'kiss'];

/**
 * Match a free-text query to its category, if any.
 * Mirrors the picker's chip-highlight logic; returns undefined for empty input
 * so an untouched search never falsely highlights a category.
 */
export function matchGifCategory(query: string): GifCategory | undefined {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return undefined;
  return GIF_CATEGORIES.find((c) => c.queries.some((q) => trimmed.includes(q) || q.includes(trimmed)));
}

/**
 * Resolve a search query into the list of OtakuGIFs reaction slugs to fetch.
 * Priority:
 *   1. featured set for empty / "all" / "featured"
 *   2. the query's category (shared with the picker chips)
 *   3. fuzzy match against every known reaction
 *   4. keyword heuristics (kiss, hug, love, sad, sleep, hi, ...)
 *   5. a small romantic fallback set
 */
export function resolveReactions(query: string): string[] {
  const trimmed = query.trim().toLowerCase();

  if (!trimmed || trimmed === 'all' || trimmed === 'featured') {
    return FEATURED_REACTIONS;
  }

  const category = matchGifCategory(trimmed);
  if (category) return category.reactions;

  const fuzzy = OTAKU_REACTIONS.filter((r) => r.includes(trimmed) || trimmed.includes(r));
  if (fuzzy.length > 0) return fuzzy;

  if (/kiss|smooch|makeup|xoxo/i.test(trimmed)) return ['kiss', 'airkiss'];
  if (/hug|cuddle|embrace|hold/i.test(trimmed)) return ['hug', 'cuddle', 'nuzzle'];
  if (/love|heart|romantic|sweet|partner/i.test(trimmed)) return ['love', 'blush', 'handhold'];
  if (/happy|joy|smile|yay|woo/i.test(trimmed)) return ['happy', 'yay', 'smile', 'dance'];
  if (/dance|party|groove|celebrate/i.test(trimmed)) return ['dance', 'celebrate', 'cheers'];
  if (/cry|sad|miss|sorry/i.test(trimmed)) return ['cry', 'sad', 'sorry'];
  if (/sleep|night|bed|tired|yawn/i.test(trimmed)) return ['sleep', 'yawn', 'tired'];
  if (/hi|hello|wave|bye/i.test(trimmed)) return ['wave', 'wink'];
  return DEFAULT_REACTIONS;
}
