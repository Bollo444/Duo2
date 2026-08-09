import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ExternalLink, Heart, BellRing } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';

interface PopUpData {
  id: string;
  title: string;
  body: string;
  url?: string;
  avatar?: string;
  senderName?: string;
  timestamp: number;
}

export function QuickPopUpOverlay() {
  const [popup, setPopup] = useState<PopUpData | null>(null);
  const [progress, setProgress] = useState(100);
  const { partner } = useAuth();

  useEffect(() => {
    const handleQuickPopUp = (e: Event) => {
      const customEvent = e as CustomEvent<Omit<PopUpData, 'id'>>;
      if (customEvent.detail) {
        const newPopup: PopUpData = {
          ...customEvent.detail,
          id: 'popup-' + Date.now() + '-' + Math.random(),
        };
        setPopup(newPopup);
        setProgress(100);
      }
    };

    window.addEventListener('duoconnect_quick_popup', handleQuickPopUp);
    return () => {
      window.removeEventListener('duoconnect_quick_popup', handleQuickPopUp);
    };
  }, []);

  // Timer countdown progress
  useEffect(() => {
    if (!popup) return;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev <= 2) {
          setPopup(null);
          return 0;
        }
        return prev - 2;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [popup]);

  if (!popup) return null;

  const displayAvatar = popup.avatar || partner?.avatar_url || '💕';
  const displaySender = popup.senderName || partner?.display_name || partner?.username || 'Partner';

  const handleAction = () => {
    if (popup.url && popup.url !== '/') {
      window.location.hash = popup.url;
    }
    setPopup(null);
  };

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[92%] max-w-md pointer-events-none">
      <AnimatePresence>
        {popup && (
          <motion.div
            key={popup.id}
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="pointer-events-auto relative overflow-hidden rounded-2xl bg-background/95 backdrop-blur-xl border border-rose-500/30 shadow-[0_10px_38px_-10px_rgba(244,63,94,0.35)] p-4 text-foreground flex flex-col gap-3"
          >
            {/* Top row */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {/* Avatar / Icon */}
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-full gradient-romantic flex items-center justify-center text-white text-lg shadow-sm overflow-hidden">
                    {displayAvatar.startsWith('http') ? (
                      <img src={displayAvatar} alt={displaySender} className="w-full h-full object-cover" />
                    ) : (
                      <span>{displayAvatar}</span>
                    )}
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-500 flex items-center justify-center text-[10px] text-white shadow-xs">
                    <Heart className="w-2.5 h-2.5 fill-current" />
                  </div>
                </div>

                {/* Title & Sender */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-rose-500 uppercase tracking-wider flex items-center gap-1">
                      <BellRing className="w-3 h-3 animate-pulse" />
                      Quick Notification
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-auto shrink-0">Just now</span>
                  </div>
                  <h4 className="text-sm font-semibold text-foreground truncate">
                    {popup.title}
                  </h4>
                </div>
              </div>

              {/* Dismiss button */}
              <button
                onClick={() => setPopup(null)}
                className="shrink-0 p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Notification Body Preview */}
            <p className="text-xs text-muted-foreground leading-relaxed pl-13 pr-2 -mt-1 font-normal line-clamp-2">
              {popup.body}
            </p>

            {/* Actions footer */}
            <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPopup(null)}
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                onClick={handleAction}
                className="h-8 text-xs gradient-romantic text-white gap-1.5 shadow-sm font-medium"
              >
                <span>Open View</span>
                <ExternalLink className="w-3 h-3" />
              </Button>
            </div>

            {/* Countdown Progress Bar */}
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-rose-500/10">
              <div
                className="h-full gradient-romantic transition-all duration-100 ease-linear"
                style={{ width: `${progress}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
