// File created: 2026-07-24
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Interactive AI-powered Relationship Trivia game with multiple modes, side-by-side guess comparisons, and Gemini evaluations.

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Heart, Brain, Sparkles, CheckCircle2, XCircle, Plus, Send, 
  History, Award, ChevronRight, Loader2, Play, ArrowLeft, 
  Check, BookOpen, ThumbsUp, Compass, Trophy, MessageSquare, RefreshCw
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

interface TriviaQuestion {
  question: string;
  type: 'multiple_choice' | 'open_ended';
  options: string[];
  correct_answer: string;
}

interface TriviaGame {
  id: string;
  couple_id: string;
  creator_id: string;
  creator_name: string;
  category: string;
  type: 'multiple_choice' | 'open_ended';
  questions: TriviaQuestion[];
  status: 'pending' | 'completed';
  created_at: string;
  guesses?: {
    guesser_id: string;
    guesser_name: string;
    answers: string[];
    match_score: number;
    ai_feedback?: string;
    completed_at: string;
  };
}

interface TriviaProps {
  onExit: () => void;
}

const CATEGORIES = [
  { id: 'Memories & Milestones', label: 'Memories & Milestones', icon: '✨' },
  { id: 'Favorites & Quirks', label: 'Favorites & Quirks', icon: '🥑' },
  { id: 'Love & Romance', label: 'Love & Romance', icon: '💖' },
  { id: 'Deep Thoughts & Future', label: 'Deep Thoughts & Future', icon: '🌌' },
  { id: 'Funny & Tricky', label: 'Funny & Tricky', icon: '🤡' },
];

export function Trivia({ onExit }: TriviaProps) {
  const { couple, profile } = useAuth();
  
  // Tab states
  const [activeTab, setActiveTab] = useState<'active' | 'create' | 'history'>('active');
  const [games, setGames] = useState<TriviaGame[]>([]);
  const [loadingGames, setLoadingGames] = useState(false);

  // Play states
  const [activeQuizToPlay, setActiveQuizToPlay] = useState<TriviaGame | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [currentGuess, setCurrentGuess] = useState('');
  const [evaluatingGuesses, setEvaluatingGuesses] = useState(false);
  const [evaluationProgress, setEvaluationProgress] = useState(0);
  const [activeEvaluationText, setActiveEvaluationText] = useState('');

  // Creation states
  const [createStep, setCreateStep] = useState<'setup' | 'answering'>('setup');
  const [category, setCategory] = useState('Favorites & Quirks');
  const [quizType, setQuizType] = useState<'multiple_choice' | 'open_ended'>('multiple_choice');
  const [questionCount, setQuestionCount] = useState(3);
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [currentCreationIndex, setCurrentCreationIndex] = useState(0);
  const [creatorAnswers, setCreatorAnswers] = useState<string[]>([]);
  const [creatorOptions, setCreatorOptions] = useState<string[][]>([]);
  const [generatingQuestions, setGeneratingQuestions] = useState(false);
  const [customQuestionText, setCustomQuestionText] = useState('');

  // Result view state
  const [viewingResultGame, setViewingResultGame] = useState<TriviaGame | null>(null);

  // Load games from Supabase
  const loadGames = useCallback(async () => {
    if (!couple) return;
    setLoadingGames(true);
    try {
      const { data, error } = await supabase
        .from('trivia_games')
        .select('*')
        .eq('couple_id', couple.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setGames((data || []) as TriviaGame[]);
    } catch (err) {
      console.error('Failed to load trivia games:', err);
    } finally {
      setLoadingGames(false);
    }
  }, [couple]);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  // Handle Question Generation with Gemini API
  const handleGenerateQuestions = async () => {
    setGeneratingQuestions(true);
    try {
      const response = await fetch('/api/ai/trivia-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          type: quizType,
          count: questionCount,
        }),
      });

      if (!response.ok) throw new Error('Failed to generate questions');
      const data = await response.json();
      
      if (data.questions && data.questions.length > 0) {
        setQuestions(data.questions);
        // Reset creator inputs
        setCreatorAnswers(new Array(data.questions.length).fill(''));
        setCreatorOptions(
          data.questions.map((q: TriviaQuestion) => q.options || ['', '', '', ''])
        );
        setCreateStep('answering');
        setCurrentCreationIndex(0);
        toast.success(`Successfully generated ${data.questions.length} AI questions!`);
      } else {
        throw new Error('No questions returned');
      }
    } catch (err) {
      console.error(err);
      toast.error('AI question generation failed. Falling back to default templates.');
      // Load static fallback template questions
      const fallbacks = [
        {
          question: `What is my favorite way to spend a lazy Sunday afternoon in the category "${category}"?`,
          type: quizType,
          options: ['Reading a cozy book', 'Going for a nature walk', 'Sleeping in and napping', 'Binge-watching our favorite show'],
        },
        {
          question: `What is my absolute favorite dessert or comfort food?`,
          type: quizType,
          options: ['Creamy Chocolate Cake', 'Fresh Fruit Tart', 'Rich Cheesy Pizza', 'Salty Spicy Nachos'],
        },
        {
          question: `If I won the lottery tomorrow, what is the first thing I would buy or plan?`,
          type: quizType,
          options: ['A beautiful dream house', 'A year-long world trip', 'Invest it all safely', 'Buy a luxury fancy car'],
        }
      ];
      setQuestions(fallbacks);
      setCreatorAnswers(new Array(fallbacks.length).fill(''));
      setCreatorOptions(fallbacks.map(q => q.options || ['', '', '', '']));
      setCreateStep('answering');
      setCurrentCreationIndex(0);
    } finally {
      setGeneratingQuestions(false);
    }
  };

  // Submit the creator's quiz
  const handleSaveQuizChallenge = async () => {
    if (!couple || !profile) return;

    // Validation
    const incompleteIndex = creatorAnswers.findIndex(ans => !ans.trim());
    if (incompleteIndex !== -1) {
      toast.error(`Please answer question #${incompleteIndex + 1} before submitting!`);
      return;
    }

    const compiledQuestions = questions.map((q, idx) => ({
      question: q.question,
      type: quizType,
      options: quizType === 'multiple_choice' ? creatorOptions[idx] : undefined,
      correct_answer: creatorAnswers[idx],
    }));

    try {
      const newGame = {
        id: crypto.randomUUID(),
        couple_id: couple.id,
        creator_id: profile.user_id,
        creator_name: profile.display_name || profile.username || 'Partner',
        category,
        type: quizType,
        questions: compiledQuestions,
        status: 'pending',
        created_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('trivia_games')
        .insert(newGame);

      if (error) throw error;

      // Send to Chat
      try {
        await supabase.from('messages').insert({
          couple_id: couple.id,
          sender_id: profile.user_id,
          content: `🧠 *New Relationship Trivia Challenge!*\n\nI just created a brand new **${quizType === 'multiple_choice' ? 'Multiple Choice' : 'Open-Ended AI'}** quiz about myself under the category **${category}**!\n\nPartner, it's your turn to guess! Can you get a 100% score? ❤️`,
          message_type: 'text'
        });
      } catch (chatErr) {
        console.warn('Failed to post to chat:', chatErr);
      }

      toast.success('Your Trivia Challenge was sent to your partner!');
      setActiveTab('active');
      setCreateStep('setup');
      loadGames();
    } catch (err) {
      console.error(err);
      toast.error('Failed to create trivia challenge');
    }
  };

  // Start guessing partner's challenge
  const handleStartPlay = (game: TriviaGame) => {
    setActiveQuizToPlay(game);
    setCurrentQuestionIndex(0);
    setGuesses(new Array(game.questions.length).fill(''));
    setCurrentGuess('');
  };

  // Advance guessing step
  const handleNextGuess = () => {
    const updatedGuesses = [...guesses];
    updatedGuesses[currentQuestionIndex] = currentGuess;
    setGuesses(updatedGuesses);

    if (currentQuestionIndex < activeQuizToPlay.questions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
      setCurrentGuess(guesses[currentQuestionIndex + 1] || '');
    } else {
      // Complete & Evaluate
      evaluateAndSubmitGuesses(updatedGuesses);
    }
  };

  // Evaluate guesses (AI-powered for open ended, exact for multiple choice)
  const evaluateAndSubmitGuesses = async (finalGuesses: string[]) => {
    if (!profile || !activeQuizToPlay) return;

    setEvaluatingGuesses(true);
    setEvaluationProgress(10);
    setActiveEvaluationText('Cupid is collecting your guesses...');

    try {
      let totalScore = 0;
      const aiEvaluations: string[] = [];
      const isMC = activeQuizToPlay.type === 'multiple_choice';

      if (isMC) {
        setEvaluationProgress(50);
        setActiveEvaluationText('Grading multiple choice answers...');
        // Exact matches
        let correctCount = 0;
        activeQuizToPlay.questions.forEach((q: TriviaQuestion, idx: number) => {
          if (q.correct_answer.trim().toLowerCase() === finalGuesses[idx].trim().toLowerCase()) {
            correctCount++;
          }
        });
        totalScore = Math.round((correctCount / activeQuizToPlay.questions.length) * 100);
        
        // AI commentary about the score
        setEvaluationProgress(80);
        setActiveEvaluationText('Writing cute score recap...');
        const clientPrompt = `A couple just finished a relationship trivia quiz. They got ${correctCount} out of ${activeQuizToPlay.questions.length} correct (${totalScore}%). Write an extremely engaging, cute, and playful 1-2 sentence feedback commentary on their match score.`;
        const res = await fetch('/api/ai/grounded-ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: clientPrompt }),
        });
        const gradingResult = await res.json();
        aiEvaluations.push(gradingResult.answer || "Amazing effort! Playing together brings you even closer.");
      } else {
        // Open-ended, evaluate each question via Gemini API
        let cumulativeScore = 0;
        for (let i = 0; i < activeQuizToPlay.questions.length; i++) {
          const progressStep = 10 + Math.round((i / activeQuizToPlay.questions.length) * 70);
          setEvaluationProgress(progressStep);
          setActiveEvaluationText(`Gemini is reading question #${i+1} love telemetry...`);

          const q = activeQuizToPlay.questions[i];
          const guess = finalGuesses[i];

          const res = await fetch('/api/ai/trivia-evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: q.question,
              actualAnswer: q.correct_answer,
              guessAnswer: guess,
            }),
          });

          if (res.ok) {
            const evaluationData = await res.json();
            const { score, feedback } = evaluationData.evaluation || { score: 50, feedback: '' };
            cumulativeScore += score;
            if (feedback) aiEvaluations.push(`Q${i+1}: ${feedback}`);
          } else {
            // Default match comparison
            const isClose = guess.toLowerCase().includes(q.correct_answer.toLowerCase()) || q.correct_answer.toLowerCase().includes(guess.toLowerCase());
            cumulativeScore += isClose ? 85 : 30;
          }
        }
        totalScore = Math.round(cumulativeScore / activeQuizToPlay.questions.length);
      }

      setEvaluationProgress(95);
      setActiveEvaluationText('Saving results and notifying partner...');

      // Update game in Supabase
      const updatedGuessesObject = {
        guesser_id: profile.user_id,
        guesser_name: profile.display_name || profile.username || 'Partner',
        answers: finalGuesses,
        match_score: totalScore,
        ai_feedback: aiEvaluations.join('\n\n'),
        completed_at: new Date().toISOString(),
      };

      const updatedGameList = games.map((g) => {
        if (g.id === activeQuizToPlay.id) {
          return {
            ...g,
            guesses: updatedGuessesObject,
            status: 'completed' as const,
          };
        }
        return g;
      });

      const { error } = await supabase
        .from('trivia_games')
        .update({
          guesses: updatedGuessesObject,
          status: 'completed',
        })
        .eq('id', activeQuizToPlay.id);

      if (error) throw error;

      // Update local state list to avoid full refresh
      setGames(updatedGameList);

      // Send Results to Chat
      try {
        await supabase.from('messages').insert({
          couple_id: couple?.id,
          sender_id: profile.user_id,
          content: `💖 *Trivia Challenge Completed!*\n\nI just guessed the answers to the quiz created by **${activeQuizToPlay.creator_name}**!\n\nOur match score is **${totalScore}%**!\n\nAI Cupid says:\n_"${aiEvaluations[0]?.replace(/^Q\d+:\s*/, '') || 'You two are incredible!'}"_\n\nGo check our answers in games to see where we align! 🏆`,
          message_type: 'text'
        });
      } catch (chatErr) {
        console.warn('Failed to post to chat:', chatErr);
      }

      // Show results screen
      const completeGameObj = updatedGameList.find(g => g.id === activeQuizToPlay.id);
      setViewingResultGame(completeGameObj);
      setActiveQuizToPlay(null);
      toast.success('Guesses submitted! See your score!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to submit trivia guesses');
    } finally {
      setEvaluatingGuesses(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col w-full h-full max-w-2xl mx-auto px-4 py-2 overflow-y-auto pb-24">
      {/* Header */}
      {!activeQuizToPlay && !viewingResultGame && (
        <div className="flex items-center justify-between border-b pb-4 mb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-100 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-elegant">Relationship Trivia</h1>
              <p className="text-xs text-muted-foreground">Test how well you know each other with Gemini-graded quizes!</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onExit} className="text-muted-foreground text-xs">
            Exit Game
          </Button>
        </div>
      )}

      {/* Play Mode Flow */}
      {activeQuizToPlay && (
        <div className="flex-1 flex flex-col justify-center space-y-6 py-6">
          <div className="flex items-center justify-between">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setActiveQuizToPlay(null)}
              className="text-muted-foreground text-xs"
            >
              <ArrowLeft className="h-4 w-4 mr-1" /> Back
            </Button>
            <span className="text-xs text-muted-foreground font-medium">
              Question {currentQuestionIndex + 1} of {activeQuizToPlay.questions.length}
            </span>
          </div>

          <Progress value={((currentQuestionIndex) / activeQuizToPlay.questions.length) * 100} className="h-1.5" />

          <AnimatePresence mode="wait">
            <motion.div
              key={currentQuestionIndex}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="p-6 rounded-2xl bg-gradient-to-r from-purple-50/50 to-pink-50/50 dark:from-purple-950/10 dark:to-pink-950/10 border border-purple-100/60 dark:border-purple-900/40 shadow-sm text-center">
                <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider mb-2 block">
                  Guess {activeQuizToPlay.creator_name}'s Answer
                </span>
                <p className="text-lg font-semibold text-foreground">
                  {activeQuizToPlay.questions[currentQuestionIndex].question}
                </p>
              </div>

              {activeQuizToPlay.questions[currentQuestionIndex].type === 'multiple_choice' ? (
                <div className="grid gap-3">
                  {activeQuizToPlay.questions[currentQuestionIndex].options.map((option: string, oIdx: number) => (
                    <button
                      key={oIdx}
                      onClick={() => setCurrentGuess(option)}
                      className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center justify-between ${
                        currentGuess === option
                          ? 'border-purple-500 bg-purple-50/40 text-purple-900 dark:bg-purple-950/30 dark:text-purple-300 font-medium'
                          : 'border-border bg-card hover:border-purple-200 hover:bg-purple-50/10'
                      }`}
                    >
                      <span className="text-sm">{option}</span>
                      {currentGuess === option && <CheckCircle2 className="h-5 w-5 text-purple-500 shrink-0" />}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Your Guess:</Label>
                  <Textarea
                    placeholder="Type what you think your partner answered..."
                    value={currentGuess}
                    onChange={(e) => setCurrentGuess(e.target.value)}
                    className="h-32 resize-none"
                  />
                </div>
              )}

              <Button
                onClick={handleNextGuess}
                disabled={!currentGuess.trim()}
                className="w-full h-11 gradient-romantic text-white"
              >
                {currentQuestionIndex < activeQuizToPlay.questions.length - 1 ? (
                  <>Next Question <ChevronRight className="ml-2 h-4 w-4" /></>
                ) : (
                  <>Submit All Guesses & Score <Send className="ml-2 h-4 w-4" /></>
                )}
              </Button>
            </motion.div>
          </AnimatePresence>

          {/* Evaluating Loader */}
          <AnimatePresence>
            {evaluatingGuesses && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 bg-background/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"
              >
                <div className="space-y-6 max-w-sm">
                  <div className="relative flex justify-center items-center h-20">
                    <motion.div
                      animate={{ scale: [1, 1.2, 1], rotate: 360 }}
                      transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute"
                    >
                      <Heart className="h-16 w-16 text-rose-500 fill-rose-100 dark:fill-rose-950" />
                    </motion.div>
                    <Loader2 className="h-8 w-8 text-white animate-spin z-10" />
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-lg font-bold font-elegant">AI Cupid Grading...</h3>
                    <p className="text-xs text-muted-foreground animate-pulse">{activeEvaluationText}</p>
                  </div>

                  <Progress value={evaluationProgress} className="h-2 w-full" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Viewing Results Mode */}
      {viewingResultGame && (
        <div className="flex-1 flex flex-col space-y-6 py-6">
          <div className="flex items-center justify-between border-b pb-4 shrink-0">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => {
                setViewingResultGame(null);
                loadGames();
              }}
              className="text-muted-foreground text-xs"
            >
              <ArrowLeft className="h-4 w-4 mr-1" /> Back to Trivia Hub
            </Button>
            <Badge variant="outline" className="text-xs font-semibold py-1 px-3 bg-purple-50 dark:bg-purple-950/20 text-purple-700 dark:text-purple-400">
              Completed Challenge
            </Badge>
          </div>

          {/* Scoring Header Card */}
          <div className="p-6 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-md text-center space-y-4">
            <div className="inline-flex p-3 rounded-full bg-white/10 mb-1">
              <Trophy className="h-8 w-8 text-yellow-200" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold opacity-90">Relationship Sync Score</p>
              <h2 className="text-4xl font-extrabold">{viewingResultGame.guesses?.match_score}% Match!</h2>
            </div>
            <p className="text-sm max-w-md mx-auto opacity-95">
              {viewingResultGame.guesses?.match_score >= 80 
                ? "Incredible! You two are practically mind-readers. You share an extremely deep emotional and mental alignment."
                : viewingResultGame.guesses?.match_score >= 50
                ? "Beautiful sync! You know each other quite well, but there are always lovely new layers of your partner to discover."
                : "A sweet opportunity to learn! Use these questions as sparks to have fun conversations and discover more about each other."}
            </p>
          </div>

          {/* AI Cupid Feedback Panel */}
          {viewingResultGame.guesses?.ai_feedback && (
            <div className="p-5 rounded-2xl border border-pink-100 bg-pink-50/20 dark:border-pink-900/20 dark:bg-pink-950/10 space-y-2">
              <div className="flex items-center gap-2 text-pink-600 dark:text-pink-400">
                <Sparkles className="h-5 w-5 animate-pulse" />
                <h3 className="font-semibold text-sm">AI Cupid Love Analysis</h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                {viewingResultGame.guesses?.ai_feedback}
              </p>
            </div>
          )}

          {/* Side-by-Side Question Comparison */}
          <div className="space-y-4">
            <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-purple-500" /> Question-by-Question Comparison
            </h3>

            {viewingResultGame.questions.map((q: TriviaQuestion, idx: number) => {
              const guess = viewingResultGame.guesses?.answers[idx] || '';
              const correct = q.correct_answer;
              const isMatch = q.type === 'multiple_choice' 
                ? correct.trim().toLowerCase() === guess.trim().toLowerCase()
                : guess.trim().toLowerCase().includes(correct.trim().toLowerCase()) || correct.trim().toLowerCase().includes(guess.trim().toLowerCase());

              return (
                <div key={idx} className="p-5 rounded-xl border bg-card space-y-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-muted-foreground">Q{idx+1}</span>
                    <Badge variant="secondary" className="text-[10px] capitalize">
                      {q.type === 'multiple_choice' ? 'Multiple Choice' : 'Open Ended'}
                    </Badge>
                  </div>

                  <p className="text-sm font-semibold">{q.question}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {/* Creator Actual */}
                    <div className="p-3 rounded-lg bg-green-50/40 dark:bg-green-950/10 border border-green-100/50 dark:border-green-900/30">
                      <p className="text-[10px] font-semibold text-green-700 dark:text-green-400 uppercase tracking-wider">
                        {viewingResultGame.creator_name}'s Answer
                      </p>
                      <p className="text-xs font-medium text-foreground mt-1">
                        {correct}
                      </p>
                    </div>

                    {/* Guesser Guess */}
                    <div className={`p-3 rounded-lg border ${
                      isMatch 
                        ? 'bg-purple-50/40 dark:bg-purple-950/10 border-purple-100/50 dark:border-purple-900/30' 
                        : 'bg-red-50/40 dark:bg-red-950/10 border-red-100/50 dark:border-red-900/30'
                    }`}>
                      <p className={`text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 ${
                        isMatch ? 'text-purple-700 dark:text-purple-400' : 'text-red-700 dark:text-red-400'
                      }`}>
                        {viewingResultGame.guesses?.guesser_name}'s Guess
                        {isMatch ? <Check className="h-3.5 w-3.5 text-purple-600" /> : <XCircle className="h-3.5 w-3.5 text-red-500" />}
                      </p>
                      <p className="text-xs font-medium text-foreground mt-1">
                        {guess || <span className="italic text-muted-foreground text-[11px]">No guess entered</span>}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <Button 
            onClick={() => {
              setViewingResultGame(null);
              loadGames();
            }}
            className="w-full h-11 border bg-secondary/20 hover:bg-secondary/30 text-foreground"
          >
            Back to Trivia Hub
          </Button>
        </div>
      )}

      {/* Main Trivia Hub screens (Active, Create, History) */}
      {!activeQuizToPlay && !viewingResultGame && (
        <div className="flex-1 flex flex-col">
          {/* Custom Navigation Tabs */}
          <div className="flex bg-secondary/40 p-1 rounded-xl mb-6">
            <button
              onClick={() => setActiveTab('active')}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'active' 
                  ? 'bg-white text-purple-600 dark:bg-zinc-900 dark:text-purple-400 shadow-sm' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Heart className="h-3.5 w-3.5" /> Active Challenges
            </button>
            <button
              onClick={() => setActiveTab('create')}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'create' 
                  ? 'bg-white text-purple-600 dark:bg-zinc-900 dark:text-purple-400 shadow-sm' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Plus className="h-3.5 w-3.5" /> Create Quiz
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'history' 
                  ? 'bg-white text-purple-600 dark:bg-zinc-900 dark:text-purple-400 shadow-sm' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <History className="h-3.5 w-3.5" /> Match History
            </button>
          </div>

          {/* ACTIVE CHALLENGES TAB */}
          {activeTab === 'active' && (
            <div className="flex-1 flex flex-col">
              {loadingGames ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 text-purple-500 animate-spin mb-2" />
                  <p className="text-xs text-muted-foreground">Syncing trivia challenges...</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Quizzes waiting for partner to guess */}
                  <div>
                    <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                      Waiting for Partner to Guess
                    </h3>
                    <div className="space-y-3">
                      {games.filter(g => g.status === 'pending' && g.creator_id === profile?.user_id).length === 0 ? (
                        <p className="text-xs italic text-muted-foreground py-2 border border-dashed rounded-lg text-center">
                          No pending challenges sent by you. Create one to test your partner!
                        </p>
                      ) : (
                        games
                          .filter(g => g.status === 'pending' && g.creator_id === profile?.user_id)
                          .map((game) => (
                            <div key={game.id} className="p-4 rounded-xl border bg-card flex items-center justify-between shadow-sm">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold">{game.category}</span>
                                  <Badge variant="outline" className="text-[10px] capitalize">
                                    {game.type.replace('_', ' ')}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {game.questions.length} questions • Sent {new Date(game.created_at).toLocaleDateString()}
                                </p>
                              </div>
                              <Badge variant="secondary" className="text-xs font-normal">Pending...</Badge>
                            </div>
                          ))
                      )}
                    </div>
                  </div>

                  {/* Quizzes created by partner that you need to answer */}
                  <div className="pt-4">
                    <h3 className="text-xs font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5" /> Your Turn to Guess!
                    </h3>
                    <div className="space-y-3">
                      {games.filter(g => g.status === 'pending' && g.creator_id !== profile?.user_id).length === 0 ? (
                        <p className="text-xs italic text-muted-foreground py-6 border border-dashed rounded-lg text-center bg-purple-50/5 dark:bg-purple-950/5">
                          You are completely caught up! No quizzes are currently waiting for your guesses.
                        </p>
                      ) : (
                        games
                          .filter(g => g.status === 'pending' && g.creator_id !== profile?.user_id)
                          .map((game) => (
                            <div key={game.id} className="p-4 rounded-xl border border-purple-100 bg-purple-50/10 dark:border-purple-900/30 flex items-center justify-between shadow-sm hover:shadow-md transition-shadow">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-purple-950 dark:text-purple-300">
                                    {game.category}
                                  </span>
                                  <Badge className="text-[10px] capitalize gradient-romantic border-0 text-white">
                                    {game.type.replace('_', ' ')}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                  Created by {game.creator_name} • {game.questions.length} questions
                                </p>
                              </div>
                              <Button 
                                onClick={() => handleStartPlay(game)}
                                size="sm" 
                                className="gradient-romantic text-white gap-1"
                              >
                                <Play className="h-3.5 w-3.5" /> Guess
                              </Button>
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CREATE QUIZ TAB */}
          {activeTab === 'create' && (
            <div className="flex-1">
              <AnimatePresence mode="wait">
                {createStep === 'setup' ? (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-6"
                  >
                    {/* Setup Settings */}
                    <div className="space-y-4 p-5 rounded-2xl border bg-card">
                      <h3 className="font-bold text-sm flex items-center gap-1.5 text-purple-600 dark:text-purple-400">
                        <Sparkles className="h-4 w-4" /> AI Quiz Customization
                      </h3>

                      {/* Theme Category selection */}
                      <div className="space-y-2">
                        <Label className="text-xs">Select Theme / Category:</Label>
                        <div className="grid grid-cols-2 gap-2">
                          {CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              onClick={() => setCategory(cat.id)}
                              className={`p-3 rounded-xl border text-left text-xs transition-all flex items-center gap-2 ${
                                category === cat.id
                                  ? 'border-purple-500 bg-purple-50/20 text-purple-950 dark:bg-purple-950/20 dark:text-purple-300 font-semibold'
                                  : 'border-border bg-card hover:border-purple-200'
                              }`}
                            >
                              <span>{cat.icon}</span>
                              <span className="truncate">{cat.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Quiz Mode selection */}
                      <div className="space-y-2">
                        <Label className="text-xs">Quiz Type & Match Evaluation Mode:</Label>
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            onClick={() => setQuizType('multiple_choice')}
                            className={`p-3 rounded-xl border text-left transition-all ${
                              quizType === 'multiple_choice'
                                ? 'border-purple-500 bg-purple-50/20 text-purple-950 dark:bg-purple-950/20 dark:text-purple-300'
                                : 'border-border bg-card hover:border-purple-200'
                            }`}
                          >
                            <span className="text-xs font-semibold block">Multiple Choice</span>
                            <span className="text-[10px] text-muted-foreground block mt-1 leading-normal">
                              Set 4 options. Partner gets score based on choosing correct ones.
                            </span>
                          </button>
                          <button
                            onClick={() => setQuizType('open_ended')}
                            className={`p-3 rounded-xl border text-left transition-all ${
                              quizType === 'open_ended'
                                ? 'border-purple-500 bg-purple-50/20 text-purple-950 dark:bg-purple-950/20 dark:text-purple-300'
                                : 'border-border bg-card hover:border-purple-200'
                            }`}
                          >
                            <span className="text-xs font-semibold block">Open-Ended (AI Evaluated)</span>
                            <span className="text-[10px] text-muted-foreground block mt-1 leading-normal">
                              Write short answers. Gemini reviews partner guesses for semantic correctness.
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Question Count Selection */}
                      <div className="space-y-2">
                        <Label className="text-xs">Number of Questions:</Label>
                        <div className="flex gap-2">
                          {[3, 5].map((count) => (
                            <Button
                              key={count}
                              variant={questionCount === count ? 'default' : 'outline'}
                              onClick={() => setQuestionCount(count)}
                              className="w-12 h-9"
                              size="sm"
                            >
                              {count}
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <Button
                      onClick={handleGenerateQuestions}
                      disabled={generatingQuestions}
                      className="w-full h-12 gradient-romantic text-white font-medium"
                    >
                      {generatingQuestions ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Cupid is consulting Gemini AI...
                        </>
                      ) : (
                        <>
                          <Sparkles className="mr-2 h-4 w-4" />
                          Generate Questions with AI
                        </>
                      )}
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-6"
                  >
                    {/* Answering Questions as Creator */}
                    <div className="flex items-center justify-between">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => setCreateStep('setup')}
                        className="text-xs text-muted-foreground"
                      >
                        <ArrowLeft className="h-4 w-4 mr-1" /> Reset Settings
                      </Button>
                      <span className="text-xs text-muted-foreground font-medium">
                        Setup Question {currentCreationIndex + 1} of {questions.length}
                      </span>
                    </div>

                    <Progress value={((currentCreationIndex + 1) / questions.length) * 100} className="h-1.5" />

                    <div className="p-5 rounded-2xl border bg-card space-y-4">
                      {/* Active Question to Edit */}
                      <div className="space-y-2">
                        <Label className="text-xs text-purple-600 dark:text-purple-400 font-bold uppercase tracking-wider">
                          The Trivia Question:
                        </Label>
                        <Input
                          value={questions[currentCreationIndex].question}
                          onChange={(e) => {
                            const updated = [...questions];
                            updated[currentCreationIndex].question = e.target.value;
                            setQuestions(updated);
                          }}
                          className="font-semibold text-sm"
                        />
                      </div>

                      {/* Creator provide answers */}
                      {quizType === 'multiple_choice' ? (
                        <div className="space-y-4 pt-2">
                          <Label className="text-xs">Provide 4 Multiple Choice Options (and select the Correct One):</Label>
                          <div className="grid gap-3">
                            {creatorOptions[currentCreationIndex].map((option, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-2">
                                <button
                                  onClick={() => {
                                    const updatedAns = [...creatorAnswers];
                                    updatedAns[currentCreationIndex] = option;
                                    setCreatorAnswers(updatedAns);
                                  }}
                                  className={`p-2.5 rounded-lg border-2 shrink-0 transition-all ${
                                    creatorAnswers[currentCreationIndex] === option && option.trim() !== ''
                                      ? 'border-green-500 bg-green-50 text-green-700 dark:bg-green-950/20 dark:text-green-400'
                                      : 'border-border bg-card'
                                  }`}
                                  disabled={!option.trim()}
                                  title="Mark as correct answer"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <Input
                                  placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                  value={option}
                                  onChange={(e) => {
                                    const updatedOpts = [...creatorOptions];
                                    updatedOpts[currentCreationIndex][oIdx] = e.target.value;
                                    setCreatorOptions(updatedOpts);

                                    // If this option was selected as the correct answer, update the correct answer string
                                    if (creatorAnswers[currentCreationIndex] === option) {
                                      const updatedAns = [...creatorAnswers];
                                      updatedAns[currentCreationIndex] = e.target.value;
                                      setCreatorAnswers(updatedAns);
                                    }
                                  }}
                                  className="text-xs"
                                />
                              </div>
                            ))}
                          </div>
                          {(!creatorAnswers[currentCreationIndex] || !creatorAnswers[currentCreationIndex].trim()) && (
                            <p className="text-[10px] text-amber-600 font-medium animate-pulse">
                              ⚠️ Click the checkmark box next to the correct answer option above!
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2 pt-2">
                          <Label className="text-xs">Your True Answer (Write a short, honest answer about yourself):</Label>
                          <Textarea
                            placeholder="Write your honest answer here... Your partner will try to guess this!"
                            value={creatorAnswers[currentCreationIndex]}
                            onChange={(e) => {
                              const updatedAns = [...creatorAnswers];
                              updatedAns[currentCreationIndex] = e.target.value;
                              setCreatorAnswers(updatedAns);
                            }}
                            className="h-28 resize-none text-xs"
                          />
                        </div>
                      )}
                    </div>

                    {/* Creation Navigation buttons */}
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        className="flex-1 text-xs"
                        disabled={currentCreationIndex === 0}
                        onClick={() => setCurrentCreationIndex(prev => prev - 1)}
                      >
                        Previous
                      </Button>

                      {currentCreationIndex < questions.length - 1 ? (
                        <Button
                          className="flex-1 gradient-romantic text-white text-xs"
                          disabled={!creatorAnswers[currentCreationIndex]?.trim()}
                          onClick={() => setCurrentCreationIndex(prev => prev + 1)}
                        >
                          Next Question
                        </Button>
                      ) : (
                        <Button
                          className="flex-1 gradient-romantic text-white text-xs font-bold"
                          disabled={!creatorAnswers[currentCreationIndex]?.trim()}
                          onClick={handleSaveQuizChallenge}
                        >
                          Send Challenge! <Send className="ml-1.5 h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* TRIVIA HISTORY TAB */}
          {activeTab === 'history' && (
            <div className="flex-1 flex flex-col">
              {loadingGames ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 text-purple-500 animate-spin" />
                </div>
              ) : (
                <div className="space-y-3">
                  {games.filter(g => g.status === 'completed').length === 0 ? (
                    <div className="text-center py-12 border border-dashed rounded-xl space-y-3">
                      <Trophy className="h-10 w-10 text-muted-foreground mx-auto" />
                      <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                        No completed trivia games yet. Play waiting quizzes or create new ones to build your score history!
                      </p>
                    </div>
                  ) : (
                    games
                      .filter(g => g.status === 'completed')
                      .map((game) => (
                        <div 
                          key={game.id} 
                          onClick={() => setViewingResultGame(game)}
                          className="p-4 rounded-xl border bg-card hover:bg-secondary/10 transition-colors flex items-center justify-between shadow-sm cursor-pointer"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold">{game.category}</span>
                              <Badge variant="outline" className="text-[10px] uppercase font-bold text-purple-600 bg-purple-50/20 dark:text-purple-400 dark:bg-purple-950/20">
                                {game.guesses?.match_score}% Match
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              Created by {game.creator_id === profile?.user_id ? 'You' : game.creator_name} • Guessed by {game.guesses?.guesser_id === profile?.user_id ? 'You' : game.guesses?.guesser_name}
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                        </div>
                      ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
