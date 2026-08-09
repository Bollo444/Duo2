import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSocketRoom } from '@/hooks/useSocket';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

interface Turn {
  id: string;
  story_id: string;
  user_id: string;
  content: string;
  turn_number: number;
  created_at: string;
}

interface Story {
  id: string;
  title: string;
  created_at: string;
}

/**
 * StoryViewPage Component
 * 
 * Demonstrates real-time socket integration:
 * - Auto-joins story room on mount
 * - Listens for turn-created events
 * - Automatically invalidates React Query data on real-time updates
 * - Shows AI thinking/progress events
 */
export function StoryViewPage() {
  const { storyId } = useParams<{ storyId: string }>();
  const queryClient = useQueryClient();
  const [aiStatus, setAiStatus] = useState<string | null>(null);

  // Connect to socket and join story room
  const { socket, isConnected } = useSocketRoom(storyId || null);

  // Fetch story data
  const { data: story, isLoading: storyLoading } = useQuery<Story>({
    queryKey: ['story', storyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stories')
        .select('*')
        .eq('id', storyId)
        .single();
      
      if (error || !data) throw error;
      return data;
    },
    enabled: !!storyId,
  });

  // Fetch turns
  const { data: turns, isLoading: turnsLoading } = useQuery<Turn[]>({
    queryKey: ['turns', storyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('turns')
        .select('*')
        .eq('story_id', storyId)
        .order('turn_number', { ascending: true });
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!storyId,
  });

  // Set up real-time listeners
  useEffect(() => {
    if (!socket || !storyId) return;

    // Listen for new turns created by other users
    socket.on('turn-created', (data: { storyId: string; turnId: string }) => {
      if (data.storyId === storyId) {
        console.log('[StoryView] New turn created:', data.turnId);
        // Invalidate turns query to refetch latest data
        queryClient.invalidateQueries({ queryKey: ['turns', storyId] });
        toast.success('New turn added!');
      }
    });

    // Listen for AI events
    socket.on('ai-thinking', () => {
      setAiStatus('AI is thinking...');
    });

    socket.on('ai-progress', (data: { progress: number; message: string }) => {
      setAiStatus(`${data.message} (${Math.round(data.progress)}%)`);
    });

    socket.on('ai-complete', () => {
      setAiStatus(null);
      queryClient.invalidateQueries({ queryKey: ['turns', storyId] });
      toast.success('AI generation complete!');
    });

    socket.on('ai-error', (data: { error: string }) => {
      setAiStatus(null);
      toast.error(`AI Error: ${data.error}`);
    });

    // Cleanup listeners
    return () => {
      socket.off('turn-created');
      socket.off('ai-thinking');
      socket.off('ai-progress');
      socket.off('ai-complete');
      socket.off('ai-error');
    };
  }, [socket, storyId, queryClient]);

  if (storyLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!story) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-muted-foreground">Story not found</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-4xl p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{story.title}</h1>
          <p className="text-sm text-muted-foreground">
            {turns?.length || 0} turns
          </p>
        </div>
        
        {/* Connection Status */}
        <div className="flex items-center gap-2">
          <div
            className={`h-2 w-2 rounded-full ${
              isConnected ? 'bg-green-500' : 'bg-red-500'
            }`}
          />
          <span className="text-xs text-muted-foreground">
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </div>

      {/* AI Status Banner */}
      {aiStatus && (
        <div className="mb-4 p-3 bg-primary/10 rounded-lg flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span className="text-sm text-primary">{aiStatus}</span>
        </div>
      )}

      {/* Turns List */}
      <div className="space-y-4">
        {turnsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : turns && turns.length > 0 ? (
          turns.map((turn) => (
            <div
              key={turn.id}
              className="p-4 rounded-lg border bg-card hover:bg-card/50 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Turn {turn.turn_number}
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(turn.created_at).toLocaleString()}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap">{turn.content}</p>
            </div>
          ))
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <p>No turns yet. Start the story!</p>
          </div>
        )}
      </div>

      {/* Manual Refresh Button */}
      <button
        onClick={() => queryClient.invalidateQueries({ queryKey: ['turns', storyId] })}
        className="mt-4 flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
      >
        <RefreshCw className="h-4 w-4" />
        Refresh
      </button>
    </div>
  );
}

export default StoryViewPage;
