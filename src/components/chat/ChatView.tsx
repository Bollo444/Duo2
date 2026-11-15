import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { supabase } from '@/integrations/supabase/client';
import { MessageBubble } from './MessageBubble';
import { ChatInput } from './ChatInput';
import { SystemNotification } from './SystemNotification';
import { DailyQuestionCard } from './DailyQuestionCard';
import { ExportDialog } from '@/components/export';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, ChevronDown, Phone, Video, MoreVertical, Download } from 'lucide-react';
import { TiltCard } from '@/components/ui/TiltCard';
import { Hero3D } from '@/components/ui/Hero3D';
import { motion, AnimatePresence } from 'framer-motion';
import { format, isToday, isYesterday, isSameDay } from 'date-fns';
import { ScheduledMessages } from '@/components/scheduling';
import { getTodaysQuestions, Question } from '@/components/questions/questionBank';
import { DailyQuestion } from '@/components/questions';
import { formatLastSeen, usePartnerStatus } from '@/hooks/usePartnerStatus';
import { useSyncSetting } from '@/hooks/useSyncSetting';
import { useSocket } from '@/hooks/useSocket';
import { PopMeter } from './PopMeter';
import { toast } from 'sonner';
import { Sparkles } from 'lucide-react';

interface DailyQuestionData {
  id: string;
  question_id: number;
  question_text: string;
  user1_answer: string | null;
  user2_answer: string | null;
  user1_answered_at: string | null;
  user2_answered_at: string | null;
}

interface Message {
  id: string;
  couple_id: string;
  sender_id: string;
  content: string | null;
  message_type: string;
  file_url: string | null;
  file_name: string | null;
  gif_url: string | null;
  reactions: string[];
  is_read: boolean;
  is_starred: boolean;
  private: boolean;
  created_at: string;
}

interface GroupedMessages {
  date: Date;
  messages: Message[];
}

// Typing indicator component
function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      className="flex items-center gap-2 px-4 py-2"
    >
      <div className="bg-secondary rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="w-2 h-2 bg-muted-foreground/60 rounded-full"
            animate={{ y: [0, -6, 0] }}
            transition={{
              duration: 0.6,
              repeat: Infinity,
              delay: i * 0.15,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>
    </motion.div>
  );
}

// Recording indicator component - different animation for audio recording
function RecordingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      className="flex items-center gap-2 px-4 py-2"
    >
      <div className="bg-secondary rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2">
        {/* Microphone icon with pulse */}
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            opacity: [1, 0.7, 1]
          }}
          transition={{
            duration: 1.5,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="relative"
        >
          <div className="w-3 h-3 bg-red-500 rounded-full" />
          <motion.div
            className="absolute inset-0 w-3 h-3 bg-red-500 rounded-full"
            animate={{ scale: [1, 2], opacity: [0.6, 0] }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: 'easeOut',
            }}
          />
        </motion.div>
        {/* Audio wave bars */}
        <div className="flex items-center gap-0.5 h-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.span
              key={i}
              className="w-1 bg-primary/70 rounded-full"
              animate={{
                height: ['8px', '16px', '8px', '20px', '10px'],
              }}
              transition={{
                duration: 0.8,
                repeat: Infinity,
                delay: i * 0.1,
                ease: 'easeInOut',
              }}
            />
          ))}
        </div>
        <span className="text-xs text-muted-foreground ml-1">recording audio...</span>
      </div>
    </motion.div>
  );
}

// Date separator component
function DateSeparator({ date }: { date: Date }) {
  const getDateLabel = () => {
    if (isToday(date)) return 'Today';
    if (isYesterday(date)) return 'Yesterday';
    return format(date, 'MMMM d, yyyy');
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex justify-center my-4"
    >
      <span className="bg-black/20 dark:bg-white/10 backdrop-blur-sm text-foreground/80 text-xs font-medium px-3 py-1.5 rounded-full shadow-sm">
        {getDateLabel()}
      </span>
    </motion.div>
  );
}

// Online status pulse animation
function OnlineStatus({ isOnline }: { isOnline: boolean }) {
  if (!isOnline) return null;

  return (
    <span className="relative flex h-2.5 w-2.5">
      <motion.span
        className="absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"
        animate={{ scale: [1, 1.5, 1], opacity: [0.75, 0, 0.75] }}
        transition={{ duration: 2, repeat: Infinity }}
      />
      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500" />
    </span>
  );
}

export function ChatView() {
  const { couple, profile, partner } = useAuth();
  const { theme, isDark } = useTheme();
  const { socket, isConnected } = useSocket();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [selectedQuestionIndex, setSelectedQuestionIndex] = useState(0);
  const [dailyQuestionsData, setDailyQuestionsData] = useState<DailyQuestionData[]>([]);
  const [todaysQuestions, setTodaysQuestions] = useState<Question[]>([]);
  const [showDailyQuestionModal, setShowDailyQuestionModal] = useState(false);
  const { isPartnerTyping, isPartnerRecording, isPartnerOnline, lastSeenAt } = usePartnerStatus();
  const { syncEnabled } = useSyncSetting();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Determine if current user is user1 or user2
  const isUser1 = couple?.user1_id === profile?.user_id;

  // Group messages by date with strict ID deduplication
  const groupedMessages = useMemo((): GroupedMessages[] => {
    const groups: GroupedMessages[] = [];
    let currentGroup: GroupedMessages | null = null;

    // Deduplicate messages by ID to prevent duplicate renders from concurrent sockets/listeners
    const uniqueMessagesMap = new Map<string, Message>();
    messages.forEach((msg) => {
      if (msg && msg.id) {
        uniqueMessagesMap.set(msg.id, msg);
      }
    });
    const uniqueMessages = Array.from(uniqueMessagesMap.values());

    uniqueMessages.forEach((message) => {
      const messageDate = new Date(message.created_at);

      if (!currentGroup || !isSameDay(currentGroup.date, messageDate)) {
        currentGroup = { date: messageDate, messages: [message] };
        groups.push(currentGroup);
      } else {
        currentGroup.messages.push(message);
      }
    });

    // Ensure today's group exists for daily questions even if no messages today
    const today = new Date();
    const hasTodayGroup = groups.some(g => isToday(g.date));
    if (!hasTodayGroup) {
      groups.push({ date: today, messages: [] });
    }

    return groups;
  }, [messages]);

  const scrollToBottom = (smooth = true) => {
    messagesEndRef.current?.scrollIntoView({
      behavior: smooth ? 'smooth' : 'auto'
    });
  };

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 200;
    setShowScrollButton(!isNearBottom);
  };

  useEffect(() => {
    if (!couple) {
      setLoading(false);
      return;
    }

    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('couple_id', couple.id)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Error fetching messages:', error);
      } else {
        setMessages(data as Message[]);
      }
      setLoading(false);
    };

    fetchMessages();

    // Subscribe to new messages ONLY if background real-time sync is enabled
    if (!syncEnabled) return;

    const channel = supabase
      .channel('messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          const newMessage = payload.new as Message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMessage.id)) return prev;
            return [...prev, newMessage];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === payload.new.id ? (payload.new as Message) : msg
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [couple, syncEnabled]);

  // Load and subscribe to daily question data for all 3 questions
  useEffect(() => {
    if (!couple) return;

    const loadDailyQuestions = async () => {
      const questions = getTodaysQuestions(couple.id);
      setTodaysQuestions(questions);

      if (questions.length === 0) return;

      const questionIds = questions.map(q => q.id);
      const { data } = await supabase
        .from('daily_questions')
        .select('*')
        .eq('couple_id', couple.id)
        .in('question_id', questionIds);

      if (data) {
        setDailyQuestionsData(data);
      }
    };

    loadDailyQuestions();

    // Subscribe to updates
    const channel = supabase
      .channel('daily-question-card')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'daily_questions',
          filter: `couple_id=eq.${couple.id}`,
        },
        () => {
          loadDailyQuestions();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [couple]);

  // Mark messages as read
  useEffect(() => {
    if (!profile || !couple || messages.length === 0) return;

    const unreadMessages = messages.filter(
      (msg) => msg.sender_id !== profile.user_id && !msg.is_read
    );

    if (unreadMessages.length > 0) {
      supabase
        .from('messages')
        .update({ is_read: true })
        .in('id', unreadMessages.map((m) => m.id))
        .then();
    }
  }, [messages, profile, couple]);

  // Socket listener for AI events
  useEffect(() => {
    if (!socket) return;

    socket.on('ai-complete', (data: { type: string; result: { summary: string; highlights: string[] } }) => {
      if (data.type === 'memory-summary') {
        toast.success(data.result.summary, {
          description: `Highlights: ${data.result.highlights.join(', ')}`,
          duration: 5000,
        });
      }
    });

    return () => {
      socket.off('ai-complete');
    };
  }, [socket]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gradient-to-b from-background to-secondary/20">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
        >
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </motion.div>
      </div>
    );
  }

  if (!couple || !partner) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gradient-to-b from-background to-secondary/20 p-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-md"
        >
          <div className="text-6xl mb-4">💑</div>
          <h2 className="text-2xl font-bold mb-2">Not Paired Yet</h2>
          <p className="text-muted-foreground mb-6">
            You need to pair with your partner before you can start chatting.
          </p>
          <Button
            onClick={() => window.location.href = '/'}
            className="gradient-romantic"
          >
            Go to Home
          </Button>
        </motion.div>
      </div>
    );
  }

  const partnerInitials = partner?.display_name?.[0] || partner?.username?.[0] || '💕';

  const handleRequestSummary = () => {
    if (!socket || !isConnected || !couple) {
      toast.error('Not connected to the secure AI server');
      return;
    }

    socket.emit('ai-memory-summary', couple.id);
    toast.info('AI is analyzing your memories... ✨');
  };

  // Compute background style for chat area
  const chatBackgroundStyle = theme.backgroundColor.startsWith('#')
    ? { backgroundColor: theme.backgroundColor }
    : {};

  return (
    <div
      className="flex flex-col h-full"
      style={chatBackgroundStyle}
    >
      {/* Sleek Chat Header */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-border/40 bg-background/60 backdrop-blur-md flex items-center justify-between z-10 shadow-sm">
        <div className="flex items-center gap-2.5">
          {/* 3D tilt-on-hover partner avatar with a subtle glow ring */}
          <TiltCard
            maxTilt={8}
            glare={false}
            wrapperClassName="perspective-1200 w-fit"
            className="rounded-full transition-shadow duration-300 hover:shadow-glow"
          >
            <Avatar className="h-9 w-9 ring-2 ring-primary/10">
              <AvatarImage src={partner?.avatar_url || ''} />
              <AvatarFallback className="bg-primary/5 text-primary text-sm font-semibold">
                {partnerInitials}
              </AvatarFallback>
            </Avatar>
          </TiltCard>
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight text-foreground">
              {partner?.display_name || partner?.username || 'Partner'}
            </span>
            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPartnerOnline ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40'
                }`}
              />
              {isPartnerOnline
                ? 'online'
                : lastSeenAt
                  ? `last seen ${formatLastSeen(lastSeenAt)}`
                  : 'offline'}
              {!isConnected && (
                <span className="ml-1 text-amber-500" title="Your connection dropped — reconnecting">
                  • reconnecting
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2">
          {isConnected && (
            <Button
              onClick={handleRequestSummary}
              size="sm"
              variant="ghost"
              className="h-8 rounded-full border border-primary/10 bg-primary/5 hover:bg-primary/10 gap-1.5 text-xs text-primary font-medium px-3"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Insights</span>
            </Button>
          )}

          <Button
            onClick={() => setShowExportDialog(true)}
            size="sm"
            variant="ghost"
            className="h-8 rounded-full border border-border/50 bg-background/50 hover:bg-muted gap-1.5 text-xs text-foreground font-medium px-3"
            title="Export Conversation"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Chat</span>
          </Button>
        </div>
      </div>

      {/* Real-time Pop Meter for Popped Emojis */}
      <PopMeter />

      {/* Chat Background Pattern - Scrollable middle section */}
      <div
        className="flex-1 min-h-0 overflow-y-auto relative"
        ref={scrollContainerRef}
        onScroll={handleScroll}
        style={{
          backgroundImage: couple?.chat_background_url
            ? `linear-gradient(rgba(var(--background-rgb, 255, 255, 255), 0.85), rgba(var(--background-rgb, 255, 255, 255), 0.85)), url(${couple.chat_background_url})`
            : `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%239C92AC' fill-opacity='0.03'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
          backgroundSize: couple?.chat_background_url ? 'cover' : undefined,
          backgroundPosition: couple?.chat_background_url ? 'center' : undefined,
          backgroundAttachment: couple?.chat_background_url ? 'fixed' : undefined,
        }}
      >
        {/* Messages Container */}
        <div
          className="px-4 pt-4 pb-8 scroll-smooth"
        >
          <AnimatePresence mode="popLayout">
            {messages.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="flex flex-col items-center justify-center h-full text-center"
              >
                {/* Show daily questions even with no messages */}
                <DateSeparator date={new Date()} />
                {todaysQuestions.map((question, qIndex) => {
                  const qData = dailyQuestionsData.find(d => d.question_id === question.id);
                  const myAnswer = isUser1 ? qData?.user1_answer : qData?.user2_answer;
                  const partnerAnswer = isUser1 ? qData?.user2_answer : qData?.user1_answer;
                  const bothAnswered = myAnswer && partnerAnswer;

                  return (
                    <div key={question.id} className="w-full">
                      {partnerAnswer && !bothAnswered && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="flex justify-center my-2"
                        >
                          <button
                            onClick={() => {
                              setSelectedQuestionIndex(qIndex);
                              setShowDailyQuestionModal(true);
                            }}
                            className="text-xs text-muted-foreground/50 italic hover:text-muted-foreground/80 transition-colors"
                          >
                            {partner?.display_name || partner?.username || 'Partner'} answered Q{qIndex + 1} 💭
                          </button>
                        </motion.div>
                      )}

                      {myAnswer && !partnerAnswer && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="flex justify-center my-2"
                        >
                          <span className="text-xs text-muted-foreground/50 italic">
                            You answered Q{qIndex + 1} • waiting for {partner?.display_name || 'partner'}...
                          </span>
                        </motion.div>
                      )}

                      {/* Show unanswered question prompt */}
                      {!myAnswer && !partnerAnswer && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="flex justify-center my-2"
                        >
                          <button
                            onClick={() => {
                              setSelectedQuestionIndex(qIndex);
                              setShowDailyQuestionModal(true);
                            }}
                            className="text-xs text-primary/60 hover:text-primary transition-colors flex items-center gap-1"
                          >
                            <span className="text-base">✨</span> Today's Q{qIndex + 1} is waiting for you!
                          </button>
                        </motion.div>
                      )}

                      {bothAnswered && (
                        <DailyQuestionCard
                          questionNumber={qIndex + 1}
                          question={question.text}
                          userAnswer={myAnswer}
                          partnerAnswer={partnerAnswer}
                          userName={profile?.display_name || 'You'}
                          partnerName={partner?.display_name || partner?.username || 'Partner'}
                          onOpen={() => {
                            setSelectedQuestionIndex(qIndex);
                            setShowDailyQuestionModal(true);
                          }}
                        />
                      )}
                    </div>
                  );
                })}

                <Hero3D compact className="mt-8 mb-4" />
                <h3 className="font-elegant text-xl text-foreground mb-2">
                  Start Your Conversation
                </h3>
                <p className="text-muted-foreground max-w-sm">
                  Send your first message to {partner?.display_name || partner?.username || 'your partner'}
                </p>
              </motion.div>
            ) : (
              <>
                {groupedMessages.map((group) => {
                  // Check if this is today's messages group
                  const isTodayGroup = isToday(group.date);

                  return (
                    <div key={group.date.toISOString()}>
                      <DateSeparator date={group.date} />

                      {/* Show daily questions at the start of today's messages */}
                      {isTodayGroup && todaysQuestions.map((question, qIndex) => {
                        const qData = dailyQuestionsData.find(d => d.question_id === question.id);
                        const myAnswer = isUser1 ? qData?.user1_answer : qData?.user2_answer;
                        const partnerAnswer = isUser1 ? qData?.user2_answer : qData?.user1_answer;
                        const bothAnswered = myAnswer && partnerAnswer;

                        return (
                          <div key={question.id}>
                            {/* Show partner's answer notification if they answered first or alone */}
                            {partnerAnswer && !bothAnswered && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex justify-center my-2"
                              >
                                <button
                                  onClick={() => {
                                    setSelectedQuestionIndex(qIndex);
                                    setShowDailyQuestionModal(true);
                                  }}
                                  className="text-xs text-muted-foreground/50 italic hover:text-muted-foreground/80 transition-colors"
                                >
                                  {partner?.display_name || partner?.username || 'Partner'} answered Q{qIndex + 1} 💭
                                </button>
                              </motion.div>
                            )}

                            {/* Show your answer notification if you answered but partner hasn't */}
                            {myAnswer && !partnerAnswer && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex justify-center my-2"
                              >
                                <span className="text-xs text-muted-foreground/50 italic">
                                  You answered Q{qIndex + 1} • waiting for {partner?.display_name || 'partner'}...
                                </span>
                              </motion.div>
                            )}

                            {/* Show unanswered question prompt */}
                            {!myAnswer && !partnerAnswer && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex justify-center my-2"
                              >
                                <button
                                  onClick={() => {
                                    setSelectedQuestionIndex(qIndex);
                                    setShowDailyQuestionModal(true);
                                  }}
                                  className="text-xs text-primary/60 hover:text-primary transition-colors flex items-center gap-1"
                                >
                                  <span className="text-base">✨</span> Today's Q{qIndex + 1} is waiting for you!
                                </button>
                              </motion.div>
                            )}

                            {/* Show full card when both have answered */}
                            {bothAnswered && (
                              <DailyQuestionCard
                                questionNumber={qIndex + 1}
                                question={question.text}
                                userAnswer={myAnswer}
                                partnerAnswer={partnerAnswer}
                                userName={profile?.display_name || 'You'}
                                partnerName={partner?.display_name || partner?.username || 'Partner'}
                                onOpen={() => {
                                  setSelectedQuestionIndex(qIndex);
                                  setShowDailyQuestionModal(true);
                                }}
                              />
                            )}
                          </div>
                        );
                      })}

                      {group.messages.map((message, messageIndex) => (
                        <div key={message.id} className="mb-5">
                          <MessageBubble
                            message={message}
                            isOwn={message.sender_id === profile?.user_id}
                            showAvatar={
                              message.sender_id !== profile?.user_id &&
                              (messageIndex === group.messages.length - 1 ||
                                group.messages[messageIndex + 1]?.sender_id === profile?.user_id)
                            }
                            partnerAvatar={partner?.avatar_url}
                            partnerInitials={partnerInitials}
                          />
                        </div>
                      ))}
                    </div>
                  );
                })}

                {/* Typing/Recording Indicator */}
                <AnimatePresence mode="wait">
                  {isPartnerRecording && <RecordingIndicator key="recording" />}
                  {isPartnerTyping && !isPartnerRecording && <TypingIndicator key="typing" />}
                </AnimatePresence>
              </>
            )}
          </AnimatePresence>
          <div ref={messagesEndRef} className="h-1" />
        </div>

        {/* Scroll to Bottom Button - Always visible */}
        <motion.div
          animate={{
            opacity: showScrollButton ? 1 : 0.5,
            scale: showScrollButton ? 1 : 0.85
          }}
          transition={{ duration: 0.2 }}
          className="absolute bottom-4 right-4 z-10"
        >
          <Button
            onClick={() => scrollToBottom()}
            size="icon"
            className={`rounded-full shadow-lg border border-border/50 h-10 w-10 transition-colors duration-200 ${showScrollButton
              ? 'bg-primary hover:bg-primary/90 text-primary-foreground'
              : 'bg-background/90 hover:bg-primary hover:text-primary-foreground text-muted-foreground'
              }`}
          >
            <ChevronDown className="h-5 w-5" />
          </Button>
        </motion.div>
      </div>

      {/* Input */}
      <ChatInput />

      {/* Daily Question Modal */}
      <DailyQuestion
        isOpen={showDailyQuestionModal}
        onClose={() => setShowDailyQuestionModal(false)}
      />

      {/* Export Dialog */}
      <ExportDialog
        isOpen={showExportDialog}
        onClose={() => setShowExportDialog(false)}
      />
    </div>
  );
}
