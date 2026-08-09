import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { playLocalEmojiPopSound, triggerResetHaptic } from '@/lib/notifications';
import { globalSocket } from '@/integrations/supabase/client';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Crown, Sparkles, Trophy, RotateCcw, Flame, Heart, Zap } from 'lucide-react';
import { toast } from 'sonner';

interface PopCounts {
  [userId: string]: number;
}

export function PopMeter() {
  const { couple, profile, partner } = useAuth();
  const [myPops, setMyPops] = useState<number>(0);
  const [partnerPops, setPartnerPops] = useState<number>(0);
  const [lastPopNotice, setLastPopNotice] = useState<{
    name: string;
    emoji: string;
    isMe: boolean;
    id: number;
  } | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [popBump, setPopBump] = useState<'me' | 'partner' | null>(null);

  const coupleId = couple?.id;
  const myUserId = profile?.user_id;
  const partnerUserId = partner?.user_id;

  const partnerName = partner?.display_name || partner?.username || 'Partner';
  const partnerInitials = partnerName.substring(0, 2).toUpperCase();
  const myName = profile?.display_name || profile?.username || 'You';
  const myInitials = myName.substring(0, 2).toUpperCase();

  // Load initial counts from localStorage
  useEffect(() => {
    if (!coupleId) return;
    const storageKey = `pop_counts_${coupleId}`;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const counts: PopCounts = JSON.parse(saved);
        if (myUserId) setMyPops(counts[myUserId] || 0);
        if (partnerUserId) setPartnerPops(counts[partnerUserId] || 0);
      }
    } catch (e) {
      console.warn('Failed to parse pop counts from storage', e);
    }
  }, [coupleId, myUserId, partnerUserId]);

  // Ensure socket is joined to the couple room for real-time sync
  useEffect(() => {
    if (!coupleId) return;

    // Join room immediately
    globalSocket.emit('join-room', coupleId);

    // Re-join on socket connection/reconnection
    const handleConnect = () => {
      globalSocket.emit('join-room', coupleId);
    };

    globalSocket.on('connect', handleConnect);
    return () => {
      globalSocket.off('connect', handleConnect);
    };
  }, [coupleId]);

  // Helper to persist and sync counts
  const saveAndSyncPops = useCallback((
    newMyPops: number, 
    emoji?: string, 
    xRatio?: number, 
    yRatio?: number, 
    x?: number, 
    y?: number
  ) => {
    if (!coupleId || !myUserId) return;
    const storageKey = `pop_counts_${coupleId}`;
    
    // 1. Get existing counts
    let currentCounts: PopCounts = {};
    try {
      currentCounts = JSON.parse(localStorage.getItem(storageKey) || '{}');
    } catch {
      currentCounts = {};
    }

    currentCounts[myUserId] = newMyPops;
    localStorage.setItem(storageKey, JSON.stringify(currentCounts));

    // 2. Emit socket event to room for real-time sync with partner
    globalSocket.emit('emoji-pop', {
      coupleId,
      userId: myUserId,
      userPops: newMyPops,
      emoji: emoji || '💖',
      xRatio,
      yRatio,
      x,
      y,
    });
  }, [coupleId, myUserId]);

  // Handle local emoji popping (from FloatingHearts or direct tap on meter)
  const handleLocalPop = useCallback((
    emoji: string = '💖', 
    xRatio?: number, 
    yRatio?: number, 
    x?: number, 
    y?: number
  ) => {
    playLocalEmojiPopSound(emoji);
    setMyPops((prev) => {
      const updated = prev + 1;
      saveAndSyncPops(updated, emoji, xRatio, yRatio, x, y);
      return updated;
    });

    setPopBump('me');
    setTimeout(() => setPopBump(null), 300);

    setLastPopNotice({
      name: 'You',
      emoji,
      isMe: true,
      id: Date.now(),
    });
  }, [saveAndSyncPops]);

  // Listen for local float emoji pops
  useEffect(() => {
    const onCustomPop = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const poppedEmoji = detail?.emoji || '💖';
      handleLocalPop(poppedEmoji, detail?.xRatio, detail?.yRatio, detail?.x, detail?.y);
    };

    window.addEventListener('emoji-popped', onCustomPop);
    return () => {
      window.removeEventListener('emoji-popped', onCustomPop);
    };
  }, [handleLocalPop]);

  // Listen for socket events from partner
  useEffect(() => {
    if (!coupleId || !partnerUserId) return;

    const handleRemotePop = (data: {
      coupleId: string;
      userId: string;
      userPops: number;
      emoji?: string;
      xRatio?: number;
      yRatio?: number;
      x?: number;
      y?: number;
    }) => {
      if (data.coupleId === coupleId && data.userId === partnerUserId) {
        setPartnerPops(data.userPops);

        // Save partner pops locally
        const storageKey = `pop_counts_${coupleId}`;
        try {
          const currentCounts: PopCounts = JSON.parse(localStorage.getItem(storageKey) || '{}');
          currentCounts[partnerUserId] = data.userPops;
          localStorage.setItem(storageKey, JSON.stringify(currentCounts));
        } catch (e) {
          console.warn('Error saving remote pop count', e);
        }

        setPopBump('partner');
        setTimeout(() => setPopBump(null), 300);

        setLastPopNotice({
          name: partnerName,
          emoji: data.emoji || '💖',
          isMe: false,
          id: Date.now(),
        });

        // Trigger visual partner pop animation on local screen
        window.dispatchEvent(new CustomEvent('partner-emoji-popped', {
          detail: {
            emoji: data.emoji || '💖',
            xRatio: data.xRatio,
            yRatio: data.yRatio,
            x: data.x,
            y: data.y,
            partnerName: partnerName,
          },
        }));
      }
    };

    const handleReset = (data: { coupleId: string; resetBy?: string }) => {
      if (data.coupleId === coupleId) {
        setMyPops(0);
        setPartnerPops(0);
        const storageKey = `pop_counts_${coupleId}`;
        try {
          localStorage.setItem(storageKey, JSON.stringify({}));
        } catch (e) {
          console.warn('Error clearing pop counts', e);
        }
        triggerResetHaptic();
        toast.info(`${partnerName} reset the Pop Meter! 🎈 Start a new popping race!`);
      }
    };

    globalSocket.on('emoji-pop', handleRemotePop);
    globalSocket.on('emoji-pop-reset', handleReset);

    return () => {
      globalSocket.off('emoji-pop', handleRemotePop);
      globalSocket.off('emoji-pop-reset', handleReset);
    };
  }, [coupleId, partnerUserId, partnerName]);

  // Reset scores
  const handleResetScores = () => {
    if (!coupleId) return;
    setMyPops(0);
    setPartnerPops(0);
    const storageKey = `pop_counts_${coupleId}`;
    try {
      localStorage.setItem(storageKey, JSON.stringify({}));
    } catch (e) {
      console.warn('Error clearing pop counts', e);
    }
    // Re-verify room join and emit real-time reset event to room
    globalSocket.emit('join-room', coupleId);
    globalSocket.emit('emoji-pop-reset', { coupleId, resetBy: myUserId });
    triggerResetHaptic();
    toast.success('Scores reset! Start a new popping race! 🚀');
  };

  const totalPops = myPops + partnerPops;
  const myPercentage = totalPops > 0 ? Math.round((myPops / totalPops) * 100) : 50;
  const partnerPercentage = totalPops > 0 ? 100 - myPercentage : 50;

  const isIWinning = myPops > partnerPops;
  const isPartnerWinning = partnerPops > myPops;
  const isTied = myPops === partnerPops;

  return (
    <div className="w-full bg-gradient-to-r from-pink-500/10 via-rose-500/5 to-purple-500/10 border-b border-border/50 px-3 py-2 backdrop-blur-md shadow-inner select-none transition-all">
      <div className="max-w-3xl mx-auto flex flex-col gap-1.5">
        {/* Top Header Row: Avatars, Counts, Leader Crown */}
        <div className="flex items-center justify-between text-xs font-semibold">
          {/* User Side */}
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="relative">
              <Avatar className="h-6 w-6 ring-2 ring-pink-500/40">
                <AvatarImage src={profile?.avatar_url || ''} />
                <AvatarFallback className="bg-pink-500/20 text-pink-600 dark:text-pink-300 text-[10px] font-bold">
                  {myInitials}
                </AvatarFallback>
              </Avatar>
              {isIWinning && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-2 -left-1 text-amber-500 drop-shadow-sm"
                  title="Leading!"
                >
                  <Crown className="h-3.5 w-3.5 fill-amber-400 text-amber-600" />
                </motion.div>
              )}
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-foreground truncate max-w-[80px]">You</span>
              <motion.span
                animate={popBump === 'me' ? { scale: [1, 1.4, 1] } : {}}
                className="font-bold text-pink-600 dark:text-pink-400 bg-pink-500/10 dark:bg-pink-500/20 px-1.5 py-0.5 rounded-full text-[11px]"
              >
                {myPops}
              </motion.span>
            </div>
          </div>

          {/* Center Status / Dynamic Pop Toast */}
          <div className="flex items-center gap-1.5 px-2">
            <AnimatePresence mode="wait">
              {lastPopNotice ? (
                <motion.div
                  key={lastPopNotice.id}
                  initial={{ opacity: 0, y: -8, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.9 }}
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm border ${
                    lastPopNotice.isMe
                      ? 'bg-pink-500/15 border-pink-500/30 text-pink-700 dark:text-pink-300'
                      : 'bg-purple-500/15 border-purple-500/30 text-purple-700 dark:text-purple-300 animate-pulse'
                  }`}
                >
                  <span>{lastPopNotice.isMe ? 'You popped' : `${lastPopNotice.name} popped`}</span>
                  <span className="text-xs">{lastPopNotice.emoji}</span>
                  <span>+1</span>
                </motion.div>
              ) : (
                <div className="flex items-center gap-1 text-[11px] text-muted-foreground font-medium">
                  {isTied ? (
                    <span className="flex items-center gap-1 text-rose-500 dark:text-rose-400">
                      <Heart className="h-3 w-3 fill-rose-500" /> Tied ({myPops})
                    </span>
                  ) : isIWinning ? (
                    <span className="flex items-center gap-1 text-pink-600 dark:text-pink-400 font-semibold">
                      <Flame className="h-3 w-3 fill-pink-500" /> You lead +{myPops - partnerPops}!
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-purple-600 dark:text-purple-400 font-semibold">
                      <Zap className="h-3 w-3 fill-purple-500" /> {partnerName} leads +{partnerPops - myPops}!
                    </span>
                  )}
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Partner Side */}
          <div className="flex items-center gap-1.5 min-w-0 justify-end">
            <div className="flex items-baseline gap-1">
              <motion.span
                animate={popBump === 'partner' ? { scale: [1, 1.4, 1] } : {}}
                className="font-bold text-purple-600 dark:text-purple-400 bg-purple-500/10 dark:bg-purple-500/20 px-1.5 py-0.5 rounded-full text-[11px]"
              >
                {partnerPops}
              </motion.span>
              <span className="text-foreground truncate max-w-[80px]">{partnerName}</span>
            </div>
            <div className="relative">
              <Avatar className="h-6 w-6 ring-2 ring-purple-500/40">
                <AvatarImage src={partner?.avatar_url || ''} />
                <AvatarFallback className="bg-purple-500/20 text-purple-600 dark:text-purple-300 text-[10px] font-bold">
                  {partnerInitials}
                </AvatarFallback>
              </Avatar>
              {isPartnerWinning && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-2 -right-1 text-amber-500 drop-shadow-sm"
                  title={`${partnerName} is leading!`}
                >
                  <Crown className="h-3.5 w-3.5 fill-amber-400 text-amber-600" />
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Meter Visual Bar */}
        <div className="relative flex items-center h-2.5 w-full bg-muted/60 rounded-full overflow-hidden border border-border/40 p-0.5 shadow-inner">
          {/* My percentage segment */}
          <motion.div
            className="h-full bg-gradient-to-r from-pink-500 to-rose-400 rounded-l-full relative"
            animate={{ width: `${myPercentage}%` }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          />
          
          {/* Partner percentage segment */}
          <motion.div
            className="h-full bg-gradient-to-r from-purple-400 to-indigo-500 rounded-r-full relative"
            animate={{ width: `${partnerPercentage}%` }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          />

          {/* Center Split Marker Icon */}
          <motion.div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background border border-border shadow-md rounded-full w-4 h-4 flex items-center justify-center text-[9px] z-10 pointer-events-none"
            style={{ left: `${myPercentage}%` }}
            animate={{ scale: popBump ? [1, 1.3, 1] : 1 }}
          >
            💥
          </motion.div>
        </div>

        {/* Quick Controls Row */}
        <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-0.5">
          <div className="flex items-center gap-1.5">
            <span>Tap floating emojis or quick pop:</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                const x = e.clientX || window.innerWidth / 2;
                const y = e.clientY || window.innerHeight / 2;
                const xRatio = window.innerWidth > 0 ? x / window.innerWidth : 0.5;
                const yRatio = window.innerHeight > 0 ? y / window.innerHeight : 0.5;
                handleLocalPop('🎈', xRatio, yRatio, x, y);
              }}
              className="h-5 px-2 rounded-full text-[10px] bg-pink-500/10 hover:bg-pink-500/20 text-pink-600 dark:text-pink-300 border-pink-300/40 gap-1 active:scale-95 transition-transform"
            >
              <span>Pop 🎈</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                const x = e.clientX || window.innerWidth / 2;
                const y = e.clientY || window.innerHeight / 2;
                const xRatio = window.innerWidth > 0 ? x / window.innerWidth : 0.5;
                const yRatio = window.innerHeight > 0 ? y / window.innerHeight : 0.5;
                handleLocalPop('💖', xRatio, yRatio, x, y);
              }}
              className="h-5 px-2 rounded-full text-[10px] bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 border-purple-300/40 gap-1 active:scale-95 transition-transform"
            >
              <span>Pop 💖</span>
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetScores}
              className="hover:text-foreground text-muted-foreground transition-colors flex items-center gap-0.5"
              title="Reset scores for a new round"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
