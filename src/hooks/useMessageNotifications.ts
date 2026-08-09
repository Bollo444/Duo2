import { useEffect } from 'react';
import { useAuth } from './useAuth';
import { useSocket } from './useSocket';
import { useSyncSetting } from '@/hooks/useSyncSetting';
import { supabase } from '@/integrations/supabase/client';
import { sendPartnerNotification, requestNotificationPermission } from '@/lib/notifications';
import { toast } from 'sonner';

/**
 * Hook that watches for new messages & alerts in the couple's chat
 * and triggers sound, haptic vibration, browser notifications,
 * and PWA Service Worker push alerts.
 */
export function useMessageNotifications() {
  const { couple, profile, partner } = useAuth();
  const { socket } = useSocket({ autoConnect: false });
  const { syncEnabled } = useSyncSetting();

  // Auto-request permission on mount if default
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  useEffect(() => {
    if (!couple || !profile) return;
    if (!syncEnabled) return;

    // Subscribe to new messages in the couple
    const channel = supabase
      .channel('push-notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          const newMsg = payload.new as { sender_id: string; content?: string; message_type?: string };

          // Only notify if the message is from the partner (not us)
          if (newMsg.sender_id !== profile.user_id) {
            const preview = newMsg.message_type === 'image' ? '📸 Sent you a photo' :
                           newMsg.message_type === 'voice' ? '🎤 Sent a voice message' :
                           newMsg.message_type === 'video' ? '📹 Sent a video' :
                           newMsg.content ? newMsg.content.slice(0, 100) : 'New message';

            const partnerName = partner?.display_name || partner?.username || 'Partner';
            const partnerAvatar = partner?.avatar_url || '💕';

            // Trigger PWA push / system notification + chime sound + vibration + quick pop-up overlay
            sendPartnerNotification(`💕 ${partnerName}`, preview, '/', {
              avatar: partnerAvatar,
              senderName: partnerName,
            });

            // In-app toast
            toast(`💕 ${partnerName}: ${preview}`, {
              duration: 4000,
            });

            if (socket) {
              socket.emit('notify:message', {
                coupleId: couple.id,
                senderId: newMsg.sender_id,
                senderName: partnerName,
                preview,
              });
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [couple, profile, partner, socket, syncEnabled]);
}
