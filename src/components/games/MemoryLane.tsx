// File created: 2026-02-19T08:20:00-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Memory game using session photos.

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Calendar, MapPin, Heart, ChevronRight, RefreshCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';

interface MemoryItem {
      id: string;
      file_url: string;
      created_at: string;
      file_name: string | null;
}

export function MemoryLane({ onExit }: { onExit: () => void }) {
      const { couple } = useAuth();
      const [memories, setMemories] = useState<MemoryItem[]>([]);
      const [currentMemory, setCurrentMemory] = useState<MemoryItem | null>(null);
      const [loading, setLoading] = useState(true);
      const [showAnswer, setShowAnswer] = useState(false);

      useEffect(() => {
            if (!couple) return;

            const fetchMemories = async () => {
                  const { data } = await supabase
                        .from('messages')
                        .select('id, file_url, created_at, file_name')
                        .eq('couple_id', couple.id)
                        .eq('message_type', 'image')
                        .not('file_url', 'is', null)
                        .order('created_at', { ascending: false })
                        .limit(20);

                  if (data && data.length > 0) {
                        setMemories(data as MemoryItem[]);
                        setCurrentMemory(data[Math.floor(Math.random() * data.length)]);
                  }
                  setLoading(false);
            };

            fetchMemories();
      }, [couple]);

      const selectRandomMemory = () => {
            if (memories.length === 0) return;
            setShowAnswer(false);
            let next;
            do {
                  next = memories[Math.floor(Math.random() * memories.length)];
            } while (next.id === currentMemory?.id && memories.length > 1);
            setCurrentMemory(next);
      };

      if (loading) {
            return (
                  <div className="flex-1 flex items-center justify-center">
                        <div className="text-center">
                              <RefreshCcw className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
                              <p className="text-muted-foreground font-elegant">Walking down memory lane...</p>
                        </div>
                  </div>
            );
      }

      if (!currentMemory) {
            return (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                        <Camera className="h-16 w-16 text-muted-foreground/30 mb-4" />
                        <h2 className="text-xl font-semibold mb-2">No memories yet!</h2>
                        <p className="text-muted-foreground mb-6">
                              Share some photos in the chat to play Memory Lane.
                        </p>
                        <Button onClick={onExit} variant="outline">Back to Hub</Button>
                  </div>
            );
      }

      return (
            <div className="flex-1 flex flex-col h-full bg-background rounded-3xl overflow-hidden shadow-xl border border-border/50">
                  <div className="relative flex-1 overflow-hidden group">
                        <img
                              src={currentMemory.file_url}
                              alt="Memory"
                              className={`w-full h-full object-cover transition-all duration-700 ${!showAnswer ? 'blur-2xl scale-110' : 'blur-0 scale-100'}`}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60" />

                        <AnimatePresence>
                              {!showAnswer && (
                                    <motion.div
                                          initial={{ opacity: 0 }}
                                          animate={{ opacity: 1 }}
                                          exit={{ opacity: 0 }}
                                          className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
                                    >
                                          <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-8 rounded-3xl shadow-2xl max-w-sm">
                                                <Heart className="h-12 w-12 text-rose-400 mx-auto mb-4 animate-pulse" />
                                                <h3 className="text-2xl font-bold text-white mb-2">Remember this?</h3>
                                                <p className="text-white/80 mb-6 text-sm italic">
                                                      "Try to guess when this photo was taken or what you were doing."
                                                </p>
                                                <Button
                                                      onClick={() => setShowAnswer(true)}
                                                      className="w-full bg-white text-rose-500 hover:bg-rose-50 font-bold py-6 rounded-2xl"
                                                >
                                                      Reveal Memory
                                                </Button>
                                          </div>
                                    </motion.div>
                              )}
                        </AnimatePresence>

                        {showAnswer && (
                              <motion.div
                                    initial={{ y: 50, opacity: 0 }}
                                    animate={{ y: 0, opacity: 1 }}
                                    className="absolute bottom-6 left-6 right-6"
                              >
                                    <div className="bg-white/90 dark:bg-black/80 backdrop-blur-md p-6 rounded-2xl border border-white/20 shadow-2xl">
                                          <div className="flex items-center gap-3 mb-4">
                                                <div className="p-2 bg-primary/10 rounded-lg">
                                                      <Calendar className="h-5 w-5 text-primary" />
                                                </div>
                                                <div>
                                                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">Date of Memory</p>
                                                      <p className="font-semibold">{format(new Date(currentMemory.created_at), 'MMMM d, yyyy')}</p>
                                                </div>
                                          </div>

                                          <div className="flex gap-2">
                                                <Button onClick={selectRandomMemory} className="flex-1 gradient-romantic h-12 rounded-xl">
                                                      Next Memory <ChevronRight className="ml-2 h-4 w-4" />
                                                </Button>
                                                <Button onClick={onExit} variant="outline" className="h-12 rounded-xl px-4">
                                                      Exit
                                                </Button>
                                          </div>
                                    </div>
                              </motion.div>
                        )}
                  </div>
            </div>
      );
}
