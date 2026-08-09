import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircleQuestion, Send, Check, Loader2, Sparkles, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { getTodaysQuestions, Question } from './questionBank';

interface DailyQuestionData {
  id: string;
  question_id: number;
  question_type: string;
  question_text: string;
  user1_answer: string | null;
  user2_answer: string | null;
  user1_answered_at: string | null;
  user2_answered_at: string | null;
  revealed: boolean;
}

interface DailyQuestionProps {
  isOpen: boolean;
  onClose: () => void;
}

const modalVariants = {
  hidden: { opacity: 0, scale: 0.9, y: 20 },
  visible: { 
    opacity: 1, 
    scale: 1, 
    y: 0,
    transition: { type: 'spring' as const, stiffness: 300, damping: 25 }
  },
  exit: { opacity: 0, scale: 0.9, y: 20 }
};

export function DailyQuestion({ isOpen, onClose }: DailyQuestionProps) {
  const { couple, profile } = useAuth();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [questionsData, setQuestionsData] = useState<DailyQuestionData[]>([]);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Current question data
  const currentQuestion = questions[currentQuestionIndex];
  const currentQuestionData = questionsData.find(q => q.question_id === currentQuestion?.id);

  // Determine if current user is user1 or user2
  const isUser1 = couple?.user1_id === profile?.user_id;
  const myAnswer = isUser1 ? currentQuestionData?.user1_answer : currentQuestionData?.user2_answer;
  const partnerAnswer = isUser1 ? currentQuestionData?.user2_answer : currentQuestionData?.user1_answer;
  const hasAnswered = !!myAnswer;
  const partnerHasAnswered = !!partnerAnswer;
  const bothAnswered = hasAnswered && partnerHasAnswered;

  // Calculate progress
  const answeredCount = questionsData.filter(q => {
    const myAns = isUser1 ? q.user1_answer : q.user2_answer;
    return !!myAns;
  }).length;

  // Load today's questions
  const loadQuestions = useCallback(async () => {
    if (!couple || !isOpen) return;
    
    setLoading(true);
    const todaysQuestions = getTodaysQuestions(couple.id);
    setQuestions(todaysQuestions);

    // Load all questions data for today
    const questionIds = todaysQuestions.map(q => q.id);
    const { data, error } = await supabase
      .from('daily_questions')
      .select('*')
      .eq('couple_id', couple.id)
      .in('question_id', questionIds);

    if (error && error.code !== 'PGRST116') {
      console.error('Error loading questions:', error);
    }

    const existingQuestions = data || [];
    const newQuestions: DailyQuestionData[] = [];

    // Create entries for questions that don't exist
    for (const question of todaysQuestions) {
      const existing = existingQuestions.find(q => q.question_id === question.id);
      if (existing) {
        newQuestions.push(existing);
      } else {
        // Create the question entry
        const { data: newData, error: insertError } = await supabase
          .from('daily_questions')
          .insert({
            couple_id: couple.id,
            question_id: question.id,
            question_type: question.type,
            question_text: question.text,
          })
          .select()
          .single();

        if (!insertError && newData) {
          newQuestions.push(newData);
        }
      }
    }

    setQuestionsData(newQuestions);
    
    // Start at the first unanswered question
    const firstUnanswered = todaysQuestions.findIndex(q => {
      const qData = newQuestions.find(nq => nq.question_id === q.id);
      const myAns = isUser1 ? qData?.user1_answer : qData?.user2_answer;
      return !myAns;
    });
    setCurrentQuestionIndex(firstUnanswered >= 0 ? firstUnanswered : 0);
    
    setLoading(false);
  }, [couple, isOpen, isUser1]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  // Submit answer
  const submitAnswer = async () => {
    if (!answer.trim() || !currentQuestionData || !couple) return;
    
    setSubmitting(true);
    
    const updateData = isUser1 
      ? { user1_answer: answer.trim(), user1_answered_at: new Date().toISOString() }
      : { user2_answer: answer.trim(), user2_answered_at: new Date().toISOString() };

    const { error } = await supabase
      .from('daily_questions')
      .update(updateData)
      .eq('id', currentQuestionData.id);

    if (error) {
      toast.error('Failed to submit answer');
    } else {
      toast.success('Answer submitted! 💕');
      
      // Update local state
      setQuestionsData(prev => prev.map(q => 
        q.id === currentQuestionData.id 
          ? { ...q, ...updateData }
          : q
      ));
      setAnswer('');
      
      // Move to next unanswered question
      const nextUnanswered = questions.findIndex((q, idx) => {
        if (idx <= currentQuestionIndex) return false;
        const qData = questionsData.find(qd => qd.question_id === q.id);
        const myAns = isUser1 ? qData?.user1_answer : qData?.user2_answer;
        return !myAns;
      });
      
      if (nextUnanswered >= 0) {
        setCurrentQuestionIndex(nextUnanswered);
      }
      
      // Update streak if all questions answered by both
      const allAnswered = questionsData.every(q => {
        if (q.id === currentQuestionData.id) {
          // This one we just answered
          return partnerHasAnswered;
        }
        const myAns = isUser1 ? q.user1_answer : q.user2_answer;
        const partnerAns = isUser1 ? q.user2_answer : q.user1_answer;
        return myAns && partnerAns;
      });
      
      if (allAnswered && partnerHasAnswered) {
        await supabase
          .from('couples')
          .update({
            question_streak: (couple.question_streak || 0) + 1,
            last_question_date: new Date().toISOString().split('T')[0]
          })
          .eq('id', couple.id);
      }
    }
    
    setSubmitting(false);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        onClick={onClose}
      >
        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="bg-background rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-primary to-pink-500 p-4 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-white/20">
                  <MessageCircleQuestion className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-semibold text-lg">Daily Questions</h2>
                  <p className="text-sm text-white/80">
                    {answeredCount}/{questions.length} answered • Question {currentQuestionIndex + 1} of {questions.length}
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={onClose} className="text-white hover:bg-white/20">
                <X className="h-5 w-5" />
              </Button>
            </div>
            
            {/* Progress dots */}
            <div className="flex justify-center gap-2 mt-3">
              {questions.map((q, idx) => {
                const qData = questionsData.find(qd => qd.question_id === q.id);
                const myAns = isUser1 ? qData?.user1_answer : qData?.user2_answer;
                const partnerAns = isUser1 ? qData?.user2_answer : qData?.user1_answer;
                const bothAns = myAns && partnerAns;
                
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentQuestionIndex(idx)}
                    className={`w-3 h-3 rounded-full transition-all ${
                      idx === currentQuestionIndex
                        ? 'bg-white scale-125'
                        : bothAns
                        ? 'bg-green-400'
                        : myAns
                        ? 'bg-yellow-400'
                        : 'bg-white/40'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Content */}
          <div className="p-4">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <>
                {/* Question with navigation */}
                <div className="relative">
                  <Card className="p-4 mb-4 bg-secondary/50 border-0">
                    <p className="text-xs text-muted-foreground mb-2 text-center">
                      {currentQuestion?.type === 'tell' ? '💬 Share with each other' : '🧠 How well do you know me?'}
                    </p>
                    <p className="text-lg font-medium text-center">
                      {currentQuestion?.text}
                    </p>
                  </Card>
                  
                  {/* Navigation arrows */}
                  <div className="flex justify-between absolute top-1/2 -translate-y-1/2 w-full px-0 -mx-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                      disabled={currentQuestionIndex === 0}
                      className="h-8 w-8 rounded-full bg-background/80 hover:bg-background shadow-sm -ml-4"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setCurrentQuestionIndex(prev => Math.min(questions.length - 1, prev + 1))}
                      disabled={currentQuestionIndex === questions.length - 1}
                      className="h-8 w-8 rounded-full bg-background/80 hover:bg-background shadow-sm -mr-4"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Answer Input or Status */}
                {!hasAnswered ? (
                  <div className="space-y-3">
                    <Textarea
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Type your answer..."
                      className="min-h-[100px] resize-none"
                    />
                    <Button 
                      onClick={submitAnswer}
                      disabled={!answer.trim() || submitting}
                      className="w-full"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <Send className="h-4 w-4 mr-2" />
                      )}
                      Submit Answer
                    </Button>
                  </div>
                ) : !bothAnswered ? (
                  <div className="text-center py-6">
                    <motion.div
                      animate={{ scale: [1, 1.1, 1] }}
                      transition={{ repeat: Infinity, duration: 2 }}
                    >
                      <Check className="h-12 w-12 text-green-500 mx-auto mb-3" />
                    </motion.div>
                    <p className="text-lg font-medium text-green-600">You've answered!</p>
                    <p className="text-muted-foreground mt-1">
                      Waiting for your partner to answer...
                    </p>
                    <div className="mt-4 p-3 bg-secondary/50 rounded-lg">
                      <p className="text-sm text-muted-foreground">Your answer:</p>
                      <p className="mt-1 font-medium">{myAnswer}</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-center gap-2 text-green-600">
                      <Sparkles className="h-5 w-5" />
                      <span className="font-medium">Both answered!</span>
                      <Sparkles className="h-5 w-5" />
                    </div>
                    
                    {/* Reveal answers */}
                    <div className="grid gap-3">
                      <div className="p-3 bg-primary/10 rounded-lg border-2 border-primary/20">
                        <p className="text-xs text-muted-foreground mb-1">Your answer:</p>
                        <p className="font-medium">{myAnswer}</p>
                      </div>
                      <div className="p-3 bg-pink-500/10 rounded-lg border-2 border-pink-500/20">
                        <p className="text-xs text-muted-foreground mb-1">Partner's answer:</p>
                        <p className="font-medium">{partnerAnswer}</p>
                      </div>
                    </div>

                    <p className="text-center text-sm text-muted-foreground">
                      {answeredCount < questions.length 
                        ? `${questions.length - answeredCount} more question${questions.length - answeredCount > 1 ? 's' : ''} to answer today!`
                        : 'Come back tomorrow for new questions! 💕'
                      }
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
