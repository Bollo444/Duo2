import { Heart } from 'lucide-react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

export function Logo({ size = 'md', showText = true, className }: LogoProps) {
  const sizes = {
    sm: { icon: 24, text: 'text-lg' },
    md: { icon: 32, text: 'text-2xl' },
    lg: { icon: 48, text: 'text-4xl' },
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="relative">
        <Heart
          size={sizes[size].icon}
          className="text-primary fill-primary animate-pulse-heart"
        />
        <Heart
          size={sizes[size].icon * 0.6}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-accent fill-accent opacity-80"
        />
      </div>
      {showText && (
        <span className={`font-elegant font-semibold ${sizes[size].text} bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent`}>
          DuoConnect
        </span>
      )}
    </div>
  );
}
