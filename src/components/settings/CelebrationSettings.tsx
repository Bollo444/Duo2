import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Eye, Sparkles } from 'lucide-react';
import {
  celebrate,
  getCelebrationIntensity,
  setCelebrationIntensity,
  type CelebrationIntensity,
} from '@/lib/celebrate';

const LEVELS: { value: CelebrationIntensity; label: string; hint: string }[] = [
  { value: 'full', label: 'Full', hint: 'Confetti, bursts & welcome voice notes' },
  { value: 'subtle', label: 'Subtle', hint: 'Smaller, gentler bursts' },
  { value: 'off', label: 'Off', hint: 'No confetti or voice celebrations' },
];

export function CelebrationSettings() {
  const { couple } = useAuth();
  const [level, setLevel] = useState<CelebrationIntensity>(() =>
    getCelebrationIntensity(couple?.id)
  );

  const choose = (next: CelebrationIntensity) => {
    setLevel(next);
    if (couple) setCelebrationIntensity(couple.id, next);
  };

  return (
    <div className="flex items-center gap-3">
      <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
        <Sparkles className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-medium text-foreground">Celebrations</h3>
        <p className="text-xs text-muted-foreground">
          {LEVELS.find((l) => l.value === level)?.hint ?? 'Confetti, bursts & welcome voice notes'}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => celebrate(36, 'confetti', { preview: true })}
          disabled={level === 'off'}
          title={level === 'off' ? 'Turn celebrations on to preview' : 'Preview this level'}
          className="p-2 rounded-full border border-border/60 bg-background/50 text-muted-foreground transition-all hover:text-primary hover:border-primary/40 active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
        >
          <Eye className="h-4 w-4" />
        </button>
        <div className="flex rounded-full border border-border/60 bg-background/50 p-0.5">
          {LEVELS.map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => choose(l.value)}
              title={l.hint}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                level === l.value
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
