import { Heart } from 'lucide-react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

/**
 * DuoConnect Logo - same mark (rose heart + inner accent heart + wordmark),
 * upgraded with a 3D float animation, pulsing glow, and animated cosmic text.
 */
export function Logo({ size = 'md', showText = true, className }: LogoProps) {
  const sizes = {
    sm: { icon: 24, text: 'text-lg' },
    md: { icon: 32, text: 'text-2xl' },
    lg: { icon: 48, text: 'text-4xl' },
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="perspective-1000">
        <div className="relative animate-float-3d">
          {/* Pulsing aura behind the mark */}
          <div
            className="absolute -inset-3 rounded-full animate-glow-pulse"
            style={{
              background: 'radial-gradient(circle, hsl(var(--duo-rose) / 0.35), transparent 70%)',
            }}
          />
          <Heart
            size={sizes[size].icon}
            className="relative text-primary fill-primary animate-pulse-heart drop-shadow-[0_6px_16px_hsl(350_89%_60%/0.55)]"
          />
          <Heart
            size={sizes[size].icon * 0.6}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-accent fill-accent opacity-80 animate-pulse-heart"
            style={{ animationDelay: '0.4s' }}
          />
        </div>
      </div>
      {showText && (
        <span className={`font-elegant font-semibold ${sizes[size].text} text-gradient-cosmic`}>
          DuoConnect
        </span>
      )}
    </div>
  );
}
