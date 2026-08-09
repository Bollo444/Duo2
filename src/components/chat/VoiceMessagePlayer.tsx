import { useState, useRef, useEffect } from 'react';
import { Play, Pause, Mic, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';

interface VoiceMessagePlayerProps {
  fileUrl: string;
  isOwn: boolean;
  transcript?: string | null;
}

export function VoiceMessagePlayer({ fileUrl, isOwn, transcript }: VoiceMessagePlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleLoadedMetadata = () => setDuration(audio.duration || 0);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [fileUrl]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch((err) => {
        console.warn('Audio play failed', err);
      });
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || !isFinite(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  // Has valid human transcript text
  const cleanTranscript = transcript?.trim();
  const showTranscript = cleanTranscript && 
    !cleanTranscript.startsWith('🎤') && 
    cleanTranscript.toLowerCase() !== 'voice note' && 
    cleanTranscript.toLowerCase() !== 'voice message';

  return (
    <div className="flex flex-col gap-2 max-w-[260px] sm:max-w-[280px]">
      <audio ref={audioRef} src={fileUrl} preload="metadata" className="hidden" />

      {/* Romantic Audio Player Controls */}
      <div className={`flex items-center gap-3 p-2.5 rounded-2xl border backdrop-blur-sm transition-all ${
        isOwn 
          ? 'bg-white/15 text-white border-white/20 shadow-sm' 
          : 'bg-card/95 dark:bg-card/80 text-card-foreground border-border/60 shadow-md'
      }`}>
        {/* Play / Pause Toggle Button */}
        <button
          type="button"
          onClick={togglePlay}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 shadow-sm ${
            isOwn
              ? 'bg-white text-primary hover:bg-white/90'
              : 'bg-gradient-to-br from-primary to-pink-500 text-white hover:opacity-90'
          }`}
          aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
        >
          {isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>

        {/* Waveform & Progress */}
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px] font-medium opacity-80">
            <span className="flex items-center gap-1">
              <Mic className="w-3 h-3 opacity-70" />
              Voice Note
            </span>
            <span className="tabular-nums">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Animated Waveform Bars */}
          <div className="flex items-center gap-0.5 h-6 overflow-hidden">
            {[40, 75, 50, 90, 60, 100, 45, 80, 65, 95, 30, 70, 85, 55, 90, 40].map((height, i) => {
              const barProgress = ((i + 1) / 16) * 100;
              const isPast = progressPercent >= barProgress;

              return (
                <motion.div
                  key={i}
                  className={`w-1 rounded-full transition-colors duration-150 ${
                    isPast
                      ? isOwn ? 'bg-white' : 'bg-primary'
                      : isOwn ? 'bg-white/30' : 'bg-primary/25'
                  }`}
                  style={{ height: `${height}%` }}
                  animate={isPlaying ? {
                    scaleY: [1, 1.3, 0.7, 1],
                  } : { scaleY: 1 }}
                  transition={isPlaying ? {
                    duration: 0.6,
                    repeat: Infinity,
                    delay: (i % 4) * 0.1,
                    ease: 'easeInOut'
                  } : {}}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* SpeechRecognition Transcript Box */}
      {showTranscript && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className={`px-3 py-1.5 rounded-xl text-xs flex items-start gap-1.5 border ${
            isOwn
              ? 'bg-white/10 text-white/90 border-white/15'
              : 'bg-primary/5 text-foreground/90 border-primary/10'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400 animate-pulse" />
          <p className="italic leading-snug break-words">
            &ldquo;{cleanTranscript}&rdquo;
          </p>
        </motion.div>
      )}
    </div>
  );
}
