import { motion } from 'framer-motion';
import { Heart, MessageCircle, Gamepad2, Image, Sparkles } from 'lucide-react';
import { TiltCard } from '@/components/ui/TiltCard';

interface Hero3DProps {
  compact?: boolean;
  className?: string;
  /** Slow cinematic 3D camera drift with parallax depth between heart & cards */
  parallax?: boolean;
}

const FEATURES = [
  {
    icon: MessageCircle,
    title: 'Real-time Chat',
    desc: 'Text, photos, voice notes & GIFs — instantly synced.',
    color: 'from-rose-500 to-pink-600',
  },
  {
    icon: Gamepad2,
    title: 'Games & Moments',
    desc: 'Trivia, drawing duels, memory lanes & love moments.',
    color: 'from-violet-500 to-purple-600',
  },
  {
    icon: Image,
    title: 'Shared Gallery',
    desc: 'Every photo & video, collected in one private album.',
    color: 'from-amber-400 to-orange-500',
  },
];

/**
 * Hero3D - rotating 3D heart centerpiece with orbiting sparks and
 * glass feature cards. Uses the CosmicLove design-system primitives.
 */
export function Hero3D({ compact = false, className, parallax = false }: Hero3DProps) {
  const heartSize = compact ? 72 : 104;

  const heroContent = (
    <>
      {/* 3D spinning heart */}
      <div
        className="perspective-1000"
        style={parallax ? { transform: 'translateZ(40px)' } : undefined}
      >
        <div className="relative" style={{ width: heartSize, height: heartSize }}>
          {/* Glow aura (static - outside the spinner) */}
          <div
            className="absolute -inset-4 rounded-full animate-glow-pulse"
            style={{ background: 'radial-gradient(circle, hsl(var(--duo-rose) / 0.4), transparent 70%)' }}
          />

          {/* Orbiting sparks (full hero only) */}
          {!compact && (
            <div className="absolute -inset-6 animate-orbit pointer-events-none">
              <Sparkles className="absolute -top-1.5 left-1/2 -translate-x-1/2 h-5 w-5 text-duo-gold" />
              <Sparkles className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-4 w-4 text-duo-rose" />
            </div>
          )}

          {/* Spinning double-sided heart */}
          <motion.div
            className="absolute inset-0"
            style={{ transformStyle: 'preserve-3d' }}
            initial={{ rotateY: 0, scale: 0.6, opacity: 0 }}
            animate={{ rotateY: 360, scale: 1, opacity: 1 }}
            transition={{
              rotateY: { duration: 8, repeat: Infinity, ease: 'linear' },
              scale: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
              opacity: { duration: 0.6 },
            }}
          >
            {/* Front face */}
            <div className="absolute inset-0 flex items-center justify-center backface-hidden">
              <Heart
                size={heartSize}
                className="text-primary fill-primary drop-shadow-[0_8px_24px_hsl(350_89%_60%/0.6)]"
              />
            </div>
            {/* Back face (mirrored heart, revealed as it spins) */}
            <div
              className="absolute inset-0 flex items-center justify-center backface-hidden"
              style={{ transform: 'rotateY(180deg)' }}
            >
              <Heart
                size={heartSize}
                className="text-accent fill-accent drop-shadow-[0_8px_24px_hsl(265_84%_65%/0.6)]"
              />
            </div>
          </motion.div>
        </div>
      </div>

      {/* Glass feature cards (full hero only) */}
      {!compact && (
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-10 w-full max-w-3xl"
          style={parallax ? { transform: 'translateZ(-30px)' } : undefined}
        >
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.12, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            >
              <TiltCard maxTilt={10} className="glass-panel h-full p-5">
                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${f.color} flex items-center justify-center shadow-lg mb-3`}>
                  <f.icon className="h-5 w-5 text-white" />
                </div>
                <h4 className="font-semibold text-sm text-foreground">{f.title}</h4>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{f.desc}</p>
              </TiltCard>
            </motion.div>
          ))}
        </div>
      )}
    </>
  );

  if (parallax) {
    return (
      <div
        className={`flex flex-col items-center ${className ?? ''}`}
        style={{ perspective: '1200px' }}
      >
        {/* Slow cinematic camera drift - the preserve-3d wrapper lets the heart
            (translateZ +40px) and cards (translateZ -30px) parallax against it */}
        <motion.div
          style={{ transformStyle: 'preserve-3d' }}
          animate={{ rotateY: [-7, 7, -7], rotateX: [3.5, -3.5, 3.5] }}
          transition={{
            rotateY: { duration: 26, repeat: Infinity, ease: 'easeInOut' },
            rotateX: { duration: 21, repeat: Infinity, ease: 'easeInOut' },
          }}
        >
          {heroContent}
        </motion.div>
      </div>
    );
  }

  return <div className={`flex flex-col items-center ${className ?? ''}`}>{heroContent}</div>;
}
