import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { MessageCircleQuestion, Check } from 'lucide-react';
import { celebrate } from '@/lib/celebrate';

interface DailyQuestionCardProps {
  questionNumber: number;
  question: string;
  userAnswer?: string | null;
  partnerAnswer?: string | null;
  userName?: string;
  partnerName?: string;
  onOpen?: () => void;
}

export function DailyQuestionCard({ 
  questionNumber,
  question, 
  userAnswer, 
  partnerAnswer, 
  userName = 'You',
  partnerName = 'Partner',
  onOpen 
}: DailyQuestionCardProps) {
  const bothAnswered = userAnswer && partnerAnswer;
  const youAnswered = !!userAnswer;
  const partnerAnswered = !!partnerAnswer;

  // Fire a confetti burst the moment both partners have answered - but only
  // for a genuinely live transition. The seenAnswerRef marks the first time any
  // answer is observed, so the initial fetch (already-answered from the DB,
  // however slow) never celebrates - only a completion observed after a
  // previously-seen partial state does.
  const prevBothAnsweredRef = useRef<boolean | null>(null);
  const seenAnswerRef = useRef(false);
  useEffect(() => {
    const prev = prevBothAnsweredRef.current;
    if (prev === false && bothAnswered && seenAnswerRef.current) {
      celebrate();
    }
    if (userAnswer || partnerAnswer) seenAnswerRef.current = true;
    prevBothAnsweredRef.current = !!bothAnswered;
  }, [bothAnswered, userAnswer, partnerAnswer]);
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-center my-3 w-full px-4"
    >
      <motion.div 
        className={`relative overflow-hidden border rounded-2xl p-4 max-w-sm w-full cursor-pointer transition-all shadow-sm hover:shadow-md ${
          bothAnswered 
            ? 'bg-gradient-to-r from-purple-500/10 to-pink-500/10 border-purple-500/20' 
            : 'bg-secondary/30 border-border'
        }`}
        onClick={onOpen}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        {/* Background glow for both answered */}
        {bothAnswered && (
          <div className="absolute -right-8 -top-8 w-24 h-24 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        )}

        {/* Header */}
        <div className="flex items-center gap-2 mb-3">
          <div className={`p-1.5 rounded-full ${bothAnswered ? 'bg-purple-500/20' : 'bg-muted'}`}>
            <MessageCircleQuestion className={`h-4 w-4 ${bothAnswered ? 'text-purple-500' : 'text-muted-foreground'}`} />
          </div>
          <span className={`text-xs font-bold uppercase tracking-wider ${bothAnswered ? 'text-purple-600 dark:text-purple-400' : 'text-muted-foreground'}`}>
            Question of the Day
          </span>
          <span className="ml-auto">
            {bothAnswered ? (
              <span className="flex items-center gap-1 text-[10px] font-bold text-green-600 bg-green-500/10 px-2 py-0.5 rounded-full">
                <Check className="h-3 w-3" />
                COMPLETE
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] font-bold text-orange-600 bg-orange-500/10 px-2 py-0.5 rounded-full animate-pulse">
                PENDING
              </span>
            )}
          </span>
        </div>
        
        {/* Question */}
        <p className={`text-sm mb-4 font-medium leading-relaxed ${bothAnswered ? 'italic' : ''}`}>
          "{question}"
        </p>
        
        {/* Answers Status/Preview */}
        <div className="space-y-2">
          {bothAnswered ? (
            <>
              <div className="bg-primary/5 dark:bg-primary/10 rounded-xl px-3 py-2 border border-primary/10">
                <p className="text-[10px] font-bold text-primary/70 uppercase mb-0.5">{userName}</p>
                <p className="text-xs text-foreground line-clamp-2">{userAnswer}</p>
              </div>
              <div className="bg-pink-500/5 dark:bg-pink-500/10 rounded-xl px-3 py-2 border border-pink-500/10">
                <p className="text-[10px] font-bold text-pink-500/70 uppercase mb-0.5">{partnerName}</p>
                <p className="text-xs text-foreground line-clamp-2">{partnerAnswer}</p>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                <div className={`w-8 h-8 rounded-full border-2 border-background flex items-center justify-center text-[10px] font-bold ${youAnswered ? 'bg-green-500 text-white' : 'bg-muted text-muted-foreground'}`}>
                  {youAnswered ? <Check className="h-4 w-4" /> : 'YOU'}
                </div>
                <div className={`w-8 h-8 rounded-full border-2 border-background flex items-center justify-center text-[10px] font-bold ${partnerAnswered ? 'bg-green-500 text-white' : 'bg-muted text-muted-foreground'}`}>
                  {partnerAnswered ? <Check className="h-4 w-4" /> : partnerName[0].toUpperCase()}
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground font-medium">
                {youAnswered 
                  ? "Waiting for your partner..." 
                  : "Tap to answer today's question!"}
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
