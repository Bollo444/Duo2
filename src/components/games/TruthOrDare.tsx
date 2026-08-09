// File created: 2026-02-19T04:44:30-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: 'Truth or Dare' game component.

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, RefreshCcw, Share2, Flame } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TRUTH_OR_DARE } from '@/data/game-questions';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

interface TruthOrDareProps {
      onExit: () => void;
}

export function TruthOrDare({ onExit }: TruthOrDareProps) {
      const { couple, profile } = useAuth();
      const [mode, setMode] = useState<'truth' | 'dare' | null>(null);
      const [currentQuestion, setCurrentQuestion] = useState<{ id: number; question: string; category: string } | null>(null);
      const [completed, setCompleted] = useState(false);

      const getNewQuestion = (type: 'truth' | 'dare') => {
            const questions = TRUTH_OR_DARE[type];
            const next = questions[Math.floor(Math.random() * questions.length)];
            setCurrentQuestion(next);
            setMode(type);
            setCompleted(false);
      };

      const markCompleted = () => {
            setCompleted(true);
      };

      const shareToChat = async () => {
            if (!couple || !profile || !currentQuestion || !mode) return;

            const { error } = await supabase
                  .from('messages')
                  .insert({
                        couple_id: couple.id,
                        sender_id: profile.user_id,
                        content: `🔥 *Truth or Dare*\n\nMode: **${mode.toUpperCase()}**\n\nPrompt: ${currentQuestion.question}\n\nI just completed this! Your turn? 😉`,
                        message_type: 'text'
                  });

            if (error) {
                  toast.error('Failed to share to chat');
            } else {
                  toast.success('Shared to chat!');
            }
      };

      if (!mode) {
            return (
                  <div className="flex-1 flex flex-col items-center justify-center space-y-8 max-w-sm mx-auto w-full">
                        <div className="text-center space-y-2">
                              <div className="inline-flex p-3 rounded-full bg-rose-100 text-rose-600 mb-2">
                                    <Flame className="h-6 w-6" />
                              </div>
                              <h2 className="text-xl font-semibold">Truth or Dare</h2>
                              <p className="text-sm text-muted-foreground">Pick your poison...</p>
                        </div>

                        <div className="grid grid-cols-1 w-full gap-4">
                              <Button
                                    className="h-32 text-2xl font-bold bg-blue-500 hover:bg-blue-600 text-white"
                                    onClick={() => getNewQuestion('truth')}
                              >
                                    Truth
                              </Button>
                              <Button
                                    className="h-32 text-2xl font-bold bg-rose-500 hover:bg-rose-600 text-white"
                                    onClick={() => getNewQuestion('dare')}
                              >
                                    Dare
                              </Button>
                        </div>
                  </div>
            );
      }

      return (
            <div className="flex-1 flex flex-col items-center justify-center space-y-8 max-w-sm mx-auto w-full text-center">
                  <div className="space-y-2">
                        <div className={`inline-flex p-3 rounded-full mb-2 ${mode === 'truth' ? 'bg-blue-100 text-blue-600' : 'bg-rose-100 text-rose-600'}`}>
                              <MessageSquare className="h-6 w-6" />
                        </div>
                        <h2 className="text-2xl font-bold capitalize">{mode}</h2>
                  </div>

                  <AnimatePresence mode="wait">
                        <motion.div
                              key={currentQuestion.id}
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              className="p-8 rounded-3xl bg-secondary/50 border-2 border-dashed border-primary/20 min-h-[200px] flex items-center justify-center"
                        >
                              <p className="text-xl font-medium leading-relaxed">
                                    {currentQuestion.question}
                              </p>
                        </motion.div>
                  </AnimatePresence>

                  <div className="flex flex-col gap-3 w-full">
                        {!completed ? (
                              <Button
                                    className="w-full h-12 text-lg gradient-romantic text-white"
                                    onClick={markCompleted}
                              >
                                    Done!
                              </Button>
                        ) : (
                              <Button
                                    className="w-full h-12 text-lg bg-green-500 hover:bg-green-600 text-white"
                                    onClick={shareToChat}
                              >
                                    <Share2 className="mr-2 h-5 w-5" />
                                    Share Progress
                              </Button>
                        )}

                        <div className="flex gap-2">
                              <Button
                                    variant="outline"
                                    className="flex-1"
                                    onClick={() => getNewQuestion(mode)}
                              >
                                    <RefreshCcw className="mr-2 h-4 w-4" />
                                    New Prompt
                              </Button>
                              <Button
                                    variant="outline"
                                    className="flex-1"
                                    onClick={() => setMode(null)}
                              >
                                    Change Mode
                              </Button>
                        </div>
                  </div>
            </div>
      );
}
