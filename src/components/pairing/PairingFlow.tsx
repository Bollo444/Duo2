import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Logo } from '@/components/ui/Logo';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Hero3D } from '@/components/ui/Hero3D';
import { celebrate } from '@/lib/celebrate';
import { Heart, Copy, Check, Loader2, Link2, Search, UserPlus, LogOut } from 'lucide-react';
import { toast } from 'sonner';

interface SearchResult {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  couple_code: string;
}

export function PairingFlow() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [partnerCode, setPartnerCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const copyCode = async () => {
    if (profile?.couple_code) {
      await navigator.clipboard.writeText(profile.couple_code);
      setCopied(true);
      toast.success('Code copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setSearching(true);
    setSearchResults([]);
    
    try {
      const { data, error } = await supabase
        .rpc('search_partner', { search_query: searchQuery });
        
      if (error) {
        console.error(error);
        toast.error('Failed to search');
      } else if (data) {
        setSearchResults(data);
        if (data.length === 0) {
          toast.info('No unpaired users found matching that name/email');
        }
      }
    } catch (err) {
      console.error(err);
      toast.error('Search failed');
    } finally {
      setSearching(false);
    }
  };

  const connectWithUser = async (user: SearchResult) => {
    setPartnerCode(user.couple_code);
    // Automatically trigger pair with this code
    handlePair(user.couple_code);
  };

  const handlePair = async (codeToUse?: string) => {
    const code = codeToUse || partnerCode;
    if (!code.trim() || !profile) return;

    setLoading(true);
    try {
      // Find partner by couple code
      const { data: partnerProfile, error: findError } = await supabase
        .from('profiles')
        .select('*')
        .eq('couple_code', code.toUpperCase())
        .single();

      if (findError || !partnerProfile) {
        toast.error('Invalid couple code. Please check and try again.');
        setLoading(false);
        return;
      }

      if (partnerProfile.user_id === profile.user_id) {
        toast.error("You can't pair with yourself!");
        setLoading(false);
        return;
      }

      if (partnerProfile.is_paired) {
        // Check if they are already paired with us (using reliable separated queries)
        const { data: couples1 } = await supabase
          .from('couples')
          .select('*')
          .eq('user1_id', profile.user_id)
          .eq('user2_id', partnerProfile.user_id);
          
        const { data: couples2 } = await supabase
          .from('couples')
          .select('*')
          .eq('user2_id', profile.user_id)
          .eq('user1_id', partnerProfile.user_id);
          
        const existingCouple = (couples1 && couples1.length > 0) ? couples1[0] : (couples2 && couples2.length > 0) ? couples2[0] : null;
          
        if (existingCouple) {
          // We are already paired with them! Update our profile to match.
          await supabase.from('profiles').update({ is_paired: true }).eq('user_id', profile.user_id);
          celebrate();
          await refreshProfile();
          toast.success('Successfully paired! 💕');
          setLoading(false);
          return;
        } else {
          toast.error('This user is already paired with someone.');
          setLoading(false);
          return;
        }
      }

      // Create the couple
      const { error: coupleError } = await supabase.from('couples').insert({
        user1_id: profile.user_id,
        user2_id: partnerProfile.user_id,
      });

      if (coupleError) {
        toast.error('Failed to create pair. Please try again.');
        setLoading(false);
        return;
      }

      // Update both profiles to is_paired = true
      await Promise.all([
        supabase.from('profiles').update({ is_paired: true }).eq('user_id', profile.user_id),
        supabase.from('profiles').update({ is_paired: true }).eq('user_id', partnerProfile.user_id),
      ]);

      celebrate();
      toast.success('Successfully paired! 💕');
      await refreshProfile();
    } catch (err) {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
      <div className="w-full max-w-lg flex flex-col items-center">
        {/* 3D heart centerpiece over the cosmic background */}
        <Hero3D compact className="mb-6" />

        <div className="glass-card w-full rounded-2xl p-8 animate-scale-in">
          <div className="flex justify-center mb-8">
            <Logo size="lg" />
          </div>

          <h2 className="text-2xl font-elegant font-semibold text-center text-foreground mb-2">
            Connect with Your Partner
          </h2>
          <p className="text-center text-muted-foreground mb-8">
            Link your accounts to start your private journey
          </p>

          <Tabs defaultValue="code" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="code">Use Code</TabsTrigger>
              <TabsTrigger value="search">Search Partner</TabsTrigger>
            </TabsList>

            <TabsContent value="code" className="space-y-6">
              {/* Your Code Section */}
              <div className="mb-8">
                <h3 className="text-sm font-medium text-muted-foreground mb-3 text-center">
                  Your Couple Code
                </h3>
                <div className="flex items-center gap-3 justify-center">
                  <div className="bg-secondary/50 border border-border rounded-xl px-6 py-4">
                    <span className="text-3xl font-mono font-bold tracking-widest text-foreground">
                      {profile?.couple_code || '------'}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={copyCode}
                    className="h-14 w-14 border-border hover:bg-secondary"
                  >
                    {copied ? (
                      <Check className="h-5 w-5 text-green-500" />
                    ) : (
                      <Copy className="h-5 w-5 text-muted-foreground" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Share this code with your partner
                </p>
              </div>

              <div className="relative my-8">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-card px-4 text-sm text-muted-foreground">or</span>
                </div>
              </div>

              {/* Enter Partner Code Section */}
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-3 text-center">
                  Enter Partner's Code
                </h3>
                <div className="flex gap-3">
                  <Input
                    placeholder="Enter 6-character code"
                    value={partnerCode}
                    onChange={(e) => setPartnerCode(e.target.value.toUpperCase())}
                    maxLength={6}
                    className="text-center text-xl font-mono tracking-widest bg-background/50 border-border h-14"
                  />
                  <Button
                    onClick={() => handlePair()}
                    disabled={loading || partnerCode.length !== 6}
                    className="gradient-romantic text-primary-foreground h-14 px-6 shadow-romantic hover:shadow-glow transition-all"
                  >
                    {loading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Link2 className="mr-2 h-5 w-5" />
                    )}
                    Pair
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="search" className="space-y-4">
              <div className="flex gap-2">
                <Input 
                  placeholder="Search by email or username..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
                <Button onClick={handleSearch} disabled={searching}>
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </Button>
              </div>

              <div className="space-y-2 mt-4 max-h-[300px] overflow-y-auto">
                {searchResults.map((user) => (
                  <div key={user.user_id} className="flex items-center justify-between p-3 rounded-lg border border-border bg-card/50 hover:bg-secondary/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarImage src={user.avatar_url || undefined} />
                        <AvatarFallback>{user.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-sm">{user.display_name || user.username}</p>
                        <p className="text-xs text-muted-foreground">@{user.username}</p>
                      </div>
                    </div>
                    <Button size="sm" onClick={() => connectWithUser(user)} disabled={loading}>
                      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserPlus className="h-4 w-4 mr-1" />}
                      Connect
                    </Button>
                  </div>
                ))}
                {searchResults.length === 0 && !searching && searchQuery && (
                  <p className="text-center text-sm text-muted-foreground py-4">
                    No matching unpaired users found.
                  </p>
                )}
              </div>
            </TabsContent>
          </Tabs>

          <div className="mt-8 p-4 bg-secondary/30 rounded-xl">
            <div className="flex items-start gap-3">
              <Heart className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
              <p className="text-sm text-muted-foreground">
                Once paired, you'll have a private space just for the two of you. Messages, photos, and memories - all encrypted and secure.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center gap-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => {
              localStorage.setItem('skip_pairing', 'true');
              window.location.href = '/';
            }}
            className="text-muted-foreground hover:text-primary bg-background/50 backdrop-blur-sm rounded-full shadow-sm border border-border/20 px-6 py-2 h-auto"
          >
            Skip for now
          </Button>

          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => signOut()}
            className="text-muted-foreground hover:text-foreground bg-background/50 backdrop-blur-sm rounded-full shadow-sm border border-border/20 px-6 py-2 h-auto"
          >
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}
