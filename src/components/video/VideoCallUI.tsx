// File created: 2026-02-19T04:49:04-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Video Call UI Component.

import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, Video, Mic, MicOff, VideoOff, Maximize2, Minimize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVideoCall, CallState } from '@/hooks/useVideoCall';
import { useAuth } from '@/hooks/useAuth';

export function VideoCallUI() {
      const { profile, partner } = useAuth();
      const {
            stream,
            remoteStream,
            callState,
            startCall,
            answerCall,
            endCall,
            localVideoRef,
            remoteVideoRef
      } = useVideoCall();

      useEffect(() => {
            if (stream && localVideoRef.current) {
                  localVideoRef.current.srcObject = stream;
            }
      }, [stream, localVideoRef]);

      useEffect(() => {
            if (remoteStream && remoteVideoRef.current) {
                  remoteVideoRef.current.srcObject = remoteStream;
            }
      }, [remoteStream, remoteVideoRef]);

      if (callState === 'idle') {
            return (
                  <Button
                        variant="ghost"
                        size="icon"
                        onClick={startCall}
                        className="text-muted-foreground hover:text-green-500"
                        title="Start Video Call"
                  >
                        <Video className="h-5 w-5" />
                  </Button>
            );
      }

      return (
            <AnimatePresence>
                  <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center p-4 md:p-8"
                  >
                        {/* Remote Video (Full Screen) */}
                        <div className="relative w-full h-full max-w-4xl bg-zinc-900 rounded-3xl overflow-hidden shadow-2xl flex items-center justify-center">
                              {remoteStream ? (
                                    <video
                                          ref={remoteVideoRef}
                                          autoPlay
                                          playsInline
                                          className="w-full h-full object-cover"
                                    />
                              ) : (
                                    <div className="flex flex-col items-center gap-4">
                                          <div className="w-24 h-24 rounded-full bg-primary/20 flex items-center justify-center animate-pulse">
                                                <Video className="h-10 w-10 text-primary" />
                                          </div>
                                          <p className="text-zinc-400 font-medium">
                                                {callState === 'calling' ? `Calling ${partner?.display_name}...` : 'Connecting...'}
                                          </p>
                                    </div>
                              )}

                              {/* Local Video (Picture in Picture) */}
                              <motion.div
                                    drag
                                    dragConstraints={{ left: -300, right: 0, top: 0, bottom: 400 }}
                                    className="absolute top-4 right-4 w-32 h-44 md:w-48 md:h-64 bg-zinc-800 rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl cursor-move z-10"
                              >
                                    <video
                                          ref={localVideoRef}
                                          autoPlay
                                          playsInline
                                          muted
                                          className="w-full h-full object-cover"
                                    />
                              </motion.div>

                              {/* Controls Overlay */}
                              <div className="absolute bottom-8 left-0 right-0 flex justify-center items-center gap-4 md:gap-8 pointer-events-none">
                                    <div className="bg-zinc-900/80 backdrop-blur-xl p-4 rounded-full flex gap-4 md:gap-6 border border-white/10 pointer-events-auto">
                                          <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-12 w-12 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white"
                                          >
                                                <Mic className="h-6 w-6" />
                                          </Button>
                                          <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-12 w-12 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white"
                                          >
                                                <Video className="h-6 w-6" />
                                          </Button>
                                          <Button
                                                variant="destructive"
                                                size="icon"
                                                onClick={endCall}
                                                className="h-14 w-14 rounded-full shadow-lg shadow-red-500/20"
                                          >
                                                <PhoneOff className="h-7 w-7" />
                                          </Button>
                                    </div>
                              </div>

                              {/* Incoming Call Dialog */}
                              {callState === 'receiving' && (
                                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-20">
                                          <motion.div
                                                initial={{ scale: 0.9, opacity: 0 }}
                                                animate={{ scale: 1, opacity: 1 }}
                                                className="bg-zinc-900 p-8 rounded-3xl border border-white/10 text-center space-y-6 shadow-2xl"
                                          >
                                                <div className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center mx-auto">
                                                      <Phone className="h-10 w-10 text-green-500 animate-bounce" />
                                                </div>
                                                <div>
                                                      <h3 className="text-xl font-bold text-white">Incoming Call</h3>
                                                      <p className="text-zinc-400">{partner?.display_name} is calling you...</p>
                                                </div>
                                                <div className="flex gap-4">
                                                      <Button
                                                            variant="outline"
                                                            onClick={endCall}
                                                            className="flex-1 bg-zinc-800 border-zinc-700 hover:bg-zinc-700 text-white"
                                                      >
                                                            Decline
                                                      </Button>
                                                      <Button
                                                            onClick={answerCall}
                                                            className="flex-1 bg-green-500 hover:bg-green-600 text-white"
                                                      >
                                                            Accept
                                                      </Button>
                                                </div>
                                          </motion.div>
                                    </div>
                              )}
                        </div>
                  </motion.div>
            </AnimatePresence>
      );
}
