import { Heart, Zap, Clock, Sparkles, Coffee, PartyPopper } from 'lucide-react';

interface MoodIndicatorProps {
  mood: string;
  size?: 'sm' | 'md';
}

const MOOD_CONFIG: Record<string, { label: string; emoji: string; color: string }> = {
  happy: { label: 'Feeling happy', emoji: '😊', color: 'text-yellow-500' },
  tired: { label: 'Feeling tired', emoji: '😴', color: 'text-blue-400' },
  miss_you: { label: 'Missing you', emoji: '💕', color: 'text-pink-500' },
  busy: { label: 'Currently busy', emoji: '💼', color: 'text-orange-500' },
  excited: { label: 'Feeling excited', emoji: '🎉', color: 'text-purple-500' },
  relaxed: { label: 'Feeling relaxed', emoji: '😌', color: 'text-green-500' },
};

export function MoodIndicator({ mood, size = 'md' }: MoodIndicatorProps) {
  const config = MOOD_CONFIG[mood] || MOOD_CONFIG.happy;

  const sizeClasses = {
    sm: 'text-xs',
    md: 'text-sm',
  };

  return (
    <div className={`flex items-center gap-1.5 ${sizeClasses[size]}`}>
      <span>{config.emoji}</span>
      <span className="text-muted-foreground">{config.label}</span>
    </div>
  );
}
