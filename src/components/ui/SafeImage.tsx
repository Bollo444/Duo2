import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** Extra classes for the failure placeholder (defaults to the img className). */
  fallbackClassName?: string;
}

/**
 * SafeImage - an <img> that degrades gracefully. If the source fails to load
 * (dead CDN link, hotlink block, offline partner), it swaps to a subtle
 * placeholder instead of rendering a broken-image icon. Used for shared photos
 * and GIFs, which can come from third-party CDNs that occasionally die.
 */
export function SafeImage({ className, fallbackClassName, alt, onError, ...rest }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-muted/50 text-muted-foreground/60 ${fallbackClassName ?? className ?? ''}`}
        role="img"
        aria-label={alt || 'image'}
      >
        <ImageOff className="h-5 w-5 opacity-50" />
      </div>
    );
  }

  return (
    <img
      {...rest}
      alt={alt}
      className={className}
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
    />
  );
}
