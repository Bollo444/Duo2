import { motion, AnimatePresence } from 'framer-motion';
import { useReactions } from '@/hooks/useReactions';
import { useAuth } from '@/hooks/useAuth';

interface ReactionDisplayProps {
  messageId: string;
  isOwn: boolean;
}

export function ReactionDisplay({ messageId, isOwn }: ReactionDisplayProps) {
  const { groupedReactions, toggleReaction, hasUserReacted } = useReactions(messageId);
  const { profile } = useAuth();

  const reactionEntries = Object.entries(groupedReactions);

  if (reactionEntries.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`absolute -bottom-4 ${
        isOwn ? 'right-0' : 'left-0'
      } flex gap-0.5 z-30`}
    >
      <AnimatePresence mode="popLayout">
        {reactionEntries.map(([emoji, userIds]) => {
          const isUserReaction = hasUserReacted(emoji);
          
          return (
            <motion.button
              key={emoji}
              layout
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0 }}
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => toggleReaction(emoji)}
              className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-xs shadow-md border transition-colors ${
                isUserReaction
                  ? 'bg-primary/20 border-primary/40 text-primary'
                  : 'bg-muted border-border text-foreground hover:bg-muted/80'
              }`}
            >
              <span>{emoji}</span>
              {userIds.length > 1 && (
                <span className="text-muted-foreground font-medium">
                  {userIds.length}
                </span>
              )}
            </motion.button>
          );
        })}
      </AnimatePresence>
    </motion.div>
  );
}
