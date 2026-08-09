import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Heart, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export function NudgeButton() {
  const { couple, profile } = useAuth();
  const [sending, setSending] = useState(false);
  const [recentlySent, setRecentlySent] = useState(false);

  const sendNudge = async () => {
    if (!couple || !profile || recentlySent) return;

    setSending(true);
    try {
      // Insert nudge
      await supabase.from('nudges').insert({
        couple_id: couple.id,
        sender_id: profile.user_id,
      });

      // Also insert a nudge message for the chat
      await supabase.from('messages').insert({
        couple_id: couple.id,
        sender_id: profile.user_id,
        message_type: 'nudge',
        content: 'sent a nudge',
      });

      toast.success('Nudge sent! 💕');
      setRecentlySent(true);
      
      // Cooldown for 30 seconds
      setTimeout(() => setRecentlySent(false), 30000);
    } catch (err) {
      toast.error('Failed to send nudge');
    } finally {
      setSending(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={sendNudge}
      disabled={sending || recentlySent}
      className={`relative ${
        recentlySent
          ? 'text-primary'
          : 'text-muted-foreground hover:text-primary'
      }`}
    >
      {sending ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : (
        <Heart
          className={`h-5 w-5 transition-all ${
            recentlySent ? 'fill-primary animate-pulse-heart' : ''
          }`}
        />
      )}
      {recentlySent && (
        <span className="absolute -top-1 -right-1 w-2 h-2 bg-primary rounded-full animate-pulse" />
      )}
    </Button>
  );
}
