// File created: 2026-02-19T04:48:37-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: 'Photo Challenge' game component.

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, RefreshCcw, Share2, Upload, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

const PHOTO_PROMPTS = [
      "Post a selfie of you right now!",
      "Show me what you're eating/drinking.",
      "What's in front of you right now?",
      "A photo of something that reminds you of me.",
      "Your current 'mood' in a photo.",
      "Show me your socks (or feet!)",
      "The view from your window.",
      "A silly face selfie!",
];

interface PhotoChallengeProps {
      onExit: () => void;
}

export function PhotoChallenge({ onExit }: PhotoChallengeProps) {
      const { couple, profile } = useAuth();
      const [currentPrompt, setCurrentPrompt] = useState(PHOTO_PROMPTS[0]);
      const [uploading, setUploading] = useState(false);
      const [previewUrl, setPreviewUrl] = useState<string | null>(null);
      const [isShared, setIsShared] = useState(false);

      const getNewPrompt = () => {
            const remaining = PHOTO_PROMPTS.filter(p => p !== currentPrompt);
            const next = remaining[Math.floor(Math.random() * remaining.length)];
            setCurrentPrompt(next);
            setPreviewUrl(null);
            setIsShared(false);
      };

      const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
            try {
                  const file = event.target.files?.[0];
                  if (!file || !profile || !couple) return;

                  setUploading(true);
                  const fileExt = file.name.split('.').pop();
                  const fileName = `${profile.user_id}/${Date.now()}-challenge.${fileExt}`;

                  // Upload to chat-medias bucket (standard for this app)
                  const { data, error: uploadError } = await supabase.storage
                        .from('chat-medias')
                        .upload(fileName, file);

                  if (uploadError) throw uploadError;

                  const { data: { publicUrl } } = supabase.storage
                        .from('chat-medias')
                        .getPublicUrl(fileName);

                  setPreviewUrl(publicUrl);
                  toast.success('Photo ready to share!');
            } catch (error) {
                  toast.error('Error uploading photo');
                  console.error(error);
            } finally {
                  setUploading(false);
            }
      };

      const shareToChat = async () => {
            if (!couple || !profile || !previewUrl) return;

            const { error } = await supabase
                  .from('messages')
                  .insert({
                        couple_id: couple.id,
                        sender_id: profile.user_id,
                        content: `📸 *Photo Challenge*\n\nPrompt: **${currentPrompt}**`,
                        message_type: 'image',
                        file_url: previewUrl,
                        file_name: 'photo-challenge.jpg'
                  });

            if (error) {
                  toast.error('Failed to share to chat');
            } else {
                  toast.success('Shared to chat!');
                  setIsShared(true);
            }
      };

      return (
            <div className="flex-1 flex flex-col items-center justify-center space-y-8 max-w-sm mx-auto w-full text-center">
                  <div className="space-y-2">
                        <div className="inline-flex p-3 rounded-full bg-amber-100 text-amber-600 mb-2">
                              <Camera className="h-6 w-6" />
                        </div>
                        <h2 className="text-2xl font-bold">Photo Challenge</h2>
                        <p className="text-sm text-muted-foreground">Catch a moment and share it!</p>
                  </div>

                  <AnimatePresence mode="wait">
                        <motion.div
                              key={currentPrompt}
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              className="w-full space-y-6"
                        >
                              <div className="p-6 rounded-2xl bg-secondary/30 border-2 border-dashed border-amber-200 min-h-[100px] flex items-center justify-center">
                                    <p className="text-lg font-medium italic underline decoration-amber-300">
                                          "{currentPrompt}"
                                    </p>
                              </div>

                              {!previewUrl ? (
                                    <div className="flex flex-col gap-4">
                                          <label className="cursor-pointer">
                                                <div className="w-full h-40 rounded-2xl border-2 border-dashed border-muted-foreground/30 flex flex-col items-center justify-center gap-2 hover:bg-secondary/50 transition-colors">
                                                      <Upload className="h-8 w-8 text-muted-foreground" />
                                                      <span className="text-sm font-medium text-muted-foreground">
                                                            {uploading ? 'Uploading...' : 'Tap to Take or Upload Photo'}
                                                      </span>
                                                </div>
                                                <input
                                                      type="file"
                                                      accept="image/*"
                                                      capture="environment"
                                                      className="hidden"
                                                      onChange={handleFileUpload}
                                                      disabled={uploading}
                                                />
                                          </label>
                                    </div>
                              ) : (
                                    <motion.div
                                          initial={{ scale: 0.8, opacity: 0 }}
                                          animate={{ scale: 1, opacity: 1 }}
                                          className="relative group"
                                    >
                                          <img
                                                src={previewUrl}
                                                alt="Preview"
                                                className="w-full h-64 object-cover rounded-2xl border-4 border-white shadow-lg"
                                          />
                                          {!isShared && (
                                                <Button
                                                      className="w-full mt-4 gradient-romantic text-white gap-2"
                                                      onClick={shareToChat}
                                                >
                                                      <Share2 className="h-4 w-4" />
                                                      Share with Partner
                                                </Button>
                                          )}
                                          {isShared && (
                                                <div className="mt-4 p-3 bg-green-50 text-green-700 rounded-xl text-sm font-medium flex items-center justify-center gap-2">
                                                      <ImageIcon className="h-4 w-4" /> Shared to chat!
                                                </div>
                                          )}
                                    </motion.div>
                              )}
                        </motion.div>
                  </AnimatePresence>

                  <div className="flex gap-2 w-full mt-4">
                        <Button
                              variant="outline"
                              className="flex-1"
                              onClick={getNewPrompt}
                              disabled={uploading}
                        >
                              <RefreshCcw className="mr-2 h-4 w-4" />
                              Next Prompt
                        </Button>
                  </div>
            </div>
      );
}
