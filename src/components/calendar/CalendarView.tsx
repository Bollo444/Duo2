import { useState } from 'react';
import { useCalendarEvents } from '@/hooks/useCalendarEvents';
import { EventForm } from './EventForm';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Calendar, Plus, MapPin, Trash2, Edit2, Check, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, isToday, isTomorrow, isPast, isSameDay } from 'date-fns';
import { toast } from 'sonner';

export function CalendarView() {
  const { events, loading, deleteEvent, toggleComplete } = useCalendarEvents();
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventToEdit, setEventToEdit] = useState<ReturnType<typeof useCalendarEvents>['events'][number] | null>(null);
  const [eventToDelete, setEventToDelete] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());

  const handleEdit = (event: ReturnType<typeof useCalendarEvents>['events'][number]) => {
    setEventToEdit(event);
    setShowEventForm(true);
  };

  const handleDelete = async () => {
    if (!eventToDelete) return;

    try {
      await deleteEvent(eventToDelete);
      toast.success('Event deleted');
      setEventToDelete(null);
    } catch (error) {
      toast.error('Failed to delete event');
    }
  };

  const handleToggleComplete = async (id: string, completed: boolean) => {
    try {
      await toggleComplete(id, completed);
      toast.success(completed ? 'Event completed! 🎉' : 'Event marked as incomplete');
    } catch (error) {
      toast.error('Failed to update event');
    }
  };

  const groupedEvents = (events || []).reduce((groups, event) => {
    if (!event.event_date) return groups;
    try {
      const date = new Date(event.event_date);
      const dateKey = format(date, 'yyyy-MM-dd');

      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(event);
    } catch (e) {
      console.error('Invalid date for event:', event);
    }
    return groups;
  }, {} as Record<string, ReturnType<typeof useCalendarEvents>['events'][number][]>);

  const sortedDates = Object.keys(groupedEvents).sort();

  const getDateLabel = (dateStr: string) => {
    const date = new Date(dateStr);
    if (isToday(date)) return 'Today';
    if (isTomorrow(date)) return 'Tomorrow';
    return format(date, 'EEEE, MMMM d, yyyy');
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <Calendar className="h-12 w-12 animate-pulse text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading calendar...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-elegant text-2xl font-semibold text-foreground flex items-center gap-2">
              <Calendar className="h-6 w-6 text-primary" />
              Shared Calendar
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {events.length} {events.length === 1 ? 'event' : 'events'} planned
            </p>
          </div>
          <Button onClick={() => {
            setEventToEdit(null);
            setShowEventForm(true);
          }} className="gradient-romantic">
            <Plus className="h-4 w-4 mr-2" />
            Add Event
          </Button>
        </div>

        {/* Events List */}
        {sortedDates.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-xl p-12 text-center"
          >
            <Calendar className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
            <h3 className="font-medium text-lg mb-2">No events yet</h3>
            <p className="text-muted-foreground mb-6">
              Start planning your special moments together
            </p>
            <Button onClick={() => setShowEventForm(true)} className="gradient-romantic">
              <Plus className="h-4 w-4 mr-2" />
              Create Your First Event
            </Button>
          </motion.div>
        ) : (
          <div className="space-y-6">
            <AnimatePresence mode="popLayout">
              {sortedDates.map((dateKey) => {
                const dayEvents = groupedEvents[dateKey];
                const date = new Date(dateKey);
                const isDatePast = isPast(date) && !isToday(date);

                return (
                  <motion.div
                    key={dateKey}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="space-y-3"
                  >
                    <div className={`flex items-center gap-2 ${isDatePast ? 'opacity-60' : ''}`}>
                      <h3 className="font-medium text-foreground">
                        {getDateLabel(dateKey)}
                      </h3>
                      {isDatePast && (
                        <Badge variant="secondary" className="text-xs">
                          Past
                        </Badge>
                      )}
                    </div>

                    <div className="space-y-2">
                      {dayEvents.map((event) => (
                        <motion.div
                          key={event.id}
                          layout
                          whileHover={{ scale: 1.01 }}
                          className={`glass-card rounded-lg p-4 ${event.is_completed ? 'opacity-60' : ''}`}
                          style={{ borderLeft: `4px solid ${event.color}` }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-xl">{event.icon}</span>
                                <h4 className={`font-medium break-words [overflow-wrap:anywhere] ${event.is_completed ? 'line-through' : ''}`}>
                                  {event.title}
                                </h4>
                                {event.is_completed && (
                                  <Badge variant="secondary" className="text-xs">
                                    <Check className="h-3 w-3 mr-1" />
                                    Done
                                  </Badge>
                                )}
                              </div>

                              {event.description && (
                                <p className="text-sm text-muted-foreground mb-2 break-words [overflow-wrap:anywhere]">
                                  {event.description}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                {!event.is_all_day && (
                                  <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {format(new Date(event.event_date), 'h:mm a')}
                                    {event.end_date && ` - ${format(new Date(event.end_date), 'h:mm a')}`}
                                  </span>
                                )}
                                {event.location && (
                                  <span className="flex items-center gap-1 min-w-0">
                                    <MapPin className="h-3 w-3 shrink-0" />
                                    <span className="break-words [overflow-wrap:anywhere]">{event.location}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleToggleComplete(event.id, !event.is_completed)}
                              >
                                <Check className={`h-4 w-4 ${event.is_completed ? 'text-green-500' : ''}`} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleEdit(event)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive"
                                onClick={() => setEventToDelete(event.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      <EventForm
        key={eventToEdit?.id || (showEventForm ? 'new' : 'none')}
        isOpen={showEventForm}
        onClose={() => {
          setShowEventForm(false);
          setEventToEdit(null);
        }}
        eventToEdit={eventToEdit}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!eventToDelete} onOpenChange={() => setEventToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Event?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This event will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
