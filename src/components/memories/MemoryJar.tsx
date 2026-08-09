import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { motion, AnimatePresence } from 'framer-motion';
import { Star, X, Loader2, Heart, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SafeImage } from '@/components/ui/SafeImage';
import { format } from 'date-fns';
import { toast } from 'sonner';

interface StarredMessage {
  id: string;
  content: string | null;
  message_type: string;
  file_url: string | null;
  gif_url: string | null;
  sender_id: string;
  created_at: string;
}

interface MemoryJarProps {
  isOpen: boolean;
  onClose: () => void;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.95 },
  visible: { 
    opacity: 1, 
    y: 0, 
    scale: 1,
    transition: { type: 'spring' as const, stiffness: 300, damping: 25 }
  }
};

export function MemoryJar({ isOpen, onClose }: MemoryJarProps) {
  const { couple, profile } = useAuth();
  const [messages, setMessages] = useState<StarredMessage[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isOpen) return;

    if (!couple) {
      setLoading(false);
      return;
    }

    const fetchStarred = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('messages')
        .select('id, content, message_type, file_url, gif_url, sender_id, created_at')
        .eq('couple_id', couple.id)
        .eq('is_starred', true)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setMessages(data);
      }
      setLoading(false);
    };

    fetchStarred();
  }, [isOpen, couple]);

  const removeFromJar = async (messageId: string) => {
    const { error } = await supabase
      .from('messages')
      .update({ is_starred: false })
      .eq('id', messageId);

    if (!error) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      toast.success('Removed from Memory Jar');
    }
  };

  const renderMessageContent = (msg: StarredMessage) => {
    const isOwn = msg.sender_id === profile?.user_id;
    
    switch (msg.message_type) {
      case 'image':
        return (
          <SafeImage
            src={msg.gif_url || msg.file_url || ''}
            alt="Memory"
            className="w-full h-32 object-cover rounded-lg"
          />
        );
      case 'gif':
        return (
          <SafeImage
            src={msg.gif_url || msg.file_url || ''}
            alt="GIF memory"
            className="w-full h-32 object-cover rounded-lg"
          />
        );
      case 'nudge':
        return (
          <div className="flex items-center gap-2 text-pink-500">
            <Heart className="h-5 w-5 fill-current" />
            <span>A loving nudge</span>
          </div>
        );
      default:
        return (
          <p className="text-sm leading-relaxed break-words [overflow-wrap:anywhere]">
            {msg.content}
          </p>
        );
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0, y: 20 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          className="bg-background rounded-2xl shadow-2xl max-w-lg w-full max-h-[80vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-yellow-500/10">
                <Star className="h-5 w-5 text-yellow-500 fill-yellow-500" />
              </div>
              <div>
                <h2 className="font-semibold text-lg">Memory Jar</h2>
                <p className="text-sm text-muted-foreground">
                  {messages.length} special moment{messages.length !== 1 ? 's' : ''} saved
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Content */}
          <ScrollArea className="h-[60vh]">
            {loading ? (
              <div className="flex items-center justify-center h-40">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-center p-4">
                <Star className="h-12 w-12 text-muted-foreground/30 mb-3" />
                <p className="text-muted-foreground">No memories saved yet</p>
                <p className="text-sm text-muted-foreground/70">
                  Tap the ⭐ on any message to save it here
                </p>
              </div>
            ) : (
              <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="p-4 grid gap-3"
              >
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    variants={itemVariants}
                    className="relative group bg-secondary/50 rounded-xl p-4 hover:bg-secondary/70 transition-colors"
                  >
                    {/* Remove button */}
                    <motion.button
                      onClick={() => removeFromJar(msg.id)}
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full bg-destructive/10 hover:bg-destructive/20 text-destructive"
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </motion.button>

                    {/* Message content */}
                    <div className="pr-8">
                      {renderMessageContent(msg)}
                    </div>

                    {/* Timestamp */}
                    <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                      <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />
                      <span>
                        {format(new Date(msg.created_at), 'MMM d, yyyy · HH:mm')}
                      </span>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </ScrollArea>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
