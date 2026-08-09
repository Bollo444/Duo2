import { useMemo } from 'react';
import { motion } from 'framer-motion';
import type { CelebrationType } from '@/lib/celebrate';

const ROSE_EMOJI = ['💖', '💕', '✨', '🎉', '❤️', '💝', '💫'];
const ROSE_COLORS = ['#EC4899', '#A855F7', '#F59E0B', '#10B981', '#F43F5E', '#8B5CF6', '#FBBF24'];

const GOLDEN_EMOJI = ['🎉', '✨', '💛', '🥂', '👑', '🌟', '💫'];
const GOLDEN_COLORS = ['#FBBF24', '#F59E0B', '#FDE68A', '#FCD34D', '#EAB308', '#F97316', '#FEF3C7'];

interface ConfettiPiece {
  id: number;
  left: number; // % of viewport width
  delay: number; // seconds
  duration: number; // seconds
  drift: number; // px horizontal drift
  rotate: number; // deg total rotation
  size: number; // px
  emoji?: string;
  color?: string;
  isDot: boolean;
}

interface ConfettiBurstProps {
  count?: number;
  /** 'confetti' (rose/violet palette) or 'golden' (anniversary palette) */
  variant?: CelebrationType;
}

/**
 * ConfettiBurst - one-shot celebration rain of hearts, sparkles and
 * colored confetti dots. Pure framer-motion, no dependencies. Pieces are
 * randomized once per mount and rain from the top with drift + rotation.
 * The app-level <MotionConfig reducedMotion="user"> disables the transforms
 * for users who prefer reduced motion.
 */
export function ConfettiBurst({ count = 44, variant = 'confetti' }: ConfettiBurstProps) {
  const pieces = useMemo<ConfettiPiece[]>(() => {
    const emoji = variant === 'golden' ? GOLDEN_EMOJI : ROSE_EMOJI;
    const colors = variant === 'golden' ? GOLDEN_COLORS : ROSE_COLORS;
    return Array.from({ length: count }, (_, i) => {
      const isDot = i % 3 === 0;
      return {
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        duration: 2.6 + Math.random() * 2,
        drift: (Math.random() - 0.5) * 240,
        rotate: (Math.random() - 0.5) * 720,
        size: isDot ? 8 + Math.random() * 8 : 14 + Math.random() * 12,
        emoji: isDot ? undefined : emoji[i % emoji.length],
        color: isDot ? colors[i % colors.length] : undefined,
        isDot,
      };
    });
  }, [count, variant]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute top-0"
          style={{
            left: `${p.left}%`,
            ...(p.isDot
              ? { width: p.size, height: p.size, backgroundColor: p.color, borderRadius: 2 }
              : { fontSize: p.size }),
          }}
          initial={{ y: -40, x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: '105vh', x: p.drift, rotate: p.rotate, opacity: [1, 1, 0.8, 0] }}
          transition={{ duration: p.duration, delay: p.delay, ease: 'easeIn', times: [0, 0.7, 0.85, 1] }}
        />
      ))}
    </div>
  );
}
