import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Image as ImageIcon, Video, FileText, Download, Lock, ShieldCheck } from 'lucide-react';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { toast } from "sonner";

interface MediaItem {
  id: string;
  file_url: string;
  file_name: string | null;
  message_type: string;
  created_at: string;
  private: boolean;
}

export function MediaGallery() {
  const { couple } = useAuth();
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'file' | 'hidden'>('all');

  // PIN state
  const [isPinDialogOpen, setIsPinDialogOpen] = useState(false);
  const [pinMode, setPinMode] = useState<'create' | 'enter'>('enter');
  const [pin, setPin] = useState('');
  const [isPinVerified, setIsPinVerified] = useState(false);
  const [couplePin, setCouplePin] = useState<string | null>(null);

  useEffect(() => {
    if (!couple) return;

    const fetchMedia = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('id, file_url, file_name, message_type, created_at, private')
        .eq('couple_id', couple.id)
        .in('message_type', ['image', 'video', 'file'])
        .not('file_url', 'is', null)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching media:', error);
      } else {
        setMedia(data as MediaItem[]);
      }
      setLoading(false);
    };

    const fetchPin = async () => {
      const { data } = await supabase
        .from('couples')
        .select('gallery_pin')
        .eq('id', couple.id)
        .single();

      setCouplePin(data?.gallery_pin || null);
    };

    fetchMedia();
    fetchPin();

    const channel = supabase
      .channel('gallery_updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `couple_id=eq.${couple.id}`,
        },
        () => {
          fetchMedia();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [couple]);

  const filteredMedia = media.filter((item) => {
    if (filter === 'hidden') {
      return item.private;
    }
    // For other filters, exclude private items
    if (item.private) return false;

    if (filter === 'all') return true;
    return item.message_type === filter;
  });

  const handleFilterChange = (newFilter: 'all' | 'image' | 'video' | 'file' | 'hidden') => {
    if (newFilter === 'hidden') {
      if (isPinVerified) {
        setFilter('hidden');
      } else {
        setPin('');
        setPinMode(couplePin ? 'enter' : 'create');
        setIsPinDialogOpen(true);
      }
    } else {
      setFilter(newFilter);
    }
  };

  const handlePinSubmit = async () => {
    if (pin.length < 4) {
      toast.error("PIN must be at least 4 digits");
      return;
    }

    if (pinMode === 'create') {
      if (!couple) return;
      const { error } = await supabase
        .from('couples')
        .update({ gallery_pin: pin })
        .eq('id', couple.id);

      if (error) {
        toast.error("Failed to create PIN");
      } else {
        toast.success("PIN created successfully!");
        setCouplePin(pin);
        setIsPinVerified(true);
        setFilter('hidden');
        setIsPinDialogOpen(false);
      }
    } else {
      // Enter mode
      if (pin === couplePin) {
        setIsPinVerified(true);
        setFilter('hidden');
        setIsPinDialogOpen(false);
        toast.success("Access granted");
      } else {
        toast.error("Incorrect PIN");
        setPin('');
      }
    }
  };

  const filterButtons = [
    { id: 'all' as const, label: 'All', icon: null },
    { id: 'image' as const, label: 'Photos', icon: ImageIcon },
    { id: 'video' as const, label: 'Videos', icon: Video },
    { id: 'file' as const, label: 'Files', icon: FileText },
    { id: 'hidden' as const, label: 'Hidden', icon: Lock },
  ];

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4">
      <div className="max-w-4xl mx-auto">
        <h2 className="font-elegant text-2xl font-semibold text-foreground mb-6 flex items-center justify-between">
          <span>Media Gallery</span>
          {filter === 'hidden' && (
            <ShieldCheck className="h-6 w-6 text-primary animate-pulse" />
          )}
        </h2>

        {/* Filters */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              onClick={() => handleFilterChange(btn.id)}
              className={`px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2 whitespace-nowrap transition-all ${filter === btn.id
                  ? 'gradient-romantic text-primary-foreground shadow-romantic'
                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
            >
              {btn.icon && <btn.icon className="h-4 w-4" />}
              {btn.label}
            </button>
          ))}
        </div>

        {/* Media Grid */}
        {filteredMedia.length === 0 ? (
          <div className="text-center py-12">
            {filter === 'hidden' ? (
              <Lock className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
            ) : (
              <ImageIcon className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
            )}
            <h3 className="font-elegant text-xl text-foreground mb-2">
              {filter === 'hidden' ? 'No hidden items' : 'No media yet'}
            </h3>
            <p className="text-muted-foreground">
              {filter === 'hidden'
                ? 'Items marked as "private" in chat will appear here'
                : 'Share photos, videos, and files in your chat'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {filteredMedia.map((item) => (
              <GalleryItem key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>

      <Dialog open={isPinDialogOpen} onOpenChange={setIsPinDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {pinMode === 'create' ? 'Create Hidden Folder PIN' : 'Enter PIN'}
            </DialogTitle>
            <DialogDescription>
              {pinMode === 'create'
                ? 'Set a 4-digit PIN to protect your hidden folder. This PIN will be shared with your partner.'
                : 'Enter your 4-digit PIN to access the hidden folder.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-center py-6">
            <InputOTP
              maxLength={4}
              value={pin}
              onChange={(value) => setPin(value)}
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
              </InputOTPGroup>
            </InputOTP>
          </div>

          <DialogFooter>
            <Button onClick={handlePinSubmit} className="w-full">
              {pinMode === 'create' ? 'Set PIN' : 'Unlock'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GalleryItem({ item }: { item: MediaItem }) {
  // If we are in the hidden folder (item.private is true), we show it clearly since we passed the PIN
  // If we are not in hidden folder, private items shouldn't be here anyway due to filtering

  return (
    <div
      className="aspect-square relative rounded-lg overflow-hidden group cursor-pointer bg-secondary/20"
      onClick={() => window.open(item.file_url, '_blank')}
    >
      {item.message_type === 'image' && (
        <img
          src={item.file_url}
          alt={item.file_name || 'Gallery image'}
          className="w-full h-full object-cover transition-transform group-hover:scale-105"
          loading="lazy"
        />
      )}
      {item.message_type === 'video' && (
        <div className="w-full h-full flex items-center justify-center bg-black/10">
          <Video className="h-8 w-8 text-primary/50" />
        </div>
      )}
      {item.message_type === 'file' && (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
          <FileText className="h-8 w-8 text-muted-foreground mb-2" />
          <span className="text-xs text-muted-foreground truncate w-full">
            {item.file_name || 'File'}
          </span>
        </div>
      )}

      {/* Overlay info */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-2 flex flex-col justify-end">
        <p className="text-[10px] text-white/80 font-medium">
          {format(new Date(item.created_at), 'MMM d, yyyy')}
        </p>
        <a
          href={item.file_url}
          download={item.file_name}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-2 right-2 p-1.5 bg-white/20 hover:bg-white/40 rounded-full backdrop-blur-sm transition-colors"
        >
          <Download className="h-3 w-3 text-white" />
        </a>
      </div>
    </div>
  );
}
