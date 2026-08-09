// File created: 2026-02-19T08:15:00-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Tinder-style swipe game for bucket list ideas.

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, X, Star, MapPin, Plane, Utensils, Music, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';

const BUCKET_LIST_IDEAS = [
      { id: 1, title: 'Visit Paris', category: 'travel', icon: <Plane className="h-5 w-5" />, image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=400&q=80' },
      { id: 2, title: 'Skydive together', category: 'adventure', icon: <Trophy className="h-5 w-5" />, image: 'https://images.unsplash.com/photo-1521673418246-a07b702e70e3?auto=format&fit=crop&w=400&q=80' },
      { id: 3, title: 'Learn to cook Italian', category: 'food', icon: <Utensils className="h-5 w-5" />, image: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=400&q=80' },
      { id: 4, title: 'Hot air balloon ride', category: 'adventure', icon: <Trophy className="h-5 w-5" />, image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=400&q=80' },
      { id: 5, title: 'Take a pottery class', category: 'creative', icon: <Music className="h-5 w-5" />, image: 'https://images.unsplash.com/photo-1518173946687-a4c8892bbd9f?auto=format&fit=crop&w=400&q=80' },
      { id: 6, title: 'Road trip across USA', category: 'travel', icon: <MapPin className="h-5 w-5" />, image: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8df9?auto=format&fit=crop&w=400&q=80' },
      { id: 7, title: 'Sleep under the stars', category: 'nature', icon: <MapPin className="h-5 w-5" />, image: 'https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=400&q=80' },
];

export function BucketListSwipe({ onExit }: { onExit: () => void }) {
      const [currentIndex, setCurrentIndex] = useState(0);
      const [matches, setMatches] = useState<number[]>([]);
      const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);

      const currentIdea = BUCKET_LIST_IDEAS[currentIndex];

      const handleSwipe = (direction: 'left' | 'right') => {
            setSwipeDirection(direction);

            if (direction === 'right') {
                  setMatches([...matches, currentIdea.id]);
                  toast.success(`You liked "${currentIdea.title}"!`);
            }

            setTimeout(() => {
                  setSwipeDirection(null);
                  if (currentIndex < BUCKET_LIST_IDEAS.length - 1) {
                        setCurrentIndex(currentIndex + 1);
                  } else {
                        // Game finished
                        setCurrentIndex(-1);
                  }
            }, 300);
      };

      if (currentIndex === -1) {
            return (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-background rounded-3xl h-full shadow-inner">
                        <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mb-6">
                              <Star className="h-10 w-10 text-rose-500" />
                        </div>
                        <h2 className="text-2xl font-bold mb-2">That's everything!</h2>
                        <p className="text-muted-foreground mb-8">
                              You've swiped on all currently available ideas. We'll notify you when your partner matches with your favorites!
                        </p>
                        <div className="space-y-4 w-full max-w-xs">
                              <Button onClick={() => setCurrentIndex(0)} variant="outline" className="w-full">
                                    Restart Swiping
                              </Button>
                              <Button onClick={onExit} className="w-full gradient-romantic">
                                    Back to Hub
                              </Button>
                        </div>
                  </div>
            );
      }

      return (
            <div className="flex-1 flex flex-col h-full bg-secondary/20 rounded-3xl overflow-hidden p-4">
                  <div className="flex items-center justify-between mb-4">
                        <h2 className="font-elegant font-semibold text-xl">Bucket List Swipe</h2>
                        <div className="text-xs font-medium px-2 py-1 bg-primary/10 text-primary rounded-full">
                              {currentIndex + 1} / {BUCKET_LIST_IDEAS.length}
                        </div>
                  </div>

                  <div className="flex-1 relative flex items-center justify-center">
                        <AnimatePresence mode="wait">
                              <motion.div
                                    key={currentIdea.id}
                                    initial={{ scale: 0.9, opacity: 0 }}
                                    animate={{
                                          scale: 1,
                                          opacity: 1,
                                          x: swipeDirection === 'left' ? -300 : swipeDirection === 'right' ? 300 : 0,
                                          rotate: swipeDirection === 'left' ? -15 : swipeDirection === 'right' ? 15 : 0,
                                    }}
                                    exit={{ opacity: 0, scale: 0.5 }}
                                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                                    className="w-full max-w-sm aspect-[3/4] relative rounded-3xl overflow-hidden shadow-2xl"
                              >
                                    <img
                                          src={currentIdea.image}
                                          alt={currentIdea.title}
                                          className="absolute inset-0 w-full h-full object-cover"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                                    <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
                                          <div className="flex items-center gap-2 mb-2">
                                                <div className="p-2 bg-white/20 backdrop-blur-md rounded-lg">
                                                      {currentIdea.icon}
                                                </div>
                                                <span className="text-xs font-semibold uppercase tracking-wider opacity-80">
                                                      {currentIdea.category}
                                                </span>
                                          </div>
                                          <h3 className="text-2xl font-bold leading-tight">{currentIdea.title}</h3>
                                    </div>

                                    {/* Swipe Indicators */}
                                    {swipeDirection === 'right' && (
                                          <div className="absolute top-10 left-10 border-4 border-green-500 rounded-xl px-4 py-2 rotate-[-20deg]">
                                                <span className="text-4xl font-black text-green-500 uppercase">YES</span>
                                          </div>
                                    )}
                                    {swipeDirection === 'left' && (
                                          <div className="absolute top-10 right-10 border-4 border-rose-500 rounded-xl px-4 py-2 rotate-[20deg]">
                                                <span className="text-4xl font-black text-rose-500 uppercase">NO</span>
                                          </div>
                                    )}
                              </motion.div>
                        </AnimatePresence>
                  </div>

                  <div className="flex items-center justify-center gap-8 mt-6 mb-2">
                        <Button
                              size="lg"
                              variant="outline"
                              className="h-16 w-16 rounded-full border-2 border-rose-200 text-rose-500 hover:bg-rose-50 hover:text-rose-600 shadow-lg"
                              onClick={() => handleSwipe('left')}
                        >
                              <X className="h-8 w-8" />
                        </Button>
                        <Button
                              size="lg"
                              variant="outline"
                              className="h-16 w-16 rounded-full border-2 border-green-200 text-green-500 hover:bg-green-50 hover:text-green-600 shadow-lg"
                              onClick={() => handleSwipe('right')}
                        >
                              <Heart className="h-8 w-8" />
                        </Button>
                  </div>
            </div>
      );
}
