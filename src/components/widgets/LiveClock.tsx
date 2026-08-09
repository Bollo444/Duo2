import { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export function LiveClock() {
  const [time, setTime] = useState(new Date());
  const { profile } = useAuth();
  const timeFormat = profile?.time_format || '24hr';

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const formatTime = () => {
    if (timeFormat === '12hr') {
      let hours = time.getHours();
      const minutes = String(time.getMinutes()).padStart(2, '0');
      const seconds = String(time.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      return `${hours}:${minutes}:${seconds} ${ampm}`;
    } else {
      const hours = String(time.getHours()).padStart(2, '0');
      const minutes = String(time.getMinutes()).padStart(2, '0');
      const seconds = String(time.getSeconds()).padStart(2, '0');
      return `${hours}:${minutes}:${seconds}`;
    }
  };

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground font-mono">
      <Clock className="h-4 w-4" />
      <span className="tabular-nums">
        {formatTime()}
      </span>
    </div>
  );
}
