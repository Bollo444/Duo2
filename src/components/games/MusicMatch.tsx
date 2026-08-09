// File created: 2026-02-19T08:40:00-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Music Match game.

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music, Play, SkipForward, Heart, ListMusic, Mic2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';

const MUSIC_PROMPTS = [
      { id: 1, question: "What was 'Our Song' during our first year?", options: ["Perfect - Ed Sheeran", "All of Me - John Legend", "Yellow - Coldplay", "Say You Won't Let Go - James Arthur"] },
      { id: 2, question: "Which song reminds you most of our last vacation?", options: ["Cruel Summer - Taylor Swift", "Watermelon Sugar - Harry Styles", "Heat Waves - Glass Animals", "Levitating - Dua Lipa"] },
      { id: 3, question: "If our relationship was a music genre, what would it be?", options: ["Soft Indie Acoustic", "High-Energy Pop", "Classic Soul/R&B", "Alternative Rock"] },
      { id: 4, question: "What's the best song to dance to in the kitchen?", options: ["September - Earth, Wind & Fire", "Dancing Queen - ABBA", "L-O-V-E - Nat King Cole", "Uptown Funk - Bruno Mars"] },
];

export function MusicMatch({ onExit }: { onExit: () => void }) {
      const [step, setStep] = useState<'intro' | 'quiz' | 'finish'>('intro');
      const [currentQuestion, setCurrentQuestion] = useState(0);
      const [answers, setAnswers] = useState<string[]>([]);

      const handleAnswer = (option: string) => {
            const newAnswers = [...answers, option];
            setAnswers(newAnswers);

            if (currentQuestion < MUSIC_PROMPTS.length - 1) {
                  setCurrentQuestion(currentQuestion + 1);
            } else {
                  setStep('finish');
            }
      };

      if (step === 'intro') {
            return (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-indigo-50 dark:bg-indigo-950/20 rounded-3xl h-full shadow-inner border border-indigo-100 dark:border-indigo-900/30">
                        <div className="w-24 h-24 bg-indigo-500 rounded-full flex items-center justify-center mb-8 shadow-xl shadow-indigo-500/20">
                              <Music className="h-10 w-10 text-white animate-bounce" />
                        </div>
                        <h2 className="text-3xl font-bold mb-4 font-elegant">Music Match</h2>
                        <p className="text-muted-foreground mb-10 max-w-sm">
                              Discover your shared musical identity! Answer questions about your favorite tunes and see how well you match with your partner.
                        </p>
                        <Button onClick={() => setStep('quiz')} size="lg" className="w-full max-w-xs h-14 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-lg shadow-indigo-600/20">
                              Start Matching
                        </Button>
                  </div>
            );
      }

      if (step === 'quiz') {
            const q = MUSIC_PROMPTS[currentQuestion];
            return (
                  <div className="flex-1 flex flex-col p-6 bg-background rounded-3xl h-full border border-border/50">
                        <div className="flex items-center justify-between mb-8">
                              <div className="p-3 bg-indigo-100 dark:bg-indigo-900/30 rounded-2xl text-indigo-600 dark:text-indigo-400">
                                    <Mic2 className="h-6 w-6" />
                              </div>
                              <div className="text-sm font-bold opacity-40">
                                    {currentQuestion + 1} / {MUSIC_PROMPTS.length}
                              </div>
                        </div>

                        <h3 className="text-2xl font-bold mb-8 leading-tight">{q.question}</h3>

                        <div className="grid gap-3 flex-1 overflow-y-auto pr-1">
                              {q.options.map((option, idx) => (
                                    <motion.button
                                          key={idx}
                                          whileTap={{ scale: 0.98 }}
                                          onClick={() => handleAnswer(option)}
                                          className="p-5 text-left bg-secondary/50 hover:bg-indigo-500 hover:text-white rounded-2xl transition-all border border-transparent hover:border-indigo-400 group"
                                    >
                                          <div className="flex items-center justify-between">
                                                <span className="font-medium">{option}</span>
                                                <Play className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
                                          </div>
                                    </motion.button>
                              ))}
                        </div>

                        <div className="mt-6 flex gap-2">
                              <Button variant="ghost" onClick={onExit} className="h-12 rounded-xl">Exit Game</Button>
                        </div>
                  </div>
            );
      }

      return (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-background rounded-3xl h-full border border-border/50 overflow-hidden">
                  <div className="relative mb-8">
                        <div className="w-20 h-20 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center">
                              <Star className="h-8 w-8 text-indigo-600 animate-spin-slow" />
                        </div>
                        <div className="absolute -top-2 -right-2 w-8 h-8 bg-rose-500 rounded-full flex items-center justify-center text-white">
                              <Heart className="h-4 w-4" />
                        </div>
                  </div>

                  <h2 className="text-2xl font-bold mb-2">Playlist Created!</h2>
                  <p className="text-muted-foreground mb-8 text-sm">
                        We've generated a special shared playlist based on your answers. Once your partner finishes, it will appear in your "Vault".
                  </p>

                  <div className="w-full max-w-sm bg-secondary/30 rounded-2xl p-4 mb-8">
                        <div className="flex items-center gap-4 mb-3 p-2 bg-background rounded-xl">
                              <div className="w-12 h-12 bg-indigo-500 rounded-lg flex items-center justify-center text-white">
                                    <ListMusic className="h-6 w-6" />
                              </div>
                              <div className="text-left">
                                    <p className="text-xs font-bold text-muted-foreground">NEW PLAYLIST</p>
                                    <p className="font-bold">Our Cosmic Connection</p>
                              </div>
                        </div>
                        <div className="text-[10px] text-muted-foreground text-left px-2">
                              Includes songs by Ed Sheeran, ABBA, and 12 others...
                        </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 w-full">
                        <Button onClick={() => setStep('intro')} variant="outline" className="h-12 rounded-xl">
                              Play Again
                        </Button>
                        <Button onClick={onExit} className="h-12 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 shadow-md">
                              Back to Hub
                        </Button>
                  </div>
            </div>
      );
}
