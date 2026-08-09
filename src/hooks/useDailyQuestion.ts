// File created: 2026-03-07T12:20:00-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Hook for managing synced daily questions.

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

export interface DailyQuestion {
  id: string;
  question_id: string;
  question: string;
  category: string;
  assigned_date: string;
  user1_answer: string | null;
  user2_answer: string | null;
  is_revealed: boolean;
}

export function useDailyQuestion() {
  const { couple, profile } = useAuth();
  const [dailyQuestion, setDailyQuestion] = useState<DailyQuestion | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDailyQuestion = useCallback(async () => {
    if (!couple) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('get_or_assign_daily_question', {
        p_couple_id: couple.id
      });

      if (error) throw error;
      setDailyQuestion(data as DailyQuestion);
    } catch (error) {
      console.error('Error fetching daily question:', error);
    } finally {
      setLoading(false);
    }
  }, [couple]);

  useEffect(() => {
    fetchDailyQuestion();
  }, [fetchDailyQuestion]);

  const submitAnswer = async (answer: string) => {
    if (!couple || !profile || !dailyQuestion) return;

    const isUser1 = profile.user_id === (await supabase.from('couples').select('user1_id').eq('id', couple.id).single()).data?.user1_id;
    const answerField = isUser1 ? 'user1_answer' : 'user2_answer';
    const otherAnswerField = isUser1 ? 'user2_answer' : 'user1_answer';

    try {
      const updates: Partial<DailyQuestion> = { [answerField]: answer } as Partial<DailyQuestion>;

      // Check if both have answered to reveal
      if (dailyQuestion[otherAnswerField as keyof DailyQuestion]) {
        updates.is_revealed = true;
      }

      const { error } = await supabase
        .from('couple_daily_questions')
        .update(updates)
        .eq('id', dailyQuestion.id);

      if (error) throw error;

      setDailyQuestion(prev => prev ? { ...prev, ...updates } : null);
      toast.success('Answer submitted!');
      
      if (updates.is_revealed) {
        toast.info('Both answered! Answers revealed ✨');
      }
    } catch (error) {
      console.error('Error submitting answer:', error);
      toast.error('Failed to submit answer');
    }
  };

  return { dailyQuestion, loading, submitAnswer, refresh: fetchDailyQuestion };
}
