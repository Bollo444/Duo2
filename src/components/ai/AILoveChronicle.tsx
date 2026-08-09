import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Sparkles, Heart, Star, BookOpen, Loader2, ArrowLeft, RefreshCw, Feather } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

interface StarredMemory {
  id: string;
  content: string | null;
  created_at: string;
  sender_id: string;
}

export function AILoveChronicle({ onExit }: { onExit?: () => void }) {
  const { couple } = useAuth();
  const [memoriesCount, setMemoriesCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [storyResult, setStoryResult] = useState<{ title: string; story: string } | null>(null);

  useEffect(() => {
    if (!couple) return;

    const fetchStarredCount = async () => {
      setLoading(true);
      const { count, error } = await supabase
        .from('messages')
        .select('*', { count: 'exact', head: true })
        .eq('couple_id', couple.id)
        .eq('is_starred', true);

      if (!error && count !== null) {
        setMemoriesCount(count);
      }
      setLoading(false);
    };

    fetchStarredCount();
  }, [couple]);

  const generateChronicle = async () => {
    if (!couple) return;
    setGenerating(true);
    try {
      const response = await fetch('/api/ai/memory-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coupleId: couple.id }),
      });

      if (!response.ok) throw new Error('Failed to generate story');
      const data = await response.json();
      setStoryResult(data);
      toast.success('📖 Your Love Chronicle has been written!');
    } catch (error) {
      toast.error('Could not write chronicle. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-6 max-w-xl mx-auto w-full">
      <div className="flex flex-col items-center gap-2 text-center mb-4">
        <div className="h-14 w-14 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
          <BookOpen className="h-7 w-7" />
        </div>
        <h2 className="text-2xl font-bold font-sans tracking-tight text-gray-900 dark:text-gray-100">AI Love Chronicle</h2>
        <p className="text-sm text-muted-foreground">Gemini weaves your saved chat moments into a poetic story</p>
      </div>

      <AnimatePresence mode="wait">
        {!storyResult ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-6"
          >
            {/* Status card */}
            <Card className="border border-indigo-100 dark:border-indigo-950 bg-indigo-50/20 dark:bg-indigo-950/10">
              <CardContent className="p-6 flex flex-col items-center text-center space-y-4">
                <div className="p-3 rounded-full bg-indigo-100/50 dark:bg-indigo-950/50">
                  <Star className="h-8 w-8 text-indigo-500 fill-indigo-500 animate-pulse-heart" />
                </div>
                {loading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
                ) : (
                  <div className="space-y-1">
                    <h3 className="font-semibold text-lg">Your Memory Jar Status</h3>
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed break-words [overflow-wrap:anywhere]">
                      You currently have <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{memoriesCount} saved memories</strong> in your Memory Jar.
                    </p>
                    {memoriesCount === 0 && (
                      <p className="text-xs text-muted-foreground mt-2">
                        💡 Quick tip: Tap the ⭐ icon on sweet messages in your chat room to build your collection, so Gemini has real-time moments to write about!
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Button
              onClick={generateChronicle}
              disabled={generating || loading}
              className="w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-md hover:shadow-lg flex items-center justify-center gap-2"
            >
              {generating ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Weaving your sweet chronicle...
                </>
              ) : (
                <>
                  <Feather className="h-5 w-5" />
                  Write Our Love Chronicle
                </>
              )}
            </Button>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6"
          >
            {/* Poetic story paper */}
            <motion.div
              initial={{ rotate: -1 }}
              animate={{ rotate: 0 }}
              className="p-6 sm:p-8 rounded-2xl border border-amber-200/50 dark:border-amber-950 shadow-xl bg-[#FAF6EE] dark:bg-[#1A1815] text-amber-950 dark:text-amber-100 font-serif relative"
            >
              {/* Sweet flower decorations or stars */}
              <div className="absolute top-4 right-4 text-amber-500/30">
                <Sparkles className="h-8 w-8" />
              </div>
              <div className="absolute bottom-4 left-4 text-pink-500/20">
                <Heart className="h-10 w-10 fill-current" />
              </div>

              <div className="space-y-6 text-center max-w-md mx-auto">
                <div className="space-y-2">
                  <span className="text-[10px] tracking-wider uppercase font-sans text-amber-700/60 font-bold">Chapter of Connection</span>
                  <h3 className="text-2xl sm:text-3xl font-bold tracking-tight border-b border-amber-200/40 pb-4 font-sans">
                    {storyResult.title}
                  </h3>
                </div>

                <div className="space-y-4 text-left leading-relaxed text-base sm:text-lg font-medium font-serif opacity-90 whitespace-pre-line break-words [overflow-wrap:anywhere] pt-2">
                  {storyResult.story}
                </div>
              </div>
            </motion.div>

            {/* Actions */}
            <div className="flex gap-2 font-sans">
              <Button
                variant="outline"
                onClick={() => setStoryResult(null)}
                className="flex-1 h-11 rounded-xl gap-2 text-muted-foreground"
              >
                <RefreshCw className="h-4 w-4" /> Rewrite Story
              </Button>
              {onExit && (
                <Button
                  onClick={onExit}
                  className="flex-1 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                >
                  Back to Hub
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default AILoveChronicle;
