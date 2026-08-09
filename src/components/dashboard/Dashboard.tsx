import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { useMessageNotifications } from '@/hooks/useMessageNotifications';
import { supabase } from '@/integrations/supabase/client';
import { ChatView } from '@/components/chat/ChatView';
import { MediaGallery } from '@/components/gallery/MediaGallery';
import { LocationView } from '@/components/location/LocationView';
import { Settings } from '@/components/settings/Settings';
import { CalendarView } from '@/components/calendar';
import { CountdownWidget } from '@/components/widgets/CountdownWidget';
import { MoodIndicator } from '@/components/widgets/MoodIndicator';
import { NudgeButton } from '@/components/widgets/NudgeButton';
import { LiveClock } from '@/components/widgets/LiveClock';
import { MemoryJar } from '@/components/memories';
import { DailyQuestion } from '@/components/questions';
import { GamesHub } from '@/components/games/GamesHub';
import { LoveMomentsTracker } from '@/components/moments';
import { Button } from '@/components/ui/button';
import { MessageCircleQuestion, Star, ListTodo, Heart, LogOut, MessageCircle, Image, MapPin, Settings as SettingsIcon, Calendar as CalendarIcon, Gamepad2, Maximize2, Minimize2, HeartHandshake } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';

type View = 'chat' | 'moments' | 'games' | 'gallery' | 'calendar' | 'location' | 'settings';

// ─── Top bar icon definitions ────────────────────────────────────────
const TOP_ICONS = [
  { id: 'moments' as const, Icon: HeartHandshake, color: '#EC4899', label: 'Moments' },
  { id: 'daily' as const, Icon: MessageCircleQuestion, color: '#A855F7', label: 'Daily' },
  { id: 'memories' as const, Icon: Star, color: '#F59E0B', label: 'Jar' },
  { id: 'todos' as const, Icon: ListTodo, color: '#EC4899', label: 'Todos' },
  { id: 'nudge' as const, Icon: Heart, color: '#DC2626', label: 'Nudge' },
  { id: 'logout' as const, Icon: LogOut, color: '#F97316', label: 'Out' },
];

export function Dashboard() {
  const navigate = useNavigate();
  const { partner, couple, signOut, profile } = useAuth();
  const { emit } = useSocket();
  const [activeView, setActiveView] = useState<View>('chat');
  const [showNudgeAnimation, setShowNudgeAnimation] = useState(false);
  const [showMemoryJar, setShowMemoryJar] = useState(false);
  const [showDailyQuestion, setShowDailyQuestion] = useState(false);
  const [isNavMinimized, setIsNavMinimized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);
  const [isStandalone, setIsStandalone] = useState(false);

  // Monitor standalone PWA mode
  useEffect(() => {
    const checkStandalone = () => {
      const isStandaloneMode = 
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        document.referrer.includes('android-app://');
      setIsStandalone(isStandaloneMode);
    };
    checkStandalone();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleChange = (e: MediaQueryListEvent) => setIsStandalone(e.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    }
    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      }
    };
  }, []);

  // Monitor fullscreen change events
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        setIsFullscreen(true);
        toast.success('Fullscreen enabled for Google Chrome');
      }).catch((err) => {
        console.warn('Fullscreen request denied:', err);
        toast.info('Tap anywhere on screen first or use browser menu for fullscreen');
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().then(() => {
          setIsFullscreen(false);
        }).catch(() => {});
      }
    }
  };

  // Push notifications when partner sends messages
  useMessageNotifications();

  // ─── Subscribe to nudges ─────────────────────────────────────────────
  useEffect(() => {
    if (!couple) return;

    const channel = supabase
      .channel('nudges')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'nudges',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          if (payload.new && payload.new.sender_id !== profile?.user_id) {
            setShowNudgeAnimation(true);
            toast('💕 Your partner sent you a nudge!', {
              duration: 3000,
            });
            setTimeout(() => setShowNudgeAnimation(false), 500);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [couple, profile]);

  // ─── Send nudge from top bar ────────────────────────────────────────
  const sendNudge = async () => {
    if (!couple || !profile) return;
    const { error } = await supabase.from('nudges').insert({
      couple_id: couple.id,
      sender_id: profile.user_id,
    });
    if (error) {
      toast.error('Failed to send nudge');
    } else {
      toast.success('💕 Nudge sent!');
      // Trigger background push notification to partner
      emit('notify:nudge', {
        coupleId: couple.id,
        senderId: profile.user_id,
      });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    toast.success('Signed out successfully');
  };

  const bottomNavItems = [
    { id: 'chat' as View, icon: MessageCircle, label: 'Chat' },
    { id: 'moments' as View, icon: HeartHandshake, label: 'Moments' },
    { id: 'games' as View, icon: Gamepad2, label: 'Play' },
    { id: 'gallery' as View, icon: Image, label: 'Gallery' },
    { id: 'calendar' as View, icon: CalendarIcon, label: 'Calendar' },
    { id: 'location' as View, icon: MapPin, label: 'Location' },
    { id: 'settings' as View, icon: SettingsIcon, label: 'Settings' },
  ];

  return (
    <div className={`fixed inset-0 h-[100dvh] w-screen bg-transparent flex flex-col overflow-hidden ${showNudgeAnimation ? 'animate-nudge' : ''}`}>
      {/* ── TOP BAR: time center + 5 scrollable icons + Fullscreen toggle ─────────────── */}
      <header className="flex-shrink-0 z-50 safe-top">
        {/* Time centered with Fullscreen button */}
        <div className="flex items-center justify-between px-4 py-2.5">
          <div className="w-8" />
          <div className="flex items-center gap-3">
            {partner && (
              <MoodIndicator mood={partner.mood || 'happy'} size="sm" />
            )}
            <LiveClock />
          </div>
          {!isStandalone ? (
            <button
              onClick={toggleFullscreen}
              className="p-2 text-xs font-medium rounded-full bg-transparent hover:bg-pink-500/10 text-pink-500/80 dark:text-pink-400/80 hover:text-pink-500 flex items-center justify-center transition-all active:scale-95 border border-pink-500/20 shadow-none"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen mode (Google Chrome)'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 text-pink-500/80 dark:text-pink-400/80 hover:opacity-100" />
              ) : (
                <Maximize2 className="w-4 h-4 text-pink-500/80 dark:text-pink-400/80 hover:opacity-100" />
              )}
            </button>
          ) : (
            <div className="w-8" />
          )}
        </div>

        {/* 5 scrollable icons — slightly right of center */}
        <div className="flex justify-center items-center py-1 pl-8 pr-12">
          <div className="flex items-center overflow-x-auto overflow-y-visible scrollbar-hide scroll-smooth py-4">
            <div className="flex items-center">
              {/* Left spacer to push icons right of center */}
              <div className="w-6 flex-shrink-0" />
              {TOP_ICONS.map((item) => (
                <TopIcon key={item.id} {...item} onActivate={() => {
                  if (item.id === 'logout') handleSignOut();
                  else if (item.id === 'moments') setActiveView('moments');
                  else if (item.id === 'daily') setShowDailyQuestion(true);
                  else if (item.id === 'memories') setShowMemoryJar(true);
                  else if (item.id === 'todos') navigate('/todos');
                  else if (item.id === 'nudge') sendNudge();
                }} />
              ))}
              {/* Right spacer */}
              <div className="w-4 flex-shrink-0" />
            </div>
          </div>
        </div>

        {/* Subtle divider */}
        <div className="mx-6 h-px bg-gradient-to-r from-transparent via-border/20 to-transparent" />
      </header>

      {/* Countdown Widget */}
      {couple?.next_visit_date && (
        <div className="px-4 py-2 bg-secondary/30">
          <div className="max-w-4xl mx-auto">
            <CountdownWidget
              targetDate={couple.next_visit_date}
              label="Next visit"
            />
          </div>
        </div>
      )}

      {/* ── MAIN CONTENT (driven by bottom nav) ───────────────────── */}
      <main className={`flex-1 min-h-0 overflow-hidden relative flex flex-col transition-all duration-300 ${isNavMinimized ? 'pb-4' : 'pb-20 md:pb-24'}`}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={`absolute top-0 left-0 right-0 flex flex-col transition-all duration-300 ${isNavMinimized ? 'bottom-4' : 'bottom-20 md:bottom-24'}`}
          >
            {activeView === 'chat' && <ChatView />}
            {activeView === 'moments' && <LoveMomentsTracker />}
            {activeView === 'games' && <GamesHub />}
            {activeView === 'gallery' && <MediaGallery />}
            {activeView === 'calendar' && <CalendarView />}
            {activeView === 'location' && <LocationView />}
            {activeView === 'settings' && <Settings />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Screen Tap Sensor (Pops up menu if scrolled or hidden on mobile PWA) */}
      <div
        onClick={() => {
          setIsNavMinimized(false);
        }}
        className="fixed bottom-0 left-0 right-0 h-4 z-[55] cursor-pointer"
        title="Tap bottom to reveal menu"
      />

      {/* ── STICKY FIXED BOTTOM NAV ───────────────────────── */}
      <motion.nav
        id="pwa-bottom-nav"
        initial={{ y: 0 }}
        animate={{ y: isNavMinimized ? 'calc(100% - 20px)' : 0 }}
        transition={{ type: 'spring', stiffness: 350, damping: 30 }}
        className="fixed bottom-0 left-0 right-0 glass-card bg-background/95 backdrop-blur-xl border-t border-border/60 px-2 pt-1 pb-2 safe-bottom z-[60] shadow-2xl"
      >
        {/* Subtle pull handle for PWA mobile gesture cue */}
        <div 
          onClick={() => setIsNavMinimized(!isNavMinimized)}
          className="w-12 h-3 bg-transparent rounded-full mx-auto cursor-pointer flex items-center justify-center group mb-1"
          title={isNavMinimized ? "Show navigation menu" : "Minimize navigation menu"}
        >
          <div className="w-10 h-1 bg-muted-foreground/30 rounded-full group-hover:bg-primary/50 transition-colors" />
        </div>

        <div className="max-w-4xl mx-auto flex justify-around items-center">
          {bottomNavItems.map((item) => (
            <Button
              key={item.id}
              variant="ghost"
              onClick={() => {
                setActiveView(item.id);
                // Keep it minimized on chat, but show on others if wanted
              }}
              className={`flex flex-col items-center gap-1 h-auto py-1.5 px-3 min-h-[48px] rounded-xl transition-all duration-300 ${
                activeView === item.id
                  ? 'text-primary bg-primary/10 font-bold scale-105'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
            >
              <item.icon className={`h-5 w-5 ${activeView === item.id ? 'stroke-[2.5px]' : ''}`} />
              <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
            </Button>
          ))}
        </div>
      </motion.nav>

      {/* Modals */}
      <MemoryJar isOpen={showMemoryJar} onClose={() => setShowMemoryJar(false)} />
      <DailyQuestion isOpen={showDailyQuestion} onClose={() => setShowDailyQuestion(false)} />
    </div>
  );
}

// ─── Single top-bar icon component ───────────────────────────────────
function TopIcon({
  Icon,
  color,
  label,
  onActivate,
}: {
  Icon: React.ComponentType<{ className?: string }>;
  color: string;
  label: string;
  onActivate: () => void;
}) {
  return (
    <button
      onClick={onActivate}
      className="relative flex flex-col items-center justify-center w-12 h-12 mx-1 flex-shrink-0"
    >
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1] }}
          className="relative flex flex-col items-center"
        >
          {/* Circular container to keep the aura perfectly circular */}
          <div className="relative w-9 h-9 rounded-full flex items-center justify-center">
            {/* Outer pulsing aura */}
            <motion.div
              className="absolute inset-0 rounded-full"
              style={{ backgroundColor: color }}
              animate={{
                scale: [1, 1.4, 1],
                opacity: [0.05, 0.15, 0.05],
              }}
              transition={{
                duration: 2.5,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />
            {/* Inner pulsing aura */}
            <motion.div
              className="absolute inset-0 rounded-full"
              style={{ backgroundColor: color }}
              animate={{
                scale: [1, 1.2, 1],
                opacity: [0.08, 0.2, 0.08],
              }}
              transition={{
                duration: 2.5,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: 0.4,
              }}
            />
            {/* Icon circle */}
            <motion.div
              className="relative z-10 w-9 h-9 rounded-full flex items-center justify-center"
              style={{ backgroundColor: `${color}18`, border: `1.2px solid ${color}40` }}
              whileTap={{ scale: 0.95 }}
              transition={{ duration: 0.2 }}
            >
              <Icon className="w-4 h-4" style={{ color }} />
            </motion.div>
          </div>
          {/* Label */}
          <span className="relative z-10 mt-0.5 text-[9px] font-medium tracking-tight" style={{ color }}>
            {label}
          </span>
        </motion.div>
      </AnimatePresence>
    </button>
  );
}
