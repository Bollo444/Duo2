// File created: 2026-02-19T04:34:12-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Games lobby where couples can select a game to play.

import { motion } from 'framer-motion';
import { Gamepad2, Heart, HelpCircle, Camera, MessageSquare, Sparkles, BookOpen } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { WouldYouRather } from './WouldYouRather';
import { TruthOrDare } from './TruthOrDare';
import { Trivia } from './Trivia';
import { PhotoChallenge } from './PhotoChallenge';
import { MusicMatch } from './MusicMatch';
import { MemoryLane } from './MemoryLane';
import { DrawingDuel } from './DrawingDuel';
import { BucketListSwipe } from './BucketListSwipe';
import { AIDatePlanner } from '../ai/AIDatePlanner';
import { AILoveChronicle } from '../ai/AILoveChronicle';

const GAMES = [
      {
            id: 'date-planner',
            title: 'AI Date Night Planner',
            description: 'Let Gemini craft the perfect customized date itinerary with connection sparks.',
            icon: <Sparkles className="h-6 w-6" />,
            color: 'bg-pink-100 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400',
            component: AIDatePlanner,
      },
      {
            id: 'love-chronicle',
            title: 'AI Love Chronicle',
            description: 'Weave your saved Memory Jar moments into a poetic story written by Gemini.',
            icon: <BookOpen className="h-6 w-6" />,
            color: 'bg-indigo-100 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400',
            component: AILoveChronicle,
      },
      {
            id: 'wyr',
            title: 'Would You Rather',
            description: 'Answer fun dilemmas and compare with your partner.',
            icon: <HelpCircle className="h-6 w-6" />,
            color: 'bg-blue-100 text-blue-600',
            component: WouldYouRather,
      },
      {
            id: 'tod',
            title: 'Truth or Dare',
            description: 'Get deep or get silly with classic couples dares.',
            icon: <MessageSquare className="h-6 w-6" />,
            color: 'bg-rose-100 text-rose-600',
            component: TruthOrDare,
      },
      {
            id: 'trivia',
            title: 'Relationship Trivia',
            description: 'How well do you really know your person?',
            icon: <Heart className="h-6 w-6" />,
            color: 'bg-purple-100 text-purple-600',
            component: Trivia,
      },
      {
            id: 'photo',
            title: 'Photo Challenge',
            description: 'Send specific photos to match crazy prompts.',
            icon: <Camera className="h-6 w-6" />,
            color: 'bg-amber-100 text-amber-600',
            component: PhotoChallenge,
      },
      {
            id: 'music',
            title: 'Music Match',
            description: 'Match each other\'s musical taste and guess the song.',
            icon: <HelpCircle className="h-6 w-6" />, // Replace with Music icon later
            color: 'bg-indigo-100 text-indigo-600',
            component: MusicMatch,
      },
      {
            id: 'memory',
            title: 'Memory Lane',
            description: 'Test your memory with photos from your relationship.',
            icon: <Camera className="h-6 w-6" />, // Replace with Brain/History icon later
            color: 'bg-green-100 text-green-600',
            component: MemoryLane,
      },
      {
            id: 'drawing',
            title: 'Drawing Duel',
            description: 'Draw together in real-time and guess the prompt.',
            icon: <HelpCircle className="h-6 w-6" />, // Replace with Palette icon later
            color: 'bg-cyan-100 text-cyan-600',
            component: DrawingDuel,
      },
      {
            id: 'bucket',
            title: 'Bucket List Swipe',
            description: 'Swipe on goals and find where your dreams align.',
            icon: <Heart className="h-6 w-6" />,
            color: 'bg-rose-100 text-rose-600',
            component: BucketListSwipe,
      },
];

export function GamesHub() {
      const [selectedGameId, setSelectedGameId] = useState<string | null>(null);

      const selectedGame = GAMES.find((g) => g.id === selectedGameId);

      if (selectedGameId && selectedGame?.component) {
            const GameComponent = selectedGame.component;
            return (
                  <div className="p-4 h-full flex flex-col overflow-y-auto">
                        <Button
                              variant="ghost"
                              onClick={() => setSelectedGameId(null)}
                              className="self-start mb-4 flex-shrink-0"
                        >
                              ← Back to Games
                        </Button>
                        <div className="flex-1 min-h-0 flex flex-col">
                              <GameComponent onExit={() => setSelectedGameId(null)} />
                        </div>
                  </div>
            );
      }

      return (
            <div className="flex-1 overflow-y-auto p-4 pb-32 space-y-6">
                  <div className="flex flex-col items-center gap-2 mb-8 text-center">
                        <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                              <Gamepad2 className="h-8 w-8 text-primary" />
                        </div>
                        <h1 className="text-2xl font-semibold font-elegant">Couple Games</h1>
                        <p className="text-muted-foreground">Play, bond, and laugh together</p>
                  </div>

                  <div className="grid gap-4">
                        {GAMES.map((game, index) => (
                              <motion.div
                                    key={game.id}
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: index * 0.1 }}
                              >
                                    <Card
                                          className="overflow-hidden hover:shadow-md transition-shadow cursor-pointer"
                                          onClick={() => game.component && setSelectedGameId(game.id)}
                                    >
                                          <div className="flex items-center p-4 gap-4">
                                                <div className={`p-3 rounded-xl ${game.color}`}>
                                                      {game.icon}
                                                </div>
                                                <div className="flex-1">
                                                      <h3 className="font-semibold">{game.title}</h3>
                                                      <p className="text-xs text-muted-foreground">{game.description}</p>
                                                </div>
                                                {!game.component && (
                                                      <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full text-muted-foreground uppercase font-bold">
                                                            Coming Soon
                                                      </span>
                                                )}
                                          </div>
                                    </Card>
                              </motion.div>
                        ))}
                  </div>
            </div>
      );
}
