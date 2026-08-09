import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface ScrollNavIcon {
  id: string;
  Icon: React.ComponentType<{ className?: string }>;
  color: string;
  glowColor: string;
}

interface ScrollableIconNavProps {
  icons: ScrollNavIcon[];
  activeId: string;
  onActivate: (id: string) => void;
}

export function ScrollableIconNav({ icons, activeId, onActivate }: ScrollableIconNavProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollX, setScrollX] = useState(0);

  const activeIndex = icons.findIndex((i) => i.id === activeId);

  // Auto-scroll to keep active icon in view
  useEffect(() => {
    if (!scrollRef.current) return;
    const container = scrollRef.current;
    const activeEl = container.querySelector(`[data-icon-id="${activeId}"]`) as HTMLElement;
    if (activeEl) {
      const containerCenter = container.offsetWidth / 2;
      const elCenter = activeEl.offsetLeft + activeEl.offsetWidth / 2;
      const targetScroll = elCenter - containerCenter;
      container.scrollTo({ left: targetScroll, behavior: 'smooth' });
    }
  }, [activeId]);

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const container = scrollRef.current;
    const centerX = container.scrollLeft + container.offsetWidth / 2;

    let closestIcon = icons[0];
    let closestDist = Infinity;

    icons.forEach((icon, i) => {
      const el = container.querySelector(`[data-icon-id="${icon.id}"]`) as HTMLElement;
      if (el) {
        const iconCenter = el.offsetLeft + el.offsetWidth / 2;
        const dist = Math.abs(centerX - iconCenter);
        if (dist < closestDist) {
          closestDist = dist;
          closestIcon = icon;
        }
      }
    });

    if (closestIcon.id !== activeId) {
      onActivate(closestIcon.id);
    }
  }, [icons, activeId, onActivate]);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="flex items-center overflow-x-auto scrollbar-hide snap-x snap-mandatory scroll-smooth"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      {icons.map((icon, i) => {
        const isActive = icon.id === activeId;
        const distFromActive = Math.abs(i - activeIndex);

        return (
          <button
            key={icon.id}
            data-icon-id={icon.id}
            onClick={() => onActivate(icon.id)}
            className={cn(
              'snap-center flex-shrink-0 w-16 h-16 flex items-center justify-center rounded-2xl transition-all duration-700',
              isActive ? 'mx-2' : 'mx-1'
            )}
          >
            <AnimatePresence>
              {isActive ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.5 }}
                  transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
                  className="relative flex items-center justify-center"
                >
                  {/* Pulsing aura */}
                  <motion.div
                    className="absolute inset-0 rounded-2xl"
                    style={{ backgroundColor: icon.glowColor }}
                    animate={{
                      scale: [1, 1.6, 1],
                      opacity: [0.15, 0.35, 0.15],
                    }}
                    transition={{
                      duration: 2.5,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                  <motion.div
                    className="absolute inset-0 rounded-2xl"
                    style={{ backgroundColor: icon.glowColor }}
                    animate={{
                      scale: [1.2, 2, 1.2],
                      opacity: [0.08, 0.15, 0.08],
                    }}
                    transition={{
                      duration: 2.5,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: 0.3,
                    }}
                  />
                  {/* Icon */}
                  <icon.Icon
                    className="relative z-10 w-7 h-7"
                    style={{ color: icon.color }}
                  />
                </motion.div>
              ) : (
                <motion.div
                  initial={{ opacity: 0.3 }}
                  animate={{ opacity: Math.max(0.05, 0.35 - distFromActive * 0.12) }}
                  transition={{ duration: 0.6, ease: 'easeInOut' }}
                >
                  <icon.Icon
                    className="w-6 h-6"
                    style={{ color: icon.color, opacity: 0.4 }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </button>
        );
      })}
      {/* Spacer on the right */}
      <div className="w-8 flex-shrink-0" />
    </div>
  );
}
