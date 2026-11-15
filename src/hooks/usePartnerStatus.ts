// Presence is server-authoritative: a user is online while at least one
// authenticated socket is connected (plus a short grace period for reloads).
// The hook reads `/api/presence` for the initial state and then follows the
// `presence:update` socket events, so it never reports a stale "online".

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, globalSocket, supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

interface PresencePayload {
  user_id?: string | null;
  online?: boolean;
  last_seen_at?: string | null;
}

const POLL_MS = 60_000;

export function usePartnerStatus() {
  const { couple, profile } = useAuth();
  const [isPartnerTyping, setIsPartnerTyping] = useState(false);
  const [isPartnerRecording, setIsPartnerRecording] = useState(false);
  const [isPartnerOnline, setIsPartnerOnline] = useState(false);
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);

  const partnerId = couple
    ? couple.user1_id === profile?.user_id
      ? couple.user2_id
      : couple.user1_id
    : null;

  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const partnerIdRef = useRef<string | null>(partnerId);
  partnerIdRef.current = partnerId;

  const applyPresence = useCallback((payload: PresencePayload) => {
    if (!payload || payload.user_id !== partnerIdRef.current) return;
    setIsPartnerOnline(Boolean(payload.online));
    if (payload.last_seen_at !== undefined) setLastSeenAt(payload.last_seen_at ?? null);
  }, []);

  const refresh = useCallback(async () => {
    if (!partnerIdRef.current) return;
    const res = await apiRequest<{ online: boolean; last_seen_at: string | null }>('/api/presence');
    if (!res.ok || !res.data) return;
    setIsPartnerOnline(Boolean(res.data.online));
    setLastSeenAt(res.data.last_seen_at ?? null);
  }, []);

  // Initial + periodic state, and a refetch whenever the socket reconnects.
  useEffect(() => {
    if (!partnerId) return;
    setIsPartnerOnline(false);
    setLastSeenAt(null);
    void refresh();

    const onConnect = () => {
      void refresh();
    };
    const onPresence = (payload: PresencePayload) => applyPresence(payload);

    globalSocket.on('connect', onConnect);
    globalSocket.on('presence:update', onPresence);
    const timer = setInterval(() => {
      void refresh();
    }, POLL_MS);

    return () => {
      globalSocket.off('connect', onConnect);
      globalSocket.off('presence:update', onPresence);
      clearInterval(timer);
    };
  }, [partnerId, refresh, applyPresence]);

  // Typing / recording still travel over the couple broadcast channel.
  useEffect(() => {
    if (!couple || !profile) return;

    const channel = supabase.channel(`presence:${couple.id}`, {
      config: { presence: { key: profile.user_id } },
    });

    channel
      .on('broadcast', { event: 'typing' }, ({ payload }: { payload: { user_id?: string } }) => {
        if (payload?.user_id && payload.user_id !== profile.user_id) {
          setIsPartnerRecording(false);
          setIsPartnerTyping(true);
          if (typingTimeout.current) clearTimeout(typingTimeout.current);
          typingTimeout.current = setTimeout(() => setIsPartnerTyping(false), 3000);
        }
      })
      .on('broadcast', { event: 'recording' }, ({ payload }: { payload: { user_id?: string; isRecording?: boolean } }) => {
        if (payload?.user_id && payload.user_id !== profile.user_id) {
          setIsPartnerTyping(false);
          setIsPartnerRecording(Boolean(payload.isRecording));
        }
      })
      .subscribe();

    return () => {
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
      supabase.removeChannel(channel);
    };
  }, [couple, profile]);

  return { isPartnerTyping, isPartnerRecording, isPartnerOnline, lastSeenAt };
}

/** "just now" / "3m ago" / "2h ago" / a date, for the last-seen line. */
export function formatLastSeen(iso: string | null): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)}d ago`;
  return new Date(then).toLocaleDateString();
}
