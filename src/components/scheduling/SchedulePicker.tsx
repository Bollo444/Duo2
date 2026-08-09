import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, addHours, addDays, setHours, setMinutes } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Clock, Calendar as CalendarIcon, Sunrise, Moon, X } from 'lucide-react';

interface SchedulePickerProps {
  onSchedule: (date: Date) => void;
  onCancel: () => void;
  isOpen: boolean;
}

const QUICK_OPTIONS = [
  { label: 'In 1 hour', icon: Clock, getDate: () => addHours(new Date(), 1) },
  { label: 'Tomorrow morning', icon: Sunrise, getDate: () => setMinutes(setHours(addDays(new Date(), 1), 8), 0) },
  { label: 'Tomorrow evening', icon: Moon, getDate: () => setMinutes(setHours(addDays(new Date(), 1), 20), 0) },
];

export function SchedulePicker({ onSchedule, onCancel, isOpen }: SchedulePickerProps) {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedTime, setSelectedTime] = useState('09:00');
  const [showCalendar, setShowCalendar] = useState(false);

  const handleQuickOption = (getDate: () => Date) => {
    onSchedule(getDate());
  };

  const handleCustomSchedule = () => {
    if (!selectedDate) return;
    
    const [hours, minutes] = selectedTime.split(':').map(Number);
    const scheduledDate = setMinutes(setHours(selectedDate, hours), minutes);
    onSchedule(scheduledDate);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="absolute bottom-full left-0 right-0 mb-2 bg-card border border-border rounded-xl shadow-xl p-4 z-50"
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">Schedule Message</h3>
            <Button variant="ghost" size="icon" onClick={onCancel} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Quick Options */}
          <div className="space-y-2 mb-4">
            {QUICK_OPTIONS.map((option, index) => (
              <motion.button
                key={option.label}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 }}
                onClick={() => handleQuickOption(option.getDate)}
                className="w-full flex items-center gap-3 p-3 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors text-left"
              >
                <option.icon className="h-5 w-5 text-primary" />
                <div>
                  <span className="text-sm font-medium text-foreground">{option.label}</span>
                  <p className="text-xs text-muted-foreground">
                    {format(option.getDate(), 'EEE, MMM d · h:mm a')}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>

          {/* Custom Date/Time */}
          <div className="border-t border-border pt-4">
            <p className="text-sm text-muted-foreground mb-3">Or pick a custom time:</p>
            
            <div className="flex gap-2 mb-3">
              <Popover open={showCalendar} onOpenChange={setShowCalendar}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="flex-1 justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {selectedDate ? format(selectedDate, 'MMM d, yyyy') : 'Pick a date'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={(date) => {
                      setSelectedDate(date);
                      setShowCalendar(false);
                    }}
                    disabled={(date) => date < new Date()}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>

              <div className="relative">
                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="time"
                  value={selectedTime}
                  onChange={(e) => setSelectedTime(e.target.value)}
                  className="h-10 pl-9 pr-3 rounded-md border border-input bg-background text-sm"
                />
              </div>
            </div>

            <Button
              onClick={handleCustomSchedule}
              disabled={!selectedDate}
              className="w-full gradient-romantic"
            >
              Schedule for {selectedDate && selectedTime 
                ? format(setMinutes(setHours(selectedDate, parseInt(selectedTime.split(':')[0])), parseInt(selectedTime.split(':')[1])), 'MMM d · h:mm a')
                : 'selected time'
              }
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
