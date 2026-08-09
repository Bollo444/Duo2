import { useState } from 'react';
import { useCalendarEvents } from '@/hooks/useCalendarEvents';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Calendar, Loader2, MapPin } from 'lucide-react';
import { toast } from 'sonner';

const EVENT_TYPES = [
  { value: 'general', label: 'General', icon: '📅' },
  { value: 'date', label: 'Date Night', icon: '💑' },
  { value: 'anniversary', label: 'Anniversary', icon: '💝' },
  { value: 'reminder', label: 'Reminder', icon: '⏰' },
  { value: 'birthday', label: 'Birthday', icon: '🎂' },
  { value: 'trip', label: 'Trip', icon: '✈️' },
];

const COLORS = [
  '#8B5CF6', // Purple
  '#EC4899', // Pink
  '#F59E0B', // Amber
  '#10B981', // Green
  '#3B82F6', // Blue
  '#EF4444', // Red
];

interface EventFormProps {
  isOpen: boolean;
  onClose: () => void;
  eventToEdit?: ReturnType<typeof useCalendarEvents>['events'][number];
}

export function EventForm({ isOpen, onClose, eventToEdit }: EventFormProps) {
  const { profile } = useAuth();
  const { createEvent, updateEvent } = useCalendarEvents();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    title: eventToEdit?.title || '',
    description: eventToEdit?.description || '',
    event_date: eventToEdit?.event_date ? eventToEdit.event_date.split('T')[0] : '',
    event_time: eventToEdit?.event_date ? new Date(eventToEdit.event_date).toTimeString().split(' ')[0].slice(0, 5) : '12:00',
    end_date: eventToEdit?.end_date ? eventToEdit.end_date.split('T')[0] : '',
    end_time: eventToEdit?.end_date ? new Date(eventToEdit.end_date).toTimeString().split(' ')[0].slice(0, 5) : '13:00',
    location: eventToEdit?.location || '',
    event_type: eventToEdit?.event_type || 'general',
    color: eventToEdit?.color || COLORS[0],
    is_all_day: eventToEdit?.is_all_day || false,
    reminder_minutes: eventToEdit?.reminder_minutes?.toString() || '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.event_date) {
      toast.error('Title and date are required');
      return;
    }

    setLoading(true);
    try {
      const eventDateTime = formData.is_all_day
        ? new Date(formData.event_date).toISOString()
        : new Date(`${formData.event_date}T${formData.event_time || '00:00'}`).toISOString();

      const endDateTime = formData.end_date
        ? formData.is_all_day
          ? new Date(formData.end_date).toISOString()
          : new Date(`${formData.end_date}T${formData.end_time || '23:59'}`).toISOString()
        : null;

      const eventType = EVENT_TYPES.find(t => t.value === formData.event_type);

      const eventData = {
        title: formData.title,
        description: formData.description || null,
        event_date: eventDateTime,
        end_date: endDateTime,
        location: formData.location || null,
        event_type: formData.event_type,
        icon: eventType?.icon || '📅',
        color: formData.color,
        is_all_day: formData.is_all_day,
        reminder_minutes: formData.reminder_minutes ? parseInt(formData.reminder_minutes) : null,
        is_completed: false,
      };

      if (eventToEdit) {
        await updateEvent(eventToEdit.id, eventData);
        toast.success('Event updated!');
      } else {
        await createEvent(eventData);
        toast.success('Event created!');
      }

      onClose();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error('Failed to save event: ' + errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{eventToEdit ? 'Edit Event' : 'Create Event'}</DialogTitle>
          <DialogDescription>
            {eventToEdit ? 'Update your calendar event' : 'Add a new event to your shared calendar'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Title *</Label>
            <Input
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Dinner date, Movie night..."
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Add more details..."
              rows={3}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Event Type</Label>
              <Select value={formData.event_type} onValueChange={(value) => setFormData({ ...formData, event_type: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.icon} {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Color</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setFormData({ ...formData, color })}
                    className={`w-8 h-8 flex-shrink-0 rounded-full transition-transform ${formData.color === color ? 'ring-2 ring-offset-2 ring-primary scale-110' : ''
                      }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Date *</Label>
            <Input
              type="date"
              value={formData.event_date}
              onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
              required
            />
          </div>

          <div className="flex items-center justify-between">
            <Label>All day event</Label>
            <Switch
              checked={formData.is_all_day}
              onCheckedChange={(checked) => setFormData({ ...formData, is_all_day: checked })}
            />
          </div>

          {!formData.is_all_day && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Start Time</Label>
                <Input
                  type="time"
                  value={formData.event_time}
                  onChange={(e) => setFormData({ ...formData, event_time: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>End Time</Label>
                <Input
                  type="time"
                  value={formData.end_time}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Location
            </Label>
            <Input
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              placeholder="Restaurant, Park..."
            />
          </div>

          <div className="space-y-2">
            <Label>Reminder</Label>
            <Select value={formData.reminder_minutes} onValueChange={(value) => setFormData({ ...formData, reminder_minutes: value })}>
              <SelectTrigger>
                <SelectValue placeholder="No reminder" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">No reminder</SelectItem>
                <SelectItem value="15">15 minutes before</SelectItem>
                <SelectItem value="30">30 minutes before</SelectItem>
                <SelectItem value="60">1 hour before</SelectItem>
                <SelectItem value="1440">1 day before</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="gradient-romantic">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : eventToEdit ? 'Update' : 'Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
