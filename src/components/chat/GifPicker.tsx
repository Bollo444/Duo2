import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Loader2, Sparkles } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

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
    transition: { type: 'spring' as const, stiffness: 400, damping: 25 }
  },
  exit: { 
    opacity: 0, 
    scale: 0.9, 
    y: 20,
    transition: { duration: 0.15 }
  },
};

const TRENDING_SEARCHES = [
  'love', 
  'kiss', 
  'hug', 
  'miss you', 
  'good morning', 
  'good night', 
  'thinking of you', 
  'heart',
  'dance',
  'spicy',
  'cute'
];

// High quality verified animated GIFs curated for couples & messaging
const CURATED_GIFS: GifResult[] = [
  {
    id: 'curated-love-1',
    title: 'Love Heart Beat',
    url: 'https://i.giphy.com/3o7TKoWXm3okO1kgHC.gif',
    preview: 'https://i.giphy.com/3o7TKoWXm3okO1kgHC.gif',
    tags: ['love', 'heart', 'thinking of you', 'romance']
  },
  {
    id: 'curated-kiss-1',
    title: 'Sweet Kiss',
    url: 'https://i.giphy.com/l2R0c1AX5k5605UGk.gif',
    preview: 'https://i.giphy.com/l2R0c1AX5k5605UGk.gif',
    tags: ['kiss', 'love', 'cute', 'spicy']
  },
  {
    id: 'curated-hug-1',
    title: 'Warm Hug',
    url: 'https://i.giphy.com/v20Z9O1I02B5e.gif',
    preview: 'https://i.giphy.com/v20Z9O1I02B5e.gif',
    tags: ['hug', 'cuddle', 'love', 'miss you']
  },
  {
    id: 'curated-cuddle-1',
    title: 'Cuddle Love',
    url: 'https://cdn.otakugifs.xyz/gifs/cuddle/f1cc78dc6802a2bc.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/cuddle/f1cc78dc6802a2bc.gif',
    tags: ['cuddle', 'hug', 'love', 'good night', 'miss you']
  },
  {
    id: 'curated-airkiss-1',
    title: 'Blow Kiss',
    url: 'https://cdn.otakugifs.xyz/gifs/airkiss/7b4d25f8de3942bc.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/airkiss/7b4d25f8de3942bc.gif',
    tags: ['kiss', 'airkiss', 'love', 'cute', 'spicy']
  },
  {
    id: 'curated-dance-1',
    title: 'Happy Dance',
    url: 'https://i.giphy.com/blSTtZehjAZ8I.gif',
    preview: 'https://i.giphy.com/blSTtZehjAZ8I.gif',
    tags: ['dance', 'happy', 'good morning', 'celebrate']
  },
  {
    id: 'curated-blush-1',
    title: 'Blushing Love',
    url: 'https://i.giphy.com/G952i42WKyynS.gif',
    preview: 'https://i.giphy.com/G952i42WKyynS.gif',
    tags: ['blush', 'love', 'spicy', 'thinking of you', 'cute']
  },
  {
    id: 'curated-handhold-1',
    title: 'Holding Hands',
    url: 'https://cdn.otakugifs.xyz/gifs/handhold/f9pOCLRlUU.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/handhold/f9pOCLRlUU.gif',
    tags: ['handhold', 'love', 'thinking of you', 'miss you']
  },
  {
    id: 'curated-happy-1',
    title: 'Happy Joy',
    url: 'https://cdn.otakugifs.xyz/gifs/happy/k62NxdMQEv.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/happy/k62NxdMQEv.gif',
    tags: ['happy', 'good morning', 'love', 'dance']
  },
  {
    id: 'curated-cheers-1',
    title: 'Cheers Celebration',
    url: 'https://cdn.otakugifs.xyz/gifs/cheers/c719a134dd76a24d.gif',
    preview: 'https://cdn.otakugifs.xyz/gifs/cheers/c719a134dd76a24d.gif',
    tags: ['cheers', 'celebrate', 'spicy', 'good morning']
  }
];

// OtakuGIFs reaction mapper for live GIF fetching
const REACTION_MAP: Record<string, string[]> = {
  kiss: ['kiss', 'airkiss'],
  hug: ['hug', 'cuddle'],
  love: ['love', 'blush', 'handhold'],
  'miss you': ['cuddle', 'hug', 'love'],
  'good morning': ['happy', 'dance', 'cheers'],
  'good night': ['cuddle', 'blush'],
  'thinking of you': ['blush', 'love', 'handhold'],
  heart: ['love', 'blush'],
  dance: ['dance', 'celebrate'],
  spicy: ['blush', 'airkiss', 'kiss'],
  cute: ['happy', 'blush', 'handhold']
};

export function GifPicker({ isOpen, onSelect, onClose }: GifPickerProps) {
  const [search, setSearch] = useState('');
  const [gifs, setGifs] = useState<GifResult[]>(CURATED_GIFS);
  const [loading, setLoading] = useState(false);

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
      localMatches = CURATED_GIFS.filter(gif => 
        gif.title.toLowerCase().includes(trimmed) ||
        gif.tags?.some(tag => tag.toLowerCase().includes(trimmed) || trimmed.includes(tag))
      );
    }

    // Combine live server results + local matches without duplicates
    const combined = [...liveResults, ...localMatches];
    const uniqueMap = new Map<string, GifResult>();
    combined.forEach(item => {
      if (item?.url && !uniqueMap.has(item.url)) {
        uniqueMap.set(item.url, item);
      }
    });

    const finalResults = Array.from(uniqueMap.values());
    setGifs(finalResults.length > 0 ? finalResults : CURATED_GIFS);
    setLoading(false);
  }, []);

  // Load featured GIFs when opened
  useEffect(() => {
    if (isOpen) {
      searchGifs(search);
    }
  }, [isOpen, search, searchGifs]);

  // Debounced search
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (isOpen) {
        searchGifs(search);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [search, isOpen, searchGifs]);

  const handleSelect = (gif: GifResult, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onSelect(gif.url);
    setSearch('');
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        variants={pickerVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="absolute bottom-full left-2 right-2 md:left-4 md:right-4 mb-2 z-50 bg-background/95 backdrop-blur-xl border border-rose-500/30 rounded-2xl shadow-2xl overflow-hidden"
        style={{ maxHeight: '420px' }}
      >
        {/* Header */}
        <div className="flex items-center gap-2 p-3 border-b border-border/60 bg-rose-500/5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-rose-500/70" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search GIFs (love, kiss, hug, spicy...)"
              className="pl-9 h-9 rounded-xl bg-background/80 text-sm border-rose-500/20 focus-visible:ring-rose-500/50"
              autoFocus
            />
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

        {/* Quick Search Tags */}
        <div className="flex items-center gap-1.5 p-2 border-b border-border/40 overflow-x-auto scrollbar-hide">
          <Sparkles className="h-3.5 w-3.5 text-rose-500 shrink-0 ml-1" />
          {TRENDING_SEARCHES.map((tag) => (
            <motion.button
              key={tag}
              type="button"
              onClick={() => setSearch(tag)}
              className={`px-2.5 py-1 text-xs rounded-full shrink-0 transition-all ${
                search.toLowerCase() === tag
                  ? 'gradient-romantic text-white font-semibold shadow-sm'
                  : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/20 font-medium'
              }`}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {tag}
            </motion.button>
          ))}
        </div>

        {/* GIF Grid */}
        <ScrollArea className="h-64 p-2">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full py-12">
              <Loader2 className="h-8 w-8 animate-spin text-rose-500 mb-2" />
              <p className="text-xs text-muted-foreground">Finding cute GIFs...</p>
            </div>
          ) : gifs.length === 0 ? (
            <div className="flex items-center justify-center h-full py-12">
              <p className="text-sm text-muted-foreground">No GIFs found</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pb-2">
              {gifs.map((gif) => (
                <motion.button
                  key={gif.id}
                  type="button"
                  onClick={(e) => handleSelect(gif, e)}
                  className="relative group aspect-square rounded-xl overflow-hidden bg-muted/40 border border-rose-500/20 hover:border-rose-500/60 transition-all shadow-sm"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <img
                    src={gif.preview}
                    alt={gif.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                    <span className="text-[10px] font-medium text-white truncate drop-shadow-sm">
                      {gif.title}
                    </span>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        <div className="px-3 py-1.5 border-t border-border/40 bg-muted/10 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>✨ Love & Reaction GIFs</span>
          <span className="text-xs">{gifs.length} available</span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
