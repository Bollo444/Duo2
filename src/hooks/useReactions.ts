import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useSyncSetting } from '@/hooks/useSyncSetting';

interface Reaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export function useReactions(messageId: string) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const { syncEnabled } = useSyncSetting();

  const { data: reactions = [], isLoading } = useQuery({
    queryKey: ['reactions', messageId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('message_reactions')
        .select('*')
        .eq('message_id', messageId);

      if (error) throw error;
      return data as Reaction[];
    },
  });

  // Subscribe to realtime updates for this message's reactions ONLY if sync is enabled
  useEffect(() => {
    if (!syncEnabled) return;

    const channel = supabase
      .channel(`message_reactions:${messageId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'message_reactions',
          filter: `message_id=eq.${messageId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['reactions', messageId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [messageId, queryClient, syncEnabled]);

  const addReaction = useMutation({
    mutationFn: async (emoji: string) => {
      if (!profile) throw new Error('Not authenticated');
      
      const { error } = await supabase
        .from('message_reactions')
        .insert({
          message_id: messageId,
          user_id: profile.user_id,
          emoji,
        });

      if (error) throw error;
    },
    onMutate: async (emoji) => {
      await queryClient.cancelQueries({ queryKey: ['reactions', messageId] });
      
      const previousReactions = queryClient.getQueryData<Reaction[]>(['reactions', messageId]);
      
      queryClient.setQueryData<Reaction[]>(['reactions', messageId], (old = []) => [
        ...old,
        {
          id: `temp-${Date.now()}`,
          message_id: messageId,
          user_id: profile?.user_id || '',
          emoji,
          created_at: new Date().toISOString(),
        },
      ]);

      return { previousReactions };
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['reactions', messageId], context?.previousReactions);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['reactions', messageId] });
    },
  });

  const removeReaction = useMutation({
    mutationFn: async (emoji: string) => {
      if (!profile) throw new Error('Not authenticated');
      
      const { error } = await supabase
        .from('message_reactions')
        .delete()
        .eq('message_id', messageId)
        .eq('user_id', profile.user_id)
        .eq('emoji', emoji);

      if (error) throw error;
    },
    onMutate: async (emoji) => {
      await queryClient.cancelQueries({ queryKey: ['reactions', messageId] });
      
      const previousReactions = queryClient.getQueryData<Reaction[]>(['reactions', messageId]);
      
      queryClient.setQueryData<Reaction[]>(['reactions', messageId], (old = []) =>
        old.filter((r) => !(r.user_id === profile?.user_id && r.emoji === emoji))
      );

      return { previousReactions };
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['reactions', messageId], context?.previousReactions);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['reactions', messageId] });
    },
  });

  const toggleReaction = async (emoji: string) => {
    const hasReacted = reactions.some(
      (r) => r.user_id === profile?.user_id && r.emoji === emoji
    );

    if (hasReacted) {
      await removeReaction.mutateAsync(emoji);
    } else {
      await addReaction.mutateAsync(emoji);
    }
  };

  const hasUserReacted = (emoji: string) =>
    reactions.some((r) => r.user_id === profile?.user_id && r.emoji === emoji);

  const groupedReactions = reactions.reduce<Record<string, string[]>>((acc, r) => {
    if (!acc[r.emoji]) acc[r.emoji] = [];
    acc[r.emoji].push(r.user_id);
    return acc;
  }, {});

  return {
    reactions,
    groupedReactions,
    isLoading,
    toggleReaction,
    hasUserReacted,
    isToggling: addReaction.isPending || removeReaction.isPending,
  };
}
