import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

interface TodoList {
  id: string;
  couple_id: string;
  name: string;
  icon: string;
  color: string;
  is_archived: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface TodoItem {
  id: string;
  list_id: string;
  content: string;
  is_completed: boolean;
  completed_by: string | null;
  completed_at: string | null;
  due_date: string | null;
  priority: number;
  position: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export function useTodoLists() {
  const { couple, profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: lists = [], isLoading: listsLoading } = useQuery({
    queryKey: ['todo-lists', couple?.id],
    queryFn: async () => {
      if (!couple) return [];
      
      const { data, error } = await supabase
        .from('todo_lists')
        .select('*')
        .eq('couple_id', couple.id)
        .eq('is_archived', false)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return data as TodoList[];
    },
    enabled: !!couple,
  });

  const createList = useMutation({
    mutationFn: async ({ name, icon = '📝', color = '#8B5CF6' }: { name: string; icon?: string; color?: string }) => {
      if (!couple || !profile) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('todo_lists')
        .insert({
          couple_id: couple.id,
          name,
          icon,
          color,
          created_by: profile.user_id,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['todo-lists', couple?.id] });
      toast.success('List created!');
    },
    onError: () => {
      toast.error('Failed to create list');
    },
  });

  const updateList = useMutation({
    mutationFn: async ({ listId, ...updates }: { listId: string; name?: string; icon?: string; color?: string }) => {
      const { error } = await supabase
        .from('todo_lists')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', listId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['todo-lists', couple?.id] });
    },
  });

  const archiveList = useMutation({
    mutationFn: async (listId: string) => {
      const { error } = await supabase
        .from('todo_lists')
        .update({ is_archived: true, updated_at: new Date().toISOString() })
        .eq('id', listId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['todo-lists', couple?.id] });
      toast.success('List archived');
    },
  });

  return {
    lists,
    listsLoading,
    createList,
    updateList,
    archiveList,
  };
}

export function useTodoItems(listId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: items = [], isLoading: itemsLoading } = useQuery({
    queryKey: ['todo-items', listId],
    queryFn: async () => {
      if (!listId) return [];
      
      const { data, error } = await supabase
        .from('todo_items')
        .select('*')
        .eq('list_id', listId)
        .order('position', { ascending: true });

      if (error) throw error;
      return data as TodoItem[];
    },
    enabled: !!listId,
  });

  const addItem = useMutation({
    mutationFn: async ({ content, dueDate, priority = 0 }: { content: string; dueDate?: string; priority?: number }) => {
      if (!listId || !profile) throw new Error('Not authenticated');

      const maxPosition = items.length > 0 ? Math.max(...items.map((i) => i.position)) : -1;

      const { data, error } = await supabase
        .from('todo_items')
        .insert({
          list_id: listId,
          content,
          due_date: dueDate,
          priority,
          position: maxPosition + 1,
          created_by: profile.user_id,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onMutate: async ({ content }) => {
      await queryClient.cancelQueries({ queryKey: ['todo-items', listId] });
      const previousItems = queryClient.getQueryData<TodoItem[]>(['todo-items', listId]);

      queryClient.setQueryData<TodoItem[]>(['todo-items', listId], (old = []) => [
        ...old,
        {
          id: `temp-${Date.now()}`,
          list_id: listId!,
          content,
          is_completed: false,
          completed_by: null,
          completed_at: null,
          due_date: null,
          priority: 0,
          position: old.length,
          created_by: profile?.user_id || '',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);

      return { previousItems };
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['todo-items', listId], context?.previousItems);
      toast.error('Failed to add item');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['todo-items', listId] });
    },
  });

  const toggleItem = useMutation({
    mutationFn: async ({ itemId, isCompleted }: { itemId: string; isCompleted: boolean }) => {
      const { error } = await supabase
        .from('todo_items')
        .update({
          is_completed: isCompleted,
          completed_by: isCompleted ? profile?.user_id : null,
          completed_at: isCompleted ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', itemId);

      if (error) throw error;
    },
    onMutate: async ({ itemId, isCompleted }) => {
      await queryClient.cancelQueries({ queryKey: ['todo-items', listId] });
      const previousItems = queryClient.getQueryData<TodoItem[]>(['todo-items', listId]);

      queryClient.setQueryData<TodoItem[]>(['todo-items', listId], (old = []) =>
        old.map((item) =>
          item.id === itemId
            ? {
                ...item,
                is_completed: isCompleted,
                completed_by: isCompleted ? profile?.user_id || null : null,
                completed_at: isCompleted ? new Date().toISOString() : null,
              }
            : item
        )
      );

      return { previousItems };
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['todo-items', listId], context?.previousItems);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['todo-items', listId] });
    },
  });

  const deleteItem = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase.from('todo_items').delete().eq('id', itemId);
      if (error) throw error;
    },
    onMutate: async (itemId) => {
      await queryClient.cancelQueries({ queryKey: ['todo-items', listId] });
      const previousItems = queryClient.getQueryData<TodoItem[]>(['todo-items', listId]);

      queryClient.setQueryData<TodoItem[]>(['todo-items', listId], (old = []) =>
        old.filter((item) => item.id !== itemId)
      );

      return { previousItems };
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['todo-items', listId], context?.previousItems);
      toast.error('Failed to delete item');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['todo-items', listId] });
    },
  });

  const updateItemPosition = useMutation({
    mutationFn: async ({ itemId, newPosition }: { itemId: string; newPosition: number }) => {
      const { error } = await supabase
        .from('todo_items')
        .update({ position: newPosition, updated_at: new Date().toISOString() })
        .eq('id', itemId);

      if (error) throw error;
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['todo-items', listId] });
    },
  });

  const completedCount = items.filter((i) => i.is_completed).length;
  const totalCount = items.length;
  const progress = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  return {
    items,
    itemsLoading,
    addItem,
    toggleItem,
    deleteItem,
    updateItemPosition,
    completedCount,
    totalCount,
    progress,
  };
}
