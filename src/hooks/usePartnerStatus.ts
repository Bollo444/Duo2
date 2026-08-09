// File created: 2026-02-19T07:55:00-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace

import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export function usePartnerStatus() {
      const { couple, profile } = useAuth();
      const [isPartnerTyping, setIsPartnerTyping] = useState(false);
      const [isPartnerRecording, setIsPartnerRecording] = useState(false);
      const [isPartnerOnline, setIsPartnerOnline] = useState(false);

      useEffect(() => {
            if (!couple || !profile) return;

            const channel = supabase.channel(`presence:${couple.id}`, {
                  config: {
                        presence: {
                              key: profile.user_id,
                        },
                  },
            });

            let typingTimeout: NodeJS.Timeout;

            channel
                  .on('presence', { event: 'sync' }, () => {
                        const state = channel.presenceState();
                        const partnerId = couple.user1_id === profile.user_id ? couple.user2_id : couple.user1_id;
                        setIsPartnerOnline(!!state[partnerId]);
                  })
                  .on('presence', { event: 'join' }, ({ newPresences }) => {
                        const partnerId = couple.user1_id === profile.user_id ? couple.user2_id : couple.user1_id;
                        if (newPresences.some(p => p.presence_ref.includes(partnerId) || (p as { key: string }).key === partnerId)) {
                              setIsPartnerOnline(true);
                        }
                  })
                  .on('presence', { event: 'leave' }, ({ leftPresences }) => {
                        const partnerId = couple.user1_id === profile.user_id ? couple.user2_id : couple.user1_id;
                        if (leftPresences.some(p => p.presence_ref.includes(partnerId) || (p as { key: string }).key === partnerId)) {
                              setIsPartnerOnline(false);
                        }
                  })
                  .on('broadcast', { event: 'typing' }, ({ payload }) => {
                        if (payload.user_id !== profile.user_id) {
                              setIsPartnerRecording(false);
                              setIsPartnerTyping(true);

                              if (typingTimeout) clearTimeout(typingTimeout);
                              typingTimeout = setTimeout(() => setIsPartnerTyping(false), 3000);
                        }
                  })
                  .on('broadcast', { event: 'recording' }, ({ payload }) => {
                        if (payload.user_id !== profile.user_id) {
                              setIsPartnerTyping(false);
                              setIsPartnerRecording(payload.isRecording);
                        }
                  })
                  .subscribe(async (status) => {
                        if (status === 'SUBSCRIBED') {
                              await channel.track({
                                    user_id: profile.user_id,
                                    online_at: new Date().toISOString(),
                              });
                        }
                  });

            return () => {
                  if (typingTimeout) clearTimeout(typingTimeout);
                  supabase.removeChannel(channel);
            };
      }, [couple, profile]);

      return { isPartnerTyping, isPartnerRecording, isPartnerOnline };
}
