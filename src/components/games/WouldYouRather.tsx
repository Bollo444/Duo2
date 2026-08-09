// File created: 2026-02-19T04:34:12-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: 'Would You Rather' game component.

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, RefreshCcw, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { WOULD_YOU_RATHER } from '@/data/game-questions';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

interface WouldYouRatherProps {
      onExit: () => void;
}

export function WouldYouRather({ onExit }: WouldYouRatherProps) {
      const { couple, profile } = useAuth();
      const [currentQuestion, setCurrentQuestion] = useState(WOULD_YOU_RATHER[0]);
      const [answered, setAnswered] = useState(false);
      const [selection, setSelection] = useState<'A' | 'B' | null>(null);

      const getNewQuestion = () => {
            const remaining = WOULD_YOU_RATHER.filter(q => q.id !== currentQuestion.id);
            const next = remaining[Math.floor(Math.random() * remaining.length)];
            setCurrentQuestion(next);
            setAnswered(false);
            setSelection(null);
      };

      const handleSelect = async (option: 'A' | 'B') => {
            setSelection(option);
            setAnswered(true);

            // Optional: Log to DB for partner to see (if we had a specific game_responses table)
            // For now, we'll just show the feedback locally and allow sharing to chat.
      };

      const shareToChat = async () => {
            if (!couple || !profile) return;

            const [optionA, optionB] = currentQuestion.question.replace('Would you rather ', '').replace('?', '').split(' or ');
            const chosenText = selection === 'A' ? optionA : optionB;

            const { error } = await supabase
                  .from('messages')
                  .insert({
                        couple_id: couple.id,
                        sender_id: profile.user_id,
                        content: `🎮 *Would You Rather*\n\nQuestion: ${currentQuestion.question}\n\nI'd rather: **${chosenText}**! What about you?`,
                        message_type: 'text'
                  });

            if (error) {
                  toast.error('Failed to share to chat');
            } else {
                  toast.success('Shared to chat!');
            }
      };

      const options = currentQuestion.question.replace('Would you rather ', '').replace('?', '').split(' or ');

      return (
            <div className="flex-1 flex flex-col items-center justify-center space-y-8 max-w-sm mx-auto w-full">
                  <div className="text-center space-y-2">
                        <div className="inline-flex p-3 rounded-full bg-blue-100 text-blue-600 mb-2">
                              <HelpCircle className="h-6 w-6" />
                        </div>
                        <h2 className="text-xl font-semibold">Would You Rather</h2>
                        <p className="text-sm text-muted-foreground">Pick your path and share with {profile?.display_name === 'Partner' ? 'your partner' : 'them'}</p>
                  </div>

                  <div className="w-full relative py-12">
                        <AnimatePresence mode="wait">
                              <motion.div
                                    key={currentQuestion.id}
                                    initial={{ opacity: 0, x: 20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    className="space-y-4"
                              >
                                    <Button
                                          variant={selection === 'A' ? 'default' : 'outline'}
                                          className={`w-full h-24 text-lg whitespace-normal p-4 leading-tight transition-all border-2 ${selection === 'A' ? 'border-primary ring-2 ring-primary/20' : 'border-border'}`}
                                          onClick={() => !answered && handleSelect('A')}
                                    >
                                          {options[0]}
                                    </Button>

                                    <div className="flex items-center justify-center gap-4">
                                          <div className="h-[1px] flex-1 bg-border" />
                                          <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">OR</span>
                                          <div className="h-[1px] flex-1 bg-border" />
                                    </div>

                                    <Button
                                          variant={selection === 'B' ? 'default' : 'outline'}
                                          className={`w-full h-24 text-lg whitespace-normal p-4 leading-tight transition-all border-2 ${selection === 'B' ? 'border-primary ring-2 ring-primary/20' : 'border-border'}`}
                                          onClick={() => !answered && handleSelect('B')}
                                    >
                                          {options[1]}
                                    </Button>
                              </motion.div>
                        </AnimatePresence>
                  </div>

                  <div className="flex gap-3 w-full">
                        <Button
                              variant="outline"
                              className="flex-1 gap-2"
                              onClick={getNewQuestion}
                        >
                              <RefreshCcw className="h-4 w-4" />
                              Skip
                        </Button>
                        <Button
                              className="flex-1 gap-2 gradient-romantic text-white"
                              disabled={!answered}
                              onClick={shareToChat}
                        >
                              <Share2 className="h-4 w-4" />
                              Share to Chat
                        </Button>
                  </div>
            </div>
      );
}
