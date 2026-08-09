// File created: 2026-02-19T04:49:04-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: WebRTC Video Call Hook – Handles signaling via Supabase and peer connection.

import { useEffect, useRef, useState } from 'react';
import Peer from 'simple-peer';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

export type CallState = 'idle' | 'calling' | 'receiving' | 'connected' | 'ended';

export function useVideoCall() {
      const { couple, profile } = useAuth();
      const [stream, setStream] = useState<MediaStream | null>(null);
      const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
      const [callState, setCallState] = useState<CallState>('idle');

      const peerRef = useRef<Peer.Instance | null>(null);
      const localVideoRef = useRef<HTMLVideoElement>(null);
      const remoteVideoRef = useRef<HTMLVideoElement>(null);

      useEffect(() => {
            if (!couple || !profile) return;

            // Listen for incoming signals
            const channel = supabase
                  .channel(`signaling:${couple.id}`)
                  .on(
                        'postgres_changes',
                        {
                              event: 'INSERT',
                              schema: 'public',
                              table: 'webrtc_signals',
                              filter: `couple_id=eq.${couple.id}`,
                        },
                        async (payload) => {
                              const signal = payload.new;
                              if (signal.sender_id === profile.user_id) return;

                              console.log('Received signal:', signal.type);

                              if (signal.type === 'offer' && callState === 'idle') {
                                    setCallState('receiving');
                                    // We'll wait for user to accept before answering
                              } else if (signal.type === 'answer' && peerRef.current) {
                                    peerRef.current.signal(signal.signal_data);
                              } else if (signal.type === 'candidate' && peerRef.current) {
                                    peerRef.current.signal(signal.signal_data);
                              }
                        }
                  )
                  .subscribe();

            return () => {
                  supabase.removeChannel(channel);
                  endCall();
            };
      }, [couple, profile, callState, endCall]);

      const startCall = async () => {
            try {
                  const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                  setStream(mediaStream);
                  setCallState('calling');

                  const peer = new Peer({
                        initiator: true,
                        trickle: false,
                        stream: mediaStream,
                        config: {
                              iceServers: [
                                    { urls: 'stun:stun.l.google.com:19302' },
                                    { urls: 'stun:stun1.l.google.com:19302' },
                                    { urls: 'stun:stun2.l.google.com:19302' },
                                    { urls: 'stun:stun3.l.google.com:19302' },
                                    { urls: 'stun:stun4.l.google.com:19302' },
                              ]
                        }
                  });

                  peer.on('signal', (data) => {
                        sendSignal('offer', data);
                  });

                  peer.on('stream', (remoteStream) => {
                        setRemoteStream(remoteStream);
                        setCallState('connected');
                  });

                  peer.on('error', (err) => {
                        console.error('Peer error:', err);
                        toast.error('Call connection failed');
                        endCall();
                  });

                  peerRef.current = peer;
            } catch (err: unknown) {
                  const isDenied = (err as { name?: string })?.name === 'NotAllowedError' || String((err as { message?: string })?.message || '').toLowerCase().includes('permission');
                  if (isDenied) {
                        toast.error('Camera/Microphone access was denied in browser settings.');
                  } else {
                        toast.error('Could not access camera/microphone');
                  }
                  console.error(err);
            }
      };

      const answerCall = async () => {
            try {
                  const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                  setStream(mediaStream);

                  // Get the offer signal
                  const { data: signals } = await supabase
                        .from('webrtc_signals')
                        .select('*')
                        .eq('couple_id', couple!.id)
                        .eq('type', 'offer')
                        .order('created_at', { ascending: false })
                        .limit(1);

                  if (!signals || signals.length === 0) return;

                  const peer = new Peer({
                        initiator: false,
                        trickle: false,
                        stream: mediaStream,
                        config: {
                              iceServers: [
                                    { urls: 'stun:stun.l.google.com:19302' },
                                    { urls: 'stun:stun1.l.google.com:19302' },
                                    { urls: 'stun:stun2.l.google.com:19302' },
                                    { urls: 'stun:stun3.l.google.com:19302' },
                                    { urls: 'stun:stun4.l.google.com:19302' },
                              ]
                        }
                  });

                  peer.on('signal', (data) => {
                        sendSignal('answer', data);
                  });

                  peer.on('stream', (remoteStream) => {
                        setRemoteStream(remoteStream);
                        setCallState('connected');
                  });

                  peer.signal(signals[0].signal_data);
                  peerRef.current = peer;
            } catch (err: unknown) {
                  const isDenied = (err as { name?: string })?.name === 'NotAllowedError' || String((err as { message?: string })?.message || '').toLowerCase().includes('permission');
                  if (isDenied) {
                        toast.error('Camera/Microphone access was denied in browser settings.');
                  } else {
                        toast.error('Could not access camera/microphone');
                  }
                  console.error(err);
            }
      };

      const sendSignal = async (type: string, data: Record<string, unknown>) => {
            await supabase.from('webrtc_signals').insert({
                  couple_id: couple!.id,
                  sender_id: profile!.user_id,
                  type,
                  signal_data: data,
            });
      };

      const endCall = useCallback(() => {
            if (stream) {
                  stream.getTracks().forEach(track => track.stop());
            }
            if (peerRef.current) {
                  peerRef.current.destroy();
            }
            setStream(null);
            setRemoteStream(null);
            setCallState('idle');

            // Cleanup signals for this couple
            if (couple) {
                  supabase.from('webrtc_signals').delete().eq('couple_id', couple.id).then();
            }
      }, [couple, stream]);

      return { stream, remoteStream, callState, startCall, answerCall, endCall, localVideoRef, remoteVideoRef };
}
