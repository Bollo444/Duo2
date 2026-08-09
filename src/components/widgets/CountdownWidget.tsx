import { useState, useEffect } from 'react';
import { differenceInDays, differenceInHours, differenceInMinutes, isPast } from 'date-fns';
import { Heart, Clock } from 'lucide-react';

interface CountdownWidgetProps {
  targetDate: string;
  label: string;
}

export function CountdownWidget({ targetDate, label }: CountdownWidgetProps) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0 });

  useEffect(() => {
    const calculateTimeLeft = () => {
      const target = new Date(targetDate);
      const now = new Date();

      if (isPast(target)) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0 });
        return;
      }

      const days = differenceInDays(target, now);
      const hours = differenceInHours(target, now) % 24;
      const minutes = differenceInMinutes(target, now) % 60;

      setTimeLeft({ days, hours, minutes });
    };

    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 60000);

    return () => clearInterval(interval);
  }, [targetDate]);

  if (timeLeft.days === 0 && timeLeft.hours === 0 && timeLeft.minutes === 0) {
    return null;
  }

  return (
    <div className="flex items-center justify-center gap-4 py-2">
      <div className="flex items-center gap-2 text-primary">
        <Heart className="h-4 w-4 animate-pulse-heart fill-current" />
        <span className="text-sm font-medium">{label}</span>
      </div>

      <div className="flex items-center gap-3">
        <TimeUnit value={timeLeft.days} unit="d" />
        <TimeUnit value={timeLeft.hours} unit="h" />
        <TimeUnit value={timeLeft.minutes} unit="m" />
      </div>
    </div>
  );
}

function TimeUnit({ value, unit }: { value: number; unit: string }) {
  return (
    <div className="flex items-baseline gap-0.5">
      <span className="text-lg font-bold text-foreground">{value}</span>
      <span className="text-xs text-muted-foreground">{unit}</span>
    </div>
  );
}
