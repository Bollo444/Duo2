// File created: 2026-02-19T08:30:00-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Collaborative drawing game using Supabase Realtime broadcast.

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Palette, Eraser, Trash2, Download, Send, RefreshCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

const COLORS = ['#000000', '#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];
const BRUSH_SIZES = [2, 5, 8, 12];

export function DrawingDuel({ onExit }: { onExit: () => void }) {
      const { couple, profile } = useAuth();
      const canvasRef = useRef<HTMLCanvasElement>(null);
      const [isDrawing, setIsDrawing] = useState(false);
      const [color, setColor] = useState(COLORS[0]);
      const [brushSize, setBrushSize] = useState(BRUSH_SIZES[1]);
      const [isEraser, setIsEraser] = useState(false);
      const [prompt, setPrompt] = useState('Draw your favorite date memory');

      const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

      useEffect(() => {
            if (!couple || !profile) return;

            const channel = supabase.channel(`drawing:${couple.id}`);

            channel
                  .on('broadcast', { event: 'draw' }, ({ payload }) => {
                        if (payload.userId !== profile.user_id) {
                              drawRemote(payload as { prevX: number; prevY: number; currX: number; currY: number; color: string; size: number });
                        }
                  })
                  .on('broadcast', { event: 'clear' }, () => {
                        clearLocal();
                  })
                  .subscribe();

            channelRef.current = channel;

            return () => {
                  supabase.removeChannel(channel);
            };
      }, [couple, profile, clearLocal, drawRemote]);

      const getCanvasContext = () => {
            const canvas = canvasRef.current;
            if (!canvas) return null;
            return canvas.getContext('2d');
      };

      const drawRemote = (payload: { prevX: number; prevY: number; currX: number; currY: number; color: string; size: number }) => {
            const ctx = getCanvasContext();
            if (!ctx) return;

            ctx.strokeStyle = payload.color;
            ctx.lineWidth = payload.size;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            ctx.beginPath();
            ctx.moveTo(payload.prevX, payload.prevY);
            ctx.lineTo(payload.currX, payload.currY);
            ctx.stroke();
      };

      const clearLocal = () => {
            const canvas = canvasRef.current;
            const ctx = getCanvasContext();
            if (!canvas || !ctx) return;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
      };

      const handleClear = () => {
            clearLocal();
            channelRef.current?.send({
                  type: 'broadcast',
                  event: 'clear',
                  payload: {}
            });
      };

      const lastPos = useRef({ x: 0, y: 0 });

      const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
            setIsDrawing(true);
            const pos = getMousePos(e);
            lastPos.current = pos;
      };

      const stopDrawing = () => {
            setIsDrawing(false);
      };

      const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
            if (!isDrawing) return;

            const canvas = canvasRef.current;
            const ctx = getCanvasContext();
            if (!canvas || !ctx) return;

            const pos = getMousePos(e);

            ctx.strokeStyle = isEraser ? '#FFFFFF' : color;
            ctx.lineWidth = brushSize;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            ctx.beginPath();
            ctx.moveTo(lastPos.current.x, lastPos.current.y);
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();

            // Sync to partner
            channelRef.current?.send({
                  type: 'broadcast',
                  event: 'draw',
                  payload: {
                        userId: profile?.user_id,
                        prevX: lastPos.current.x,
                        prevY: lastPos.current.y,
                        currX: pos.x,
                        currY: pos.y,
                        color: isEraser ? '#FFFFFF' : color,
                        size: brushSize
                  }
            });

            lastPos.current = pos;
      };

      const getMousePos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
            const canvas = canvasRef.current;
            if (!canvas) return { x: 0, y: 0 };
            const rect = canvas.getBoundingClientRect();
            const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
            const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
            return {
                  x: clientX - rect.left,
                  y: clientY - rect.top
            };
      };

      return (
            <div className="flex-1 flex flex-col h-full bg-background rounded-3xl overflow-hidden shadow-xl border border-border/50">
                  <div className="p-4 bg-secondary/30 flex items-center justify-between border-b border-border/50">
                        <div>
                              <h2 className="font-elegant font-bold text-lg">Drawing Duel</h2>
                              <p className="text-xs text-muted-foreground italic">"{prompt}"</p>
                        </div>
                        <div className="flex gap-2">
                              <Button size="icon" variant="ghost" onClick={handleClear} title="Clear Canvas">
                                    <Trash2 className="h-4 w-4" />
                              </Button>
                              <Button size="icon" variant="ghost" onClick={onExit}>
                                    <Download className="h-4 w-4" />
                              </Button>
                        </div>
                  </div>

                  <div className="flex-1 relative bg-white cursor-crosshair touch-none overflow-hidden">
                        <canvas
                              ref={canvasRef}
                              width={800}
                              height={1000}
                              className="w-full h-full"
                              onMouseDown={startDrawing}
                              onMouseUp={stopDrawing}
                              onMouseMove={draw}
                              onTouchStart={startDrawing}
                              onTouchEnd={stopDrawing}
                              onTouchMove={draw}
                        />
                  </div>

                  <div className="p-4 bg-secondary/30 border-t border-border/50 space-y-4">
                        <div className="flex items-center justify-between">
                              <div className="flex gap-2">
                                    {COLORS.map((c) => (
                                          <button
                                                key={c}
                                                onClick={() => { setColor(c); setIsEraser(false); }}
                                                className={`w-8 h-8 rounded-full border-2 transition-transform ${color === c && !isEraser ? 'scale-125 border-primary shadow-lg' : 'border-transparent'}`}
                                                style={{ backgroundColor: c }}
                                          />
                                    ))}
                                    <Button
                                          size="icon"
                                          variant={isEraser ? 'default' : 'outline'}
                                          onClick={() => setIsEraser(true)}
                                          className="rounded-full h-8 w-8"
                                    >
                                          <Eraser className="h-4 w-4" />
                                    </Button>
                              </div>

                              <div className="flex gap-1">
                                    {BRUSH_SIZES.map((size) => (
                                          <button
                                                key={size}
                                                onClick={() => setBrushSize(size)}
                                                className={`w-8 h-8 flex items-center justify-center rounded-lg hover:bg-primary/10 transition-colors ${brushSize === size ? 'bg-primary/20 text-primary' : ''}`}
                                          >
                                                <div
                                                      className="bg-current rounded-full"
                                                      style={{ width: size, height: size }}
                                                />
                                          </button>
                                    ))}
                              </div>
                        </div>

                        <Button className="w-full gradient-romantic rounded-xl h-12">
                              Done! Send to Partner
                        </Button>
                  </div>
            </div>
      );
}
