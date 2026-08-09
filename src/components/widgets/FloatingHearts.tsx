import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { playPartnerEmojiPopSound, playLocalEmojiPopSound } from '@/lib/notifications';
import { useFxQuality } from '@/hooks/useFxQuality';

export type DepthLevel = 'far' | 'mid' | 'near';

interface FloatingElement {
  id: number;
  emoji: string;
  x: number; // percentage from left
  size: number; // font size in px
  duration: number; // animation duration in seconds
  rotation: number; // starting rotation angle
  drift: number; // horizontal drift amount
  depth: DepthLevel;
  blur: number; // blur in px
  opacity: number;
  scale: number;
  zIndex: number;
  tiltX: number;
  tiltY: number;
}

interface PopEffect {
  id: number;
  x: number;
  y: number;
  emoji: string;
  depth: DepthLevel;
  size: number;
  scale: number;
}

interface PartnerPopEffect {
  id: number;
  x: number;
  y: number;
  partnerName: string;
  emoji: string;
}

const EMOJIS = ['❤️', '💖', '💕', '😘', '💋', '💝', '🌸', '🌹', '✨', '💌'];

export function FloatingHearts() {
  // On low-quality devices skip the continuous ambient emoji rain entirely
  // (the event-driven partner-pop layers still work for real interactions).
  const quality = useFxQuality();
  const [elements, setElements] = useState<FloatingElement[]>([]);
  const [popEffects, setPopEffects] = useState<PopEffect[]>([]);
  const [partnerPopEffects, setPartnerPopEffects] = useState<PartnerPopEffect[]>([]);

  // Listen for partner emoji pop events broadcast via socket/PopMeter
  useEffect(() => {
    const handlePartnerPop = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;

      // Trigger subtle, romantic sound effect for partner pop
      playPartnerEmojiPopSound(detail.emoji || '💖');

      let targetX = window.innerWidth / 2;
      let targetY = window.innerHeight / 3;

      if (typeof detail.xRatio === 'number' && !isNaN(detail.xRatio)) {
        targetX = detail.xRatio * window.innerWidth;
      } else if (typeof detail.x === 'number' && !isNaN(detail.x)) {
        targetX = detail.x;
      }

      if (typeof detail.yRatio === 'number' && !isNaN(detail.yRatio)) {
        targetY = detail.yRatio * window.innerHeight;
      } else if (typeof detail.y === 'number' && !isNaN(detail.y)) {
        targetY = detail.y;
      }

      const popId = Date.now() + Math.random();
      setPartnerPopEffects((prev) => [
        ...prev.slice(-15),
        {
          id: popId,
          x: targetX,
          y: targetY,
          partnerName: detail.partnerName || 'Partner',
          emoji: detail.emoji || '💖',
        },
      ]);
    };

    window.addEventListener('partner-emoji-popped', handlePartnerPop);
    return () => {
      window.removeEventListener('partner-emoji-popped', handlePartnerPop);
    };
  }, []);

  useEffect(() => {
    if (quality === 'low') return;
    // Periodically spawn floating emojis with true 3D depth perception & z-index layering
    const spawnElement = () => {
      const id = Date.now() + Math.random();
      const emoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
      const x = Math.random() * 92 + 4; // 4% to 96% width
      
      // Determine depth randomly (40% far, 40% mid, 20% near)
      const rand = Math.random();
      let depth: DepthLevel = 'mid';
      let size = 24;
      let duration = 8;
      let blur = 0;
      let opacity = 0.7;
      let scale = 1;
      let zIndex = 10;

      if (rand < 0.42) {
        // Deep background layer: floats UNDER settings panels, input cards, etc.
        depth = 'far';
        size = Math.random() * 8 + 12; // 12px to 20px
        duration = Math.random() * 8 + 14; // Slow (14s to 22s)
        blur = Math.random() * 1.5 + 1.8; // 1.8px to 3.3px blur
        opacity = Math.random() * 0.25 + 0.25; // 0.25 to 0.5 opacity
        scale = Math.random() * 0.3 + 0.4;
        zIndex = 0; // z-0: Goes UNDER settings cards and inputs!
      } else if (rand < 0.80) {
        // Midground layer: standard float
        depth = 'mid';
        size = Math.random() * 12 + 22; // 22px to 34px
        duration = Math.random() * 6 + 10; // Medium (10s to 16s)
        blur = 0;
        opacity = Math.random() * 0.2 + 0.7; // 0.7 to 0.9 opacity
        scale = Math.random() * 0.3 + 0.85;
        zIndex = 15; // z-15: Middle depth
      } else {
        // Close foreground layer: floats IN FRONT of settings cards, inputs, headers!
        depth = 'near';
        size = Math.random() * 18 + 38; // 38px to 56px (huge & close to eye!)
        duration = Math.random() * 4 + 7; // Smooth (7s to 11s)
        blur = 0;
        opacity = Math.random() * 0.15 + 0.85; // 0.85 to 1.0 opacity
        scale = Math.random() * 0.6 + 1.4; // 1.4x to 2.0x zoom
        zIndex = 50; // z-50: Goes OVER inputs, settings cards, headers!
      }

      const rotation = Math.random() * 60 - 30; // -30deg to 30deg
      const drift = Math.random() * 120 - 60; // horizontal drift offset
      const tiltX = Math.random() * 40 - 20;
      const tiltY = Math.random() * 40 - 20;

      const newElement: FloatingElement = {
        id,
        emoji,
        x,
        size,
        duration,
        rotation,
        drift,
        depth,
        blur,
        opacity,
        scale,
        zIndex,
        tiltX,
        tiltY,
      };

      setElements((prev) => [...prev.slice(-30), newElement]); // limit max concurrent elements
    };

    // Spawn initial varied elements
    for (let i = 0; i < 6; i++) {
      setTimeout(spawnElement, i * 800);
    }

    const interval = setInterval(spawnElement, 1800);
    return () => clearInterval(interval);
  }, [quality]);

  const removeElement = (id: number) => {
    setElements((prev) => prev.filter((el) => el.id !== id));
  };

  const removePopEffect = (id: number) => {
    setPopEffects((prev) => prev.filter((p) => p.id !== id));
  };

  const removePartnerPopEffect = (id: number) => {
    setPartnerPopEffects((prev) => prev.filter((p) => p.id !== id));
  };

  const triggerEmojiPop = (id: number, x: number, y: number, emoji: string, depth: DepthLevel, size: number, scale: number) => {
    removeElement(id);
    const popId = Date.now() + Math.random();
    setPopEffects((prev) => [...prev, { id: popId, x, y, emoji, depth, size, scale }]);
    
    // Play tactile, subtle pop sound effect locally
    playLocalEmojiPopSound(emoji);

    const xRatio = window.innerWidth > 0 ? x / window.innerWidth : 0.5;
    const yRatio = window.innerHeight > 0 ? y / window.innerHeight : 0.5;

    // Broadcast local pop event for pop meter and counters
    window.dispatchEvent(new CustomEvent('emoji-popped', { 
      detail: { emoji, x, y, xRatio, yRatio, timestamp: Date.now() } 
    }));
  };

  return (
    <>
      {/* Partner Pop Visual Overlay Layer (z-100) - Shows exact black heart pops from partner */}
      <div className="fixed inset-0 pointer-events-none z-[100] overflow-hidden select-none">
        <AnimatePresence>
          {partnerPopEffects.map((partnerPop) => (
            <PartnerPopItem
              key={partnerPop.id}
              pop={partnerPop}
              onComplete={() => removePartnerPopEffect(partnerPop.id)}
            />
          ))}
        </AnimatePresence>
      </div>

      {/* Background layer (z-0) - Floats UNDER settings panels & input components */}
      <div 
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
        style={{ perspective: '1000px', transformStyle: 'preserve-3d' }}
      >
        <AnimatePresence>
          {elements
            .filter((el) => el.depth === 'far')
            .map((el) => (
              <FloatingEmojiItem 
                key={el.id} 
                el={el} 
                onComplete={() => removeElement(el.id)} 
                onPop={(x, y) => triggerEmojiPop(el.id, x, y, el.emoji, el.depth, el.size, el.scale)}
              />
            ))}
          {popEffects
            .filter((p) => p.depth === 'far')
            .map((pop) => (
              <PopEffectItem key={pop.id} pop={pop} onComplete={() => removePopEffect(pop.id)} />
            ))}
        </AnimatePresence>
      </div>

      {/* Midground layer (z-15) */}
      <div 
        className="fixed inset-0 pointer-events-none z-[15] overflow-hidden select-none"
        style={{ perspective: '1000px', transformStyle: 'preserve-3d' }}
      >
        <AnimatePresence>
          {elements
            .filter((el) => el.depth === 'mid')
            .map((el) => (
              <FloatingEmojiItem 
                key={el.id} 
                el={el} 
                onComplete={() => removeElement(el.id)} 
                onPop={(x, y) => triggerEmojiPop(el.id, x, y, el.emoji, el.depth, el.size, el.scale)}
              />
            ))}
          {popEffects
            .filter((p) => p.depth === 'mid')
            .map((pop) => (
              <PopEffectItem key={pop.id} pop={pop} onComplete={() => removePopEffect(pop.id)} />
            ))}
        </AnimatePresence>
      </div>

      {/* Foreground layer (z-50) - Floats IN FRONT OF settings panels, cards, inputs */}
      <div 
        className="fixed inset-0 pointer-events-none z-[50] overflow-hidden select-none"
        style={{ perspective: '1000px', transformStyle: 'preserve-3d' }}
      >
        <AnimatePresence>
          {elements
            .filter((el) => el.depth === 'near')
            .map((el) => (
              <FloatingEmojiItem 
                key={el.id} 
                el={el} 
                onComplete={() => removeElement(el.id)} 
                onPop={(x, y) => triggerEmojiPop(el.id, x, y, el.emoji, el.depth, el.size, el.scale)}
              />
            ))}
          {popEffects
            .filter((p) => p.depth === 'near')
            .map((pop) => (
              <PopEffectItem key={pop.id} pop={pop} onComplete={() => removePopEffect(pop.id)} />
            ))}
        </AnimatePresence>
      </div>
    </>
  );
}

function FloatingEmojiItem({
  el,
  onComplete,
  onPop,
}: {
  el: FloatingElement;
  onComplete: () => void;
  onPop: (x: number, y: number) => void;
}) {
  const isNear = el.depth === 'near';
  const isFar = el.depth === 'far';

  // Define z-axis translation paths based on depth level
  const startZ = isFar ? -400 : isNear ? 150 : 0;
  const endZ = isFar ? -250 : isNear ? 450 : 50;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    onPop(e.clientX, e.clientY);
  };

  return (
    <motion.div
      key={el.id}
      initial={{
        opacity: 0,
        y: '108vh',
        x: `${el.x}vw`,
        z: startZ,
        scale: el.scale * 0.4,
        rotate: el.rotation,
        rotateX: el.tiltX,
        rotateY: el.tiltY,
      }}
      animate={{
        opacity: [0, el.opacity, el.opacity, 0],
        y: '-12vh',
        x: `${el.x + el.drift / 8}vw`,
        z: [startZ, startZ + (endZ - startZ) * 0.3, startZ + (endZ - startZ) * 0.7, endZ],
        scale: [el.scale * 0.5, el.scale, el.scale * 1.1, el.scale * 1.25],
        rotate: el.rotation + (Math.random() * 60 - 30),
        rotateX: [el.tiltX, -el.tiltX, el.tiltX],
        rotateY: [el.tiltY, -el.tiltY, el.tiltY],
      }}
      exit={{ opacity: 0, scale: 0 }}
      transition={{
        duration: el.duration,
        ease: [0.22, 1, 0.36, 1],
      }}
      onAnimationComplete={onComplete}
      onPointerDown={handlePointerDown}
      style={{
        position: 'absolute',
        fontSize: `${el.size}px`,
        filter: isFar
          ? `blur(${el.blur}px)`
          : isNear
          ? 'drop-shadow(0 20px 30px rgba(244, 63, 94, 0.5)) drop-shadow(0 4px 10px rgba(0, 0, 0, 0.15))'
          : 'drop-shadow(0 4px 10px rgba(244, 63, 94, 0.25))',
        transformStyle: 'preserve-3d',
        pointerEvents: 'auto',
        cursor: 'pointer',
      }}
      className="hover:scale-125 hover:brightness-110 active:scale-90 transition-transform duration-150 p-3 -m-3 touch-manipulation select-none"
    >
      {el.emoji}
    </motion.div>
  );
}

function PopEffectItem({
  pop,
  onComplete,
}: {
  pop: PopEffect;
  onComplete: () => void;
}) {
  const isFar = pop.depth === 'far';
  const isNear = pop.depth === 'near';
  const [popMsg, setPopMsg] = useState<string>('');
  const [loadingMsg, setLoadingMsg] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchMsg = async () => {
      const localFallbacks = {
        far: [
          "Soft whisper of love... ✨",
          "Thinking of you... 💕",
          "A distant sweet dream... 💭",
          "A gentle pulse of love... 💞"
        ],
        mid: [
          "You make my heart skip a beat! 💓",
          "POP! Sending a million hugs! 🤗",
          "Caught a kiss from you! 💋",
          "You're the icing on my cake! 🧁",
          "You make me smile so big! 😊"
        ],
        near: [
          "💥 KABOOM! My heart exploded with love for you! 💥",
          "🌟 You are my absolute whole universe, beautiful! 🌟",
          "🔥 SIZZLING! Still totally crazy about you! 🔥",
          "🏆 Champion of my heart! Always and forever! 🏆",
          "👑 Crowned with your beautiful love! 👑"
        ]
      };

      const candidates = localFallbacks[pop.depth];
      const initialFallback = candidates[Math.floor(Math.random() * candidates.length)];
      if (active) setPopMsg(initialFallback);

      try {
        const response = await fetch('/api/ai/cute-pop-message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emoji: pop.emoji, depth: pop.depth })
        });
        if (response.ok && active) {
          const data = await response.json();
          if (data.message) {
            setPopMsg(data.message);
          }
        }
      } catch (err) {
        console.warn('Could not fetch AI pop message, using sweet fallback', err);
      } finally {
        if (active) setLoadingMsg(false);
      }
    };

    fetchMsg();
    return () => {
      active = false;
    };
  }, [pop.emoji, pop.depth]);

  const getBadgeClass = () => {
    if (isFar) {
      return "absolute font-serif italic text-[11px] text-primary/70 blur-[0.2px] whitespace-nowrap bg-background/50 px-1.5 py-0.5 rounded backdrop-blur-sm pointer-events-none select-none shadow-sm z-10";
    } else if (isNear) {
      return "absolute bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 border border-pink-400/50 text-white font-elegant text-sm font-semibold px-4 py-2 rounded-2xl shadow-[0_10px_25px_rgba(244,63,94,0.4)] whitespace-nowrap flex items-center gap-1.5 pointer-events-none select-none z-[100] animate-pulse";
    } else {
      return "absolute bg-background/95 border border-primary/20 text-primary text-xs px-3 py-1.5 rounded-full shadow-md whitespace-nowrap font-medium font-sans pointer-events-none select-none z-50";
    }
  };

  const startZ = isFar ? -300 : isNear ? 200 : 0;

  return (
    <div
      style={{
        position: 'fixed',
        left: `${pop.x}px`,
        top: `${pop.y}px`,
        transform: `translate3d(-50%, -50%, ${startZ}px)`,
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
        zIndex: isNear ? 100 : isFar ? 1 : 25,
      }}
    >
      {/* 1. Depth-Specific Particle Explosion */}
      {isFar && (
        <motion.div
          initial={{ scale: 0.5, opacity: 1, filter: 'blur(1.5px)' }}
          animate={{ scale: 2.2, opacity: 0, filter: 'blur(6px)' }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="absolute rounded-full border border-primary/40"
          style={{ width: pop.size * 2, height: pop.size * 2 }}
        />
      )}

      {!isFar && !isNear && (
        <>
          <motion.div
            initial={{ scale: 1.2, opacity: 1 }}
            animate={{ scale: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute text-lg pointer-events-none select-none"
          >
            🎈
          </motion.div>
          {[0, 90, 180, 270].map((angle, i) => (
            <motion.div
              key={i}
              initial={{ x: 0, y: 0, scale: 0.5, opacity: 1 }}
              animate={{
                x: Math.cos((angle * Math.PI) / 180) * 60,
                y: Math.sin((angle * Math.PI) / 180) * 60,
                scale: 1,
                opacity: 0,
              }}
              transition={{ duration: 0.48, ease: "easeOut" }}
              className="absolute text-sm pointer-events-none select-none"
            >
              ✨
            </motion.div>
          ))}
        </>
      )}

      {isNear && (
        <>
          <motion.div
            initial={{ scale: 1.5, opacity: 1 }}
            animate={{ scale: 3.2, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute text-2xl pointer-events-none select-none"
          >
            💥
          </motion.div>
          {Array.from({ length: 8 }).map((_, i) => {
            const angle = (i * 360) / 8;
            return (
              <motion.div
                key={i}
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                animate={{
                  x: Math.cos((angle * Math.PI) / 180) * 110,
                  y: Math.sin((angle * Math.PI) / 180) * 110,
                  scale: 1.4,
                  opacity: 0,
                }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="absolute text-xl pointer-events-none select-none"
              >
                💖
              </motion.div>
            );
          })}
        </>
      )}

      {/* 2. Floating AI Text Badge */}
      {popMsg && (
        <motion.div
          initial={{ opacity: 0, y: 15, scale: 0.8 }}
          animate={{
            opacity: [0, 1, 1, 0],
            y: isFar ? -45 : isNear ? -140 : -90,
            scale: [0.8, 1.1, 1, 0.9],
          }}
          transition={{ duration: isFar ? 2.8 : isNear ? 4.8 : 3.8, ease: "easeOut" }}
          onAnimationComplete={onComplete}
          className={getBadgeClass()}
        >
          {loadingMsg && <span className="animate-spin text-[10px] opacity-75 mr-1">✨</span>}
          {popMsg}
        </motion.div>
      )}
    </div>
  );
}

function PartnerPopItem({
  pop,
  onComplete,
}: {
  pop: PartnerPopEffect;
  onComplete: () => void;
}) {
  return (
    <div
      style={{
        position: 'fixed',
        left: `${pop.x}px`,
        top: `${pop.y}px`,
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
        zIndex: 150,
      }}
    >
      {/* 1. Dark Shockwave Ring */}
      <motion.div
        initial={{ scale: 0.2, opacity: 1 }}
        animate={{ scale: 3.2, opacity: 0 }}
        transition={{ duration: 0.85, ease: 'easeOut' }}
        className="absolute rounded-full border-2 border-slate-900/80 dark:border-slate-100/80 bg-slate-900/10 shadow-[0_0_20px_rgba(0,0,0,0.5)] -translate-x-1/2 -translate-y-1/2 w-16 h-16"
      />

      {/* 2. Core Black Heart Pop */}
      <motion.div
        initial={{ scale: 0, rotate: -25, opacity: 1 }}
        animate={{
          scale: [0, 1.8, 1.2, 1],
          rotate: [-25, 15, 0],
          opacity: [1, 1, 1, 0],
          y: [0, -10, -25, -45],
        }}
        transition={{ duration: 2.5, ease: 'easeOut' }}
        className="absolute text-3xl -translate-x-1/2 -translate-y-1/2 select-none filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.6)]"
      >
        🖤
      </motion.div>

      {/* 3. Radiating Dark Particles */}
      {[0, 60, 120, 180, 240, 300].map((angle, i) => (
        <motion.div
          key={i}
          initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
          animate={{
            x: Math.cos((angle * Math.PI) / 180) * 55,
            y: Math.sin((angle * Math.PI) / 180) * 55,
            scale: [0.3, 1, 0],
            opacity: [1, 0.8, 0],
          }}
          transition={{ duration: 0.75, ease: 'easeOut' }}
          className="absolute text-sm -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none"
        >
          {i % 2 === 0 ? '🖤' : '✨'}
        </motion.div>
      ))}

      {/* 4. Partner Pop Tag Badge */}
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.8 }}
        animate={{
          opacity: [0, 1, 1, 0],
          y: [-10, -55, -70, -85],
          scale: [0.8, 1.05, 1, 0.95],
        }}
        transition={{ duration: 3.0, ease: 'easeOut' }}
        onAnimationComplete={onComplete}
        className="absolute -translate-x-1/2 bg-slate-950/90 text-white border border-slate-700/80 text-xs font-semibold px-3 py-1.5 rounded-full shadow-2xl backdrop-blur-md whitespace-nowrap flex items-center gap-1.5 z-20"
      >
        <span className="text-sm animate-bounce">🖤</span>
        <span>{pop.partnerName} popped here!</span>
        <span className="text-xs opacity-80">({pop.emoji})</span>
      </motion.div>
    </div>
  );
}

export default FloatingHearts;
