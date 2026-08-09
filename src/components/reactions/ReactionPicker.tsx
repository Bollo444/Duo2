import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useReactions } from '@/hooks/useReactions';

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '🔥', '👍'];

interface ReactionPickerProps {
  messageId: string;
  isOwn: boolean;
  isOpen: boolean;
  onClose: () => void;
}

export function ReactionPicker({ messageId, isOwn, isOpen, onClose }: ReactionPickerProps) {
  const { toggleReaction, hasUserReacted, isToggling } = useReactions(messageId);
  const pickerRef = useRef<HTMLDivElement>(null);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    // Delay adding the listener to prevent immediate close from the same click/double-click
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen, onClose]);

  const handleReaction = async (emoji: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    await toggleReaction(emoji);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={pickerRef}
          initial={{ opacity: 0, scale: 0.8, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 10 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          className={`absolute bottom-full mb-2 ${
            isOwn ? 'right-0' : 'left-0'
          } bg-card/95 backdrop-blur-lg border border-border rounded-full px-2 py-1.5 shadow-xl z-50`}
          onClick={(e) => e.stopPropagation()}
        >
          <motion.div className="flex gap-1">
            {QUICK_REACTIONS.map((emoji, index) => (
              <motion.button
                key={emoji}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03, type: 'spring', stiffness: 500 }}
                whileHover={{ scale: 1.3 }}
                whileTap={{ scale: 0.9 }}
                onClick={(e) => handleReaction(emoji, e)}
                disabled={isToggling}
                className={`text-xl p-1.5 rounded-full transition-colors cursor-pointer touch-manipulation ${
                  hasUserReacted(emoji)
                    ? 'bg-primary/20'
                    : 'hover:bg-secondary active:bg-secondary'
                }`}
              >
                {emoji}
              </motion.button>
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
