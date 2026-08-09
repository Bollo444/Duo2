import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

interface CalendarEvent {
  id: string;
  couple_id: string;
  created_by: string;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  location: string | null;
  event_type: string;
  icon: string;
  color: string;
  is_all_day: boolean;
  reminder_minutes: number | null;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

export function useCalendarEvents() {
  const { couple } = useAuth();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = useCallback(async () => {
    if (!couple) return;

    try {
      const { data, error } = await supabase
        .from('calendar_events')
        .select('*')
        .eq('couple_id', couple.id)
        .order('event_date', { ascending: true });

      if (error) throw error;
      setEvents((data as unknown as CalendarEvent[]) || []);
    } catch (error) {
      console.error('Error fetching events:', error);
    } finally {
      setLoading(false);
    }
  }, [couple]);

  useEffect(() => {
    if (!couple) {
      setLoading(false);
      return;
    }

    fetchEvents();

    // Subscribe to realtime changes
    const channel = supabase
      .channel('calendar_events_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'calendar_events',
          filter: `couple_id=eq.${couple.id}`,
        },
        () => {
          fetchEvents();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [couple, fetchEvents]);

  const createEvent = async (event: Omit<CalendarEvent, 'id' | 'couple_id' | 'created_by' | 'created_at' | 'updated_at'>) => {
    if (!couple) return null;

    const { data, error } = await supabase
      .from('calendar_events')
      .insert({
        couple_id: couple.id,
        ...event,
      })
      .select()
      .single();

    if (error) throw error;
    return data as unknown as CalendarEvent;
  };

  const updateEvent = async (id: string, updates: Partial<CalendarEvent>) => {
    const { data, error } = await supabase
      .from('calendar_events')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as unknown as CalendarEvent;
  };

  const deleteEvent = async (id: string) => {
    const { error } = await supabase
      .from('calendar_events')
      .delete()
      .eq('id', id);

    if (error) throw error;
  };

  const toggleComplete = async (id: string, isCompleted: boolean) => {
    return updateEvent(id, { is_completed: isCompleted });
  };

  return {
    events,
    loading,
    createEvent,
    updateEvent,
    deleteEvent,
    toggleComplete,
    refetch: fetchEvents,
  };
}
