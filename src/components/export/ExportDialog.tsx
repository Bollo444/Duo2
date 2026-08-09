import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Download, FileText, Loader2, Image as ImageIcon } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

interface MessageWithOptionalCouple {
  id: string;
  couple_id?: string;
  sender_id: string;
  content: string | null;
  message_type: string;
  file_url: string | null;
  file_name: string | null;
  gif_url: string | null;
  private: boolean;
  created_at: string;
  [key: string]: unknown;
}

export function ExportDialog({ isOpen, onClose }: ExportDialogProps) {
  const { couple } = useAuth();
  const [loading, setLoading] = useState(false);
  const [format_type, setFormatType] = useState<'json' | 'text'>('json');
  const [includeMedia, setIncludeMedia] = useState(false);

  const handleExport = async () => {
    if (!couple) return;

    setLoading(true);
    try {
      // Fetch all messages
      const { data: messages, error } = await supabase
        .from('messages')
        .select('*')
        .eq('couple_id', couple.id)
        .order('created_at', { ascending: true });

      if (error) throw error;

      if (format_type === 'json') {
        exportAsJSON(messages || []);
      } else {
        exportAsText(messages || []);
      }

      toast.success('Chat history exported!');
      onClose();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error('Failed to export: ' + errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const exportAsJSON = (messages: MessageWithOptionalCouple[]) => {
    const data = {
      exported_at: new Date().toISOString(),
      couple_id: couple?.id,
      message_count: messages.length,
      messages: messages.map(msg => ({
        ...msg,
        // Remove sensitive IDs if needed
        couple_id: undefined,
      })),
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    downloadFile(blob, `duoconnect-chat-${format(new Date(), 'yyyy-MM-dd')}.json`);
  };

  const exportAsText = (messages: MessageWithOptionalCouple[]) => {
    let text = `DuoConnect Chat History\n`;
    text += `Exported: ${format(new Date(), 'MMMM d, yyyy h:mm a')}\n`;
    text += `Total Messages: ${messages.length}\n`;
    text += `\n${'='.repeat(60)}\n\n`;

    messages.forEach((msg) => {
      const timestamp = format(new Date(msg.created_at), 'MMM d, yyyy h:mm a');
      const sender = msg.sender_id === couple?.user1_id ? 'User 1' : 'User 2';
      
      text += `[${timestamp}] ${sender}:\n`;
      
      if (msg.message_type === 'text') {
        text += `${msg.content}\n`;
      } else if (msg.message_type === 'image') {
        text += `[Image: ${msg.file_url}]\n`;
      } else if (msg.message_type === 'video') {
        text += `[Video: ${msg.file_url}]\n`;
      } else if (msg.message_type === 'voice') {
        text += `[Voice message: ${msg.file_url}]\n`;
      } else if (msg.message_type === 'file') {
        text += `[File: ${msg.file_name || 'attachment'}]\n`;
      } else if (msg.message_type === 'nudge') {
        text += `💕 sent a nudge\n`;
      } else if (msg.gif_url) {
        text += `[GIF: ${msg.gif_url}]\n`;
      }
      
      text += `\n`;
    });

    const blob = new Blob([text], { type: 'text/plain' });
    downloadFile(blob, `duoconnect-chat-${format(new Date(), 'yyyy-MM-dd')}.txt`);
  };

  const downloadFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export Chat History</DialogTitle>
          <DialogDescription>
            Download your conversation history
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Format</label>
            <Select value={format_type} onValueChange={(v) => setFormatType(v as 'json' | 'text')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="json">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    JSON (structured data)
                  </div>
                </SelectItem>
                <SelectItem value="text">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Plain Text (readable)
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">Include media links</span>
            </div>
            <input
              type="checkbox"
              checked={includeMedia}
              onChange={(e) => setIncludeMedia(e.target.checked)}
              className="rounded"
            />
          </div>

          <div className="text-xs text-muted-foreground bg-secondary/50 p-3 rounded-lg">
            <p>
              <strong>Note:</strong> Media files (images, videos, voice notes) will be referenced
              by their URLs. To fully backup media, download files separately.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button onClick={handleExport} disabled={loading} className="flex-1 gradient-romantic">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Download className="h-4 w-4 mr-2" />
                Export
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
