import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Check, Clock, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { loadPairRequests, resolvePairRequest, type PairRequestRecord } from '@/lib/serverApi';

/**
 * Incoming/outgoing pairing requests. Pairing requires the target to accept,
 * so nobody can attach themselves to an account just by knowing its code.
 */
export function PairRequests({ onAccepted }: { onAccepted?: () => void | Promise<void> }) {
  const [incoming, setIncoming] = useState<PairRequestRecord[]>([]);
  const [outgoing, setOutgoing] = useState<PairRequestRecord[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { incoming: inc, outgoing: out } = await loadPairRequests();
    setIncoming(inc);
    setOutgoing(out);
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const respond = async (request: PairRequestRecord, action: 'accept' | 'decline' | 'cancel') => {
    setBusyId(request.id);
    try {
      const result = await resolvePairRequest(request.id, action);
      if (!result.ok) {
        toast.error(result.error || 'Could not update the request');
        return;
      }
      if (action === 'accept') {
        toast.success('Paired! 💕');
        await onAccepted?.();
      } else if (action === 'decline') {
        toast.info('Request declined');
      } else {
        toast.info('Request cancelled');
      }
      await load();
    } finally {
      setBusyId(null);
    }
  };

  if (incoming.length === 0 && outgoing.length === 0) return null;

  return (
    <div className="space-y-2">
      {incoming.map((request) => (
        <div
          key={request.id}
          className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 p-2.5"
        >
          <Avatar className="h-8 w-8">
            <AvatarImage src={request.requester?.avatar_url || undefined} />
            <AvatarFallback>{(request.requester?.display_name || '?').slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">
              {request.requester?.display_name || request.requester?.username || 'Someone'} wants to pair
            </p>
            <p className="text-[10px] text-muted-foreground">Both of you will share this couple space.</p>
          </div>
          <Button
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={busyId === request.id}
            onClick={() => respond(request, 'accept')}
          >
            {busyId === request.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={busyId === request.id}
            onClick={() => respond(request, 'decline')}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      ))}

      {outgoing.map((request) => (
        <div key={request.id} className="flex items-center gap-2 rounded-lg border border-border bg-background/50 p-2.5">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">
              Waiting for {request.target?.display_name || request.target?.username || 'your partner'} to accept
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={busyId === request.id}
            onClick={() => respond(request, 'cancel')}
          >
            Cancel
          </Button>
        </div>
      ))}
    </div>
  );
}
