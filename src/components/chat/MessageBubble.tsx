import { useState, useCallback, useRef, useEffect } from 'react';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Heart, Download, FileText, Check, CheckCheck, X, Star, Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ReactionPicker, ReactionDisplay } from '@/components/reactions';
import { useTheme } from '@/hooks/useTheme';
import { useAppLock } from '@/hooks/useAppLock';
import { toast } from 'sonner';
import { decryptMessage } from '@/lib/crypto';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import { TiltCard } from '@/components/ui/TiltCard';
import { SafeImage } from '@/components/ui/SafeImage';

interface Message {
  id: string;
  couple_id: string;
  sender_id: string;
  content: string | null;
  message_type: string;
  file_url: string | null;
  file_name: string | null;
  gif_url?: string | null;
  reactions: string[];
  is_read: boolean;
  is_starred?: boolean;
  private?: boolean;
  created_at: string;
}

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  showAvatar?: boolean;
  partnerAvatar?: string | null;
  partnerInitials?: string;
}

const EMOJI_REACTIONS = ['❤️', '😂', '😢', '😮', '🔥', '👍'];

// Animation variants
const messageVariants = {
  initial: (isOwn: boolean) => ({
    opacity: 0,
    y: 20,
    x: isOwn ? 20 : -20,
    scale: 0.95,
  }),
  animate: {
    opacity: 1,
    y: 0,
    x: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 400,
      damping: 25,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.9,
    transition: { duration: 0.2 },
  },
};

const reactionPickerVariants = {
  initial: { opacity: 0, scale: 0.8, y: 10 },
  animate: { 
    opacity: 1, 
    scale: 1, 
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 500,
      damping: 30,
    },
  },
  exit: { 
    opacity: 0, 
    scale: 0.8, 
    y: 10,
    transition: { duration: 0.15 },
  },
};

const nudgeVariants = {
  animate: {
    x: [0, -10, 10, -10, 10, -5, 5, 0],
    transition: {
      duration: 0.6,
      ease: 'easeInOut',
    },
  },
};

const imageModalVariants = {
  initial: { opacity: 0, scale: 0.8 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.8 },
};

export function MessageBubble({ 
  message, 
  isOwn, 
  showAvatar = false,
  partnerAvatar,
  partnerInitials = '💕',
}: MessageBubbleProps) {
  const { theme } = useTheme();
  const { isAppLockOn, unlockWithPin, unlockWithBiometric } = useAppLock();
  const [showReactions, setShowReactions] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isBlurred, setIsBlurred] = useState(message.private === true);
  const [isStarred, setIsStarred] = useState(message.is_starred === true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [decryptedContent, setDecryptedContent] = useState<string | null>(
    message.content?.startsWith('e2ee:') ? null : message.content
  );
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Decrypt message content
  useEffect(() => {
    if (message.content?.startsWith('e2ee:')) {
      decryptMessage(message.content, message.couple_id).then(setDecryptedContent);
    } else {
      setDecryptedContent(message.content);
    }
  }, [message.content, message.message_type, message.couple_id]);

  // Toggle blur for spicy messages
  const toggleBlur = useCallback(async () => {
    if (message.private) {
      if (isBlurred) {
        // If app lock is on, we need to verify identity before unblurring
        if (isAppLockOn) {
          setIsVerifying(true);
          try {
            // Try biometric first, fallback to PIN if needed
            // For now, we'll try biometric which usually prompts system UI
            const success = await unlockWithBiometric();
            
            if (success) {
              setIsBlurred(false);
              // Re-blur after 10 seconds for privacy
              setTimeout(() => setIsBlurred(true), 10000);
            } else {
              // If biometric fails, we could show a PIN modal, but for now 
              // we'll just show a toast. In a real vibe-code scenario, 
              // we'd trigger a PIN input overlay here.
              toast.error('Identity verification required');
            }
          } catch (e) {
            console.error('Verification error:', e);
          } finally {
            setIsVerifying(false);
          }
        } else {
          // No app lock, just toggle
          setIsBlurred(false);
          setTimeout(() => setIsBlurred(true), 5000);
        }
      } else {
        setIsBlurred(true);
      }
    }
  }, [message.private, isBlurred, isAppLockOn, unlockWithBiometric]);

  // Toggle star for Memory Jar
  const toggleStar = useCallback(async () => {
    const newStarred = !isStarred;
    setIsStarred(newStarred);
    
    // Use RPC function instead of direct update to handle permissions correctly
    // This allows starring partner's messages even with RLS restrictions
    const { error } = await supabase.rpc('toggle_message_star', {
      message_id: message.id
    });

    if (error) {
      console.error('Error toggling star:', error);
      setIsStarred(!newStarred); // Revert on error
      toast.error('Failed to update Memory Jar');
    } else {
      toast.success(newStarred ? 'Saved to Memory Jar ⭐' : 'Removed from Memory Jar');
    }
  }, [isStarred, message.id]);

  const toggleReaction = useCallback(async (emoji: string) => {
    const currentReactions = message.reactions || [];
    let newReactions: string[];

    if (currentReactions.includes(emoji)) {
      newReactions = currentReactions.filter((r) => r !== emoji);
    } else {
      newReactions = [...currentReactions, emoji];
    }

    await supabase
      .from('messages')
      .update({ reactions: newReactions })
      .eq('id', message.id);

    setShowReactions(false);
  }, [message.id, message.reactions]);

  // Double-click/double-tap logic
  const lastTapRef = useRef(0);
  
  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    // Clear long press if any
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    // Double tap logic
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;
    
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      // It's a double tap!
      e.stopPropagation();
      e.preventDefault();
      setShowReactions(true);
    }
    
    lastTapRef.current = now;
  }, []);

  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowReactions(true);
  }, []);

  const handleTouchStart = useCallback(() => {
    // No-op for now, long press removed if we want pure double tap,
    // or we can keep it for accessibility. User asked for "double press" (tap).
    // Let's keep long press as fallback but prioritize double tap in touchEnd.
  }, []);

  // Read receipt component
  const ReadReceipt = () => {
    if (!isOwn) return null;
    
    return (
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        className="ml-1 inline-flex"
      >
        {message.is_read ? (
          <CheckCheck className="h-3.5 w-3.5 text-blue-400" />
        ) : (
          <Check className="h-3.5 w-3.5 text-primary-foreground/50" />
        )}
      </motion.span>
    );
  };

  const renderContent = () => {
    switch (message.message_type) {
      case 'image':
        return (
          <motion.div
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <SafeImage
              src={message.gif_url || message.file_url || ''}
              alt="Shared image"
              referrerPolicy="no-referrer"
              className="rounded-lg max-w-xs cursor-pointer hover:opacity-90 transition-opacity"
              onClick={() => setImagePreview(message.gif_url || message.file_url)}
            />
          </motion.div>
        );
      case 'video':
        return (
          <video
            src={message.file_url || ''}
            controls
            className="rounded-lg max-w-xs"
          />
        );
      case 'file':
        return (
          <motion.a
            href={message.file_url || ''}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 p-3 bg-white/10 dark:bg-black/10 rounded-lg hover:bg-white/20 dark:hover:bg-black/20 transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <FileText className="h-5 w-5" />
            <span className="text-sm truncate max-w-[200px]">
              {message.file_name || 'File'}
            </span>
            <Download className="h-4 w-4 opacity-60" />
          </motion.a>
        );
      case 'voice':
        return (
          <VoiceMessagePlayer
            fileUrl={message.file_url || ''}
            isOwn={isOwn}
            transcript={decryptedContent}
          />
        );
      case 'nudge':
        return (
          <motion.div
            variants={nudgeVariants}
            animate="animate"
            className="flex items-center gap-2"
          >
            <motion.div
              animate={{ 
                scale: [1, 1.3, 1],
              }}
              transition={{
                duration: 0.5,
                repeat: 2,
              }}
            >
              <Heart className="h-5 w-5 fill-current text-red-500" />
            </motion.div>
            <span className="italic">sent a nudge 💕</span>
          </motion.div>
        );
      case 'gif':
        return (
          <motion.div
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setImagePreview(message.gif_url || message.file_url || null)}
            className="cursor-pointer"
          >
            <SafeImage
              src={message.gif_url || message.file_url || ''}
              alt="GIF"
              referrerPolicy="no-referrer"
              className="rounded-lg max-w-xs hover:opacity-90 transition-opacity"
            />
          </motion.div>
        );
      default:
        return (
          <div className="min-h-[1.25rem]">
            {decryptedContent === null ? (
              <div className="flex items-center gap-2 text-white/50 italic text-xs animate-pulse">
                <Lock className="h-3 w-3" /> decrypting...
              </div>
            ) : (
              <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {decryptedContent}
              </p>
            )}
          </div>
        );
    }
  };

  return (
    <>
      <motion.div
        layout
        custom={isOwn}
        variants={messageVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className={`flex items-end gap-2 mb-1 ${isOwn ? 'justify-end' : 'justify-start'} select-none`}
        onDoubleClick={handleDoubleClick}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {/* Partner Avatar */}
        {!isOwn && (
          <div className="w-8 flex-shrink-0">
            {showAvatar && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                {/* 3D tilt-on-hover partner avatar with a subtle glow ring */}
                <TiltCard
                  maxTilt={12}
                  glare={false}
                  wrapperClassName="perspective-1200 w-fit"
                  className="rounded-full transition-shadow duration-300 hover:shadow-glow"
                >
                  <Avatar className="h-8 w-8 ring-2 ring-white/15">
                    <AvatarImage src={partnerAvatar || ''} />
                    <AvatarFallback className="bg-gradient-to-br from-primary/80 to-pink-500 text-white text-xs">
                      {partnerInitials}
                    </AvatarFallback>
                  </Avatar>
                </TiltCard>
              </motion.div>
            )}
          </div>
        )}

        <div className="relative max-w-[75%] min-w-0">
          {/* Message Bubble with Telegram-style tail — 3D tilt-on-hover with a subtle glow */}
          <TiltCard
            maxTilt={5}
            glare={false}
            wrapperClassName="perspective-1200 w-fit"
            className={`transition-shadow duration-300 hover:shadow-glow ${
              isOwn ? 'rounded-2xl rounded-br-sm' : 'rounded-2xl rounded-bl-sm'
            }`}
          >
          <motion.div
            className={`relative px-3 py-2 ${
              isOwn
                ? 'text-white rounded-2xl rounded-br-sm'
                : 'text-white rounded-2xl rounded-bl-sm'
            }`}
            style={{
              backgroundColor: isOwn ? theme.chatBubbleUser : theme.chatBubblePartner,
            }}
            whileTap={{ scale: 0.98 }}
            animate={isSending ? { scale: [1, 0.98, 1] } : {}}
            onClick={message.private ? toggleBlur : undefined}
          >
            {/* Spicy/Private indicator */}
            {message.private && (
              <div className="absolute -top-2 -right-2 z-10">
                <span className="text-sm" title="Spicy message">😈</span>
              </div>
            )}

            {/* Blur overlay for spicy messages - covers all content types */}
            {message.private && isBlurred && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 z-20 flex flex-col items-center justify-center backdrop-blur-2xl bg-black/50 rounded-2xl cursor-pointer overflow-hidden"
                style={{ minHeight: '60px' }}
              >
                <span className="text-3xl mb-1">😈</span>
                <span className="text-xs text-white/80 font-medium">Tap to reveal</span>
              </motion.div>
            )}

            {/* Bubble tail SVG */}
            <svg
              className={`absolute bottom-0 w-3 h-3 ${
                isOwn 
                  ? '-right-1.5' 
                  : '-left-1.5'
              }`}
              style={{
                color: isOwn ? theme.chatBubbleUser : theme.chatBubblePartner,
              }}
              viewBox="0 0 10 10"
              fill="currentColor"
            >
              {isOwn ? (
                <path d="M0 10 L10 10 L10 0 Q5 5 0 10" />
              ) : (
                <path d="M10 10 L0 10 L0 0 Q5 5 10 10" />
              )}
            </svg>

            {renderContent()}
            
            {/* Time, Star, and Read Receipt */}
            <div
              className={`flex items-center justify-end gap-1 mt-1 ${
                isOwn ? 'text-white/70' : 'text-white/70'
              }`}
            >
              {/* Star button for Memory Jar */}
              <motion.button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleStar();
                }}
                className="opacity-60 hover:opacity-100 transition-opacity"
                whileHover={{ scale: 1.2 }}
                whileTap={{ scale: 0.9 }}
              >
                <Star 
                  className={`h-3 w-3 ${isStarred ? 'fill-yellow-400 text-yellow-400' : ''}`} 
                />
              </motion.button>
              <span className="text-[11px]">
                {format(new Date(message.created_at), 'HH:mm')}
              </span>
              <ReadReceipt />
            </div>
          </motion.div>
          </TiltCard>

          {/* Reactions Display - Using new database-backed system */}
          <ReactionDisplay messageId={message.id} isOwn={isOwn} />

          {/* Reaction Picker - Using new database-backed system */}
          <ReactionPicker
            messageId={message.id}
            isOwn={isOwn}
            isOpen={showReactions}
            onClose={() => setShowReactions(false)}
          />
        </div>
      </motion.div>

      {/* Image Preview Modal */}
      <AnimatePresence>
        {imagePreview && (
          <motion.div
            variants={imageModalVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
            onClick={() => setImagePreview(null)}
          >
            <motion.button
              className="absolute top-4 right-4 text-white/80 hover:text-white"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setImagePreview(null)}
            >
              <X className="h-8 w-8" />
            </motion.button>
            <motion.img
              src={imagePreview}
              alt="Preview"
              className="max-w-full max-h-full object-contain rounded-lg"
              layoutId={`image-${message.id}`}
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
