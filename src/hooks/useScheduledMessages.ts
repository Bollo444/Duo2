import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

interface ScheduledMessage {
  id: string;
  couple_id: string;
  sender_id: string;
  content: string | null;
  message_type: string;
  file_url: string | null;
  file_name: string | null;
  scheduled_for: string;
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export function useScheduledMessages() {
  const { couple, profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: scheduledMessages = [], isLoading } = useQuery({
    queryKey: ['scheduled-messages', couple?.id],
    queryFn: async () => {
      if (!couple) return [];
      
      const { data, error } = await supabase
        .from('scheduled_messages')
        .select('*')
        .eq('couple_id', couple.id)
        .eq('status', 'pending')
        .order('scheduled_for', { ascending: true });

      if (error) throw error;
      return data as ScheduledMessage[];
    },
    enabled: !!couple,
  });

  const scheduleMessage = useMutation({
    mutationFn: async ({
      content,
      scheduledFor,
      messageType = 'text',
      fileUrl,
      fileName,
    }: {
      content: string;
      scheduledFor: Date;
      messageType?: string;
      fileUrl?: string;
      fileName?: string;
    }) => {
      if (!couple || !profile) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('scheduled_messages')
        .insert({
          couple_id: couple.id,
          sender_id: profile.user_id,
          content,
          message_type: messageType,
          file_url: fileUrl,
          file_name: fileName,
          scheduled_for: scheduledFor.toISOString(),
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheduled-messages', couple?.id] });
      toast.success('Message scheduled!', {
        description: 'Your message will be sent at the scheduled time.',
      });
    },
    onError: () => {
      toast.error('Failed to schedule message');
    },
  });

  const cancelScheduledMessage = useMutation({
    mutationFn: async (messageId: string) => {
      const { error } = await supabase
        .from('scheduled_messages')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', messageId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheduled-messages', couple?.id] });
      toast.success('Scheduled message cancelled');
    },
    onError: () => {
      toast.error('Failed to cancel message');
    },
  });

  const updateScheduledMessage = useMutation({
    mutationFn: async ({
      messageId,
      content,
      scheduledFor,
    }: {
      messageId: string;
      content?: string;
      scheduledFor?: Date;
    }) => {
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (content !== undefined) updates.content = content;
      if (scheduledFor) updates.scheduled_for = scheduledFor.toISOString();

      const { error } = await supabase
        .from('scheduled_messages')
        .update(updates)
        .eq('id', messageId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheduled-messages', couple?.id] });
      toast.success('Scheduled message updated');
    },
    onError: () => {
      toast.error('Failed to update message');
    },
  });

  return {
    scheduledMessages,
    isLoading,
    scheduleMessage,
    cancelScheduledMessage,
    updateScheduledMessage,
    pendingCount: scheduledMessages.filter((m) => m.status === 'pending').length,
  };
}
