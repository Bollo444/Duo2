import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Sparkles, Heart, Wand2, History } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SafeImage } from '@/components/ui/SafeImage';
import { GIF_CATEGORIES, matchGifCategory } from '@/data/gifCategories';
import type { GifCategory } from '@/data/gifCategories';

interface GifResult {
  id: string;
  title: string;
  url: string;
  preview: string;
  tags?: string[];
}

interface GifPickerProps {
  isOpen: boolean;
  onSelect: (gifUrl: string) => void;
  onClose: () => void;
}

const pickerVariants = {
  initial: { opacity: 0, scale: 0.9, y: 20 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 400, damping: 25 },
  },
  exit: {
    opacity: 0,
    scale: 0.9,
    y: 20,
    transition: { duration: 0.15 },
  },
};

// Category chips now come from the shared @/data/gifCategories config, which the
// server's /api/gifs/search also imports — add a category once, both sides update.

const FALLBACK_SUGGESTIONS = ['kiss', 'hug', 'miss you', 'good night', 'dance', 'cute'];

// High quality verified animated GIFs curated for couples & messaging
const CURATED_GIFS: GifResult[] = [
  {
    id: 'curated-love-1',
    title: 'Love Heart Beat',
    url: 'https://i.giphy.com/3o7TKoWXm3okO1kgHC.gif',
    preview: 'https://i.giphy.com/3o7TKoWXm3okO1kgHC.gif',
    tags: ['love', 'heart', 'thinking of you', 'romance'],
  },
  {
    id: 'curated-kiss-1',
    title: 'Sweet Kiss',
    url: 'https://i.giphy.com/l2R0c1AX5k5605UGk.gif',
    preview: 'https://i.giphy.com/l2R0c1AX5k5605UGk.gif',
    tags: ['kiss', 'love', 'cute', 'spicy'],
  },
  {
    id: 'curated-hug-1',
    title: 'Warm Hug',
    url: 'https://i.giphy.com/v20Z9O1I02B5e.gif',
    preview: 'https://i.giphy.com/v20Z9O1I02B5e.gif',
    tags: ['hug', 'cuddle', 'love', 'miss you'],
  },
  {
    id: 'curated-cuddle-1',
    title: 'Cuddle Love',
    url: 'https://cdn.otakugifs.xyz/gifs/cuddle/f1cc78dc6802a2bc.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/cuddle/f1cc78dc6802a2bc.gif',
    tags: ['cuddle', 'hug', 'love', 'good night', 'miss you'],
  },
  {
    id: 'curated-airkiss-1',
    title: 'Blow Kiss',
    url: 'https://cdn.otakugifs.xyz/gifs/airkiss/7b4d25f8de3942bc.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/airkiss/7b4d25f8de3942bc.gif',
    tags: ['kiss', 'airkiss', 'love', 'cute', 'spicy'],
  },
  {
    id: 'curated-dance-1',
    title: 'Happy Dance',
    url: 'https://i.giphy.com/blSTtZehjAZ8I.gif',
    preview: 'https://i.giphy.com/blSTtZehjAZ8I.gif',
    tags: ['dance', 'happy', 'good morning', 'celebrate'],
  },
  {
    id: 'curated-blush-1',
    title: 'Blushing Love',
    url: 'https://i.giphy.com/G952i42WKyynS.gif',
    preview: 'https://i.giphy.com/G952i42WKyynS.gif',
    tags: ['blush', 'love', 'spicy', 'thinking of you', 'cute'],
  },
  {
    id: 'curated-handhold-1',
    title: 'Holding Hands',
    url: 'https://cdn.otakugifs.xyz/gifs/handhold/f9pOCLRlUU.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/handhold/f9pOCLRlUU.gif',
    tags: ['handhold', 'love', 'thinking of you', 'miss you'],
  },
  {
    id: 'curated-happy-1',
    title: 'Happy Joy',
    url: 'https://cdn.otakugifs.xyz/gifs/happy/k62NxdMQEv.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/happy/k62NxdMQEv.gif',
    tags: ['happy', 'good morning', 'love', 'dance'],
  },
  {
    id: 'curated-cheers-1',
    title: 'Cheers Celebration',
    url: 'https://cdn.otakugifs.xyz/gifs/cheers/c719a134dd76a24d.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/cheers/c719a134dd76a24d.gif',
    tags: ['cheers', 'celebrate', 'spicy', 'good morning'],
  },
];

// ── Masonry helpers ──────────────────────────────────────────────────────────
// Deterministic varied aspect ratios so the grid reads as masonry without
// needing per-image dimensions from the CDN.
const ASPECTS = ['aspect-square', 'aspect-[3/4]', 'aspect-[4/5]', 'aspect-[4/3]', 'aspect-[2/3]', 'aspect-[5/4]'];
const aspectFor = (id: string) => {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return ASPECTS[hash % ASPECTS.length];
};

// Skeleton blocks for the loading state (same masonry feel)
const SKELETON_ASPECTS = ['aspect-square', 'aspect-[3/4]', 'aspect-[4/5]', 'aspect-[4/3]', 'aspect-[2/3]', 'aspect-[5/4]', 'aspect-square', 'aspect-[3/4]'];

// ── Recents (persisted across sessions) ──────────────────────────────────────
const RECENTS_KEY = 'duoconnect_gif_recents';
const RECENTS_MAX = 8;

const loadRecents = (): GifResult[] => {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((g: GifResult) => g?.url) : [];
  } catch {
    return [];
  }
};

export function GifPicker({ isOpen, onSelect, onClose }: GifPickerProps) {
  const [search, setSearch] = useState('');
  const [gifs, setGifs] = useState<GifResult[]>(CURATED_GIFS);
  const [loading, setLoading] = useState(false);
  const [recents, setRecents] = useState<GifResult[]>(loadRecents);

  // Roving keyboard selection over the masonry grid. activeIndex drives both
  // focus and the visible ring (so Enter-from-search targets the highlighted
  // GIF even while the input still owns focus).
  const [activeIndex, setActiveIndex] = useState(-1);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const persistRecents = (next: GifResult[]) => {
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
      // storage full / private mode — recents are a nice-to-have, never fatal
    }
  };

  const addRecent = useCallback((gif: GifResult) => {
    setRecents((prev) => {
      const next = [gif, ...prev.filter((g) => g.url !== gif.url)].slice(0, RECENTS_MAX);
      persistRecents(next);
      return next;
    });
  }, []);

  const removeRecent = useCallback((url: string) => {
    setRecents((prev) => {
      const next = prev.filter((g) => g.url !== url);
      persistRecents(next);
      return next;
    });
  }, []);

  const trimmedSearch = search.trim().toLowerCase();
  // Shared with the server: matchGifCategory() both highlights the chip and
  // lets the server resolve the same category's reaction set.
  const activeCategory = matchGifCategory(trimmedSearch);

  const searchGifs = useCallback(async (query: string) => {
    setLoading(true);
    const trimmed = query.trim().toLowerCase();

    // 1. Try server endpoint first for real live GIF search
    let liveResults: GifResult[] = [];
    try {
      const res = await fetch(`/api/gifs/search?q=${encodeURIComponent(trimmed || 'love')}&limit=16`);
      if (res.ok) {
        const data = await res.json();
        if (data?.results && Array.isArray(data.results)) {
          liveResults = data.results;
        }
      }
    } catch (err) {
      console.warn('Server GIF search failed, falling back to local curation:', err);
    }

    // 2. Filter local curated list as supplement
    let localMatches = CURATED_GIFS;
    if (trimmed) {
      localMatches = CURATED_GIFS.filter((gif) =>
        gif.title.toLowerCase().includes(trimmed) ||
        gif.tags?.some((tag) => tag.toLowerCase().includes(trimmed) || trimmed.includes(tag))
      );
    }

    // Combine live server results + local matches without duplicates
    const combined = [...liveResults, ...localMatches];
    const uniqueMap = new Map<string, GifResult>();
    combined.forEach((item) => {
      if (item?.url && !uniqueMap.has(item.url)) {
        uniqueMap.set(item.url, item);
      }
    });

    // NOTE: we no longer silently fall back to CURATED_GIFS on no-match —
    // the empty state renders romantic suggestions instead.
    setGifs(Array.from(uniqueMap.values()));
    setLoading(false);
  }, []);

  // Reset + initial load when opened
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      searchGifs('');
    }
  }, [isOpen, searchGifs]);

  // Debounced search-as-you-type
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (isOpen) {
        searchGifs(search);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [search, isOpen, searchGifs]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const sendGif = useCallback((gif: GifResult) => {
    addRecent(gif);
    onSelect(gif.url);
    setSearch('');
  }, [addRecent, onSelect]);

  const handleSelect = (gif: GifResult, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    sendGif(gif);
  };

  const applyCategory = (cat: GifCategory) => {
    if (cat.id === activeCategory?.id) {
      setSearch('');
    } else {
      setSearch(cat.queries[0]);
    }
  };

  // Reset the roving selection whenever the result set changes so the first
  // tile is always the default Enter target.
  useEffect(() => {
    tileRefs.current = [];
    setActiveIndex(gifs.length > 0 ? 0 : -1);
  }, [gifs]);

  // The masonry uses CSS columns, so the row length is measured live from the
  // first tile's width — works at any breakpoint (2 cols mobile, 3 desktop).
  const getColumnCount = () => {
    const grid = gridRef.current;
    if (!grid) return 1;
    const first = grid.querySelector<HTMLElement>('[data-gif-tile]');
    if (!first || first.offsetWidth === 0) return 1;
    return Math.max(1, Math.round(grid.clientWidth / first.offsetWidth));
  };

  const focusTile = useCallback((index: number) => {
    if (gifs.length === 0) return;
    const clamped = Math.max(0, Math.min(gifs.length - 1, index));
    setActiveIndex(clamped);
    const el = tileRefs.current[clamped];
    el?.focus();
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [gifs.length]);

  const moveFocus = useCallback((dx: number, dy: number) => {
    if (gifs.length === 0) return;
    const cols = getColumnCount();
    const current = activeIndex >= 0 ? activeIndex : 0;
    focusTile(current + dx + dy * cols);
  }, [activeIndex, focusTile, gifs.length]);

  // Keyboard-first UX: typing filters (the input), arrows move across the
  // grid, Enter sends the highlighted GIF, Escape closes.
  const handlePickerKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    const inInput = target.tagName === 'INPUT';

    if (inInput) {
      // Down drops into the grid; Enter sends the highlighted GIF. Left/Right
      // keep caret movement while typing.
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusTile(activeIndex >= 0 ? activeIndex : 0);
      } else if (e.key === 'Enter' && gifs.length > 0 && !loading) {
        // Guard against the 250ms debounce race: don't send a stale hidden
        // tile while a fresh search is still loading (skeleton is showing).
        e.preventDefault();
        sendGif(gifs[activeIndex >= 0 ? activeIndex : 0]);
      }
      return;
    }

    // Focus is on a tile — full grid navigation. Enter/Space on a focused
    // button fire their native click (handleSelect), so no handling needed.
    switch (e.key) {
      case 'ArrowRight': e.preventDefault(); moveFocus(1, 0); break;
      case 'ArrowDown': e.preventDefault(); moveFocus(0, 1); break;
      case 'ArrowLeft': e.preventDefault(); moveFocus(-1, 0); break;
      case 'ArrowUp': e.preventDefault(); moveFocus(0, -1); break;
      case 'Home': e.preventDefault(); focusTile(0); break;
      case 'End': e.preventDefault(); focusTile(gifs.length - 1); break;
    }
  };

  const showEmptyState = !loading && gifs.length === 0;

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        variants={pickerVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        onKeyDown={handlePickerKeyDown}
        className="absolute bottom-full left-2 right-2 md:left-4 md:right-4 mb-2 z-50 bg-background/95 backdrop-blur-xl border border-rose-500/30 rounded-2xl shadow-2xl overflow-hidden"
        style={{ maxHeight: '460px' }}
      >
        {/* Header */}
        <div className="flex items-center gap-2 p-3 border-b border-border/60 bg-rose-500/5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-rose-500/70" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search GIFs (love, kiss, hug, spicy...)"
              className="pl-9 pr-8 h-9 rounded-xl bg-background/80 text-sm border-rose-500/20 focus-visible:ring-rose-500/50"
              autoFocus
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-rose-500 transition-colors"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-9 w-9 rounded-xl hover:bg-rose-500/10 hover:text-rose-500"
            type="button"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Category Chips */}
        <div className="flex items-center gap-1.5 p-2 border-b border-border/40 overflow-x-auto scrollbar-hide">
          <Sparkles className="h-3.5 w-3.5 text-rose-500 shrink-0 ml-1" />
          {GIF_CATEGORIES.map((cat) => {
            const active = cat.id === activeCategory?.id;
            return (
              <motion.button
                key={cat.id}
                type="button"
                onClick={() => applyCategory(cat)}
                className={`px-2.5 py-1 text-xs rounded-full shrink-0 flex items-center gap-1 transition-all ${
                  active
                    ? 'gradient-romantic text-white font-semibold shadow-sm'
                    : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/20 font-medium'
                }`}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </motion.button>
            );
          })}
        </div>

        {/* Recents Row */}
        {!trimmedSearch && recents.length > 0 && (
          <div className="px-2 pt-2 pb-1 border-b border-border/40 bg-rose-500/5">
            <div className="flex items-center gap-1 px-1 mb-1.5">
              <History className="h-3 w-3 text-rose-500" />
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                Recently Sent
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
              {recents.map((gif) => (
                <motion.div
                  key={gif.url}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => handleSelect(gif, e)}
                  onKeyDown={(e) => {
                    // Ignore keys that originate from child controls (e.g. the
                    // remove button) — otherwise Enter/Space on the ✕ would
                    // both send the GIF and remove it via event bubbling.
                    if ((e.target as HTMLElement) !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelect(gif, e as unknown as React.MouseEvent);
                    }
                  }}
                  className="relative group shrink-0 w-12 h-12 rounded-lg overflow-hidden bg-muted/40 border border-rose-500/20 hover:border-rose-500/60 transition-all shadow-sm cursor-pointer focus-visible:ring-2 focus-visible:ring-rose-500/60"
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  title={gif.title}
                  aria-label={`Send ${gif.title}`}
                >
                  <SafeImage
                    src={gif.preview}
                    alt={gif.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeRecent(gif.url);
                    }}
                    className="absolute -top-1 -right-1 hidden group-hover:flex items-center justify-center w-4 h-4 rounded-full bg-destructive text-white shadow-sm cursor-pointer"
                    aria-label={`Remove ${gif.title} from recents`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* GIF Grid / States */}
        <ScrollArea className="h-72 p-2">
          {loading ? (
            <div className="columns-2 sm:columns-3 gap-2">
              {SKELETON_ASPECTS.map((aspect, i) => (
                <div
                  key={i}
                  className={`mb-2 break-inside-avoid ${aspect} rounded-xl bg-rose-500/10 animate-pulse`}
                />
              ))}
            </div>
          ) : showEmptyState ? (
            <div className="flex flex-col items-center justify-center h-full py-8 px-6 text-center">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="mb-3"
              >
                <Wand2 className="h-10 w-10 text-rose-400/60 mx-auto" />
              </motion.div>
              <h4 className="text-sm font-semibold text-foreground">
                No GIFs found{trimmedSearch ? ` for "${trimmedSearch}"` : ''}
              </h4>
              <p className="text-xs text-muted-foreground mt-1 max-w-[260px]">
                Even Cupid strikes out sometimes. Try one of these sweet picks instead 💕
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
                {FALLBACK_SUGGESTIONS.map((term) => (
                  <motion.button
                    key={term}
                    type="button"
                    onClick={() => setSearch(term)}
                    className="px-2.5 py-1 text-xs rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/20 font-medium transition-all"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    {term}
                  </motion.button>
                ))}
              </div>
              {CURATED_GIFS.length > 0 && (
                <>
                  <p className="text-[10px] text-muted-foreground/70 mt-4 mb-1.5 flex items-center gap-1">
                    <Heart className="h-3 w-3 text-rose-400 fill-current" />
                    You might love these
                  </p>
                  <div className="grid grid-cols-3 gap-2 w-full max-w-[240px]">
                    {CURATED_GIFS.slice(0, 3).map((gif) => (
                      <motion.button
                        key={gif.id}
                        type="button"
                        onClick={(e) => handleSelect(gif, e)}
                        className="relative group aspect-square rounded-lg overflow-hidden bg-muted/40 border border-rose-500/20 hover:border-rose-500/60 transition-all shadow-sm"
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                      >
                        <SafeImage
                          src={gif.preview}
                          alt={gif.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                      </motion.button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div ref={gridRef} className="columns-2 sm:columns-3 gap-2 pb-2">
              {gifs.map((gif, i) => (
                <motion.button
                  key={gif.id}
                  type="button"
                  ref={(el) => {
                    tileRefs.current[i] = el;
                  }}
                  data-gif-tile
                  onClick={(e) => handleSelect(gif, e)}
                  aria-label={`${gif.title}, press Enter to send`}
                  className={`relative group mb-2 break-inside-avoid w-full ${aspectFor(gif.id)} rounded-xl overflow-hidden bg-muted/40 border border-rose-500/20 hover:border-rose-500/60 transition-all shadow-sm hover:shadow-[0_8px_24px_-6px_rgba(244,63,94,0.45)] hover:ring-2 hover:ring-rose-500/40 focus-visible:ring-2 focus-visible:ring-rose-500/60 ${
                    activeIndex === i ? 'ring-2 ring-rose-500/70' : ''
                  }`}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <SafeImage
                    src={gif.preview}
                    alt={gif.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-start justify-end p-2">
                    <span className="text-[10px] font-medium text-white drop-shadow-sm break-words line-clamp-1">
                      {gif.title}
                    </span>
                    <span className="text-[9px] text-white/60 flex items-center gap-0.5 mt-0.5">
                      <Heart className="h-2.5 w-2.5 fill-current" /> Send
                    </span>
                  </div>
                  <span className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity text-[9px] bg-black/40 text-white px-1.5 py-0.5 rounded-full backdrop-blur-sm">
                    💌
                  </span>
                </motion.button>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        <div className="px-3 py-1.5 border-t border-border/40 bg-muted/10 flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="flex items-center gap-2">
            <span>✨ Love & Reaction GIFs</span>
            <span className="hidden md:inline text-muted-foreground/50">
              · ↑↓←→ navigate · Enter send
            </span>
          </span>
          {showEmptyState ? (
            <span className="text-rose-500/80 font-medium">Try a suggestion 💕</span>
          ) : (
            <span className="text-xs">{gifs.length} available</span>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
