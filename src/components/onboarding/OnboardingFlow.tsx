/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Hero3D } from '@/components/ui/Hero3D';
import { ConfettiBurst } from '@/components/ui/ConfettiBurst';
import { useWelcomeVoiceNote } from '@/hooks/useWelcomeVoiceNote';
import { getCelebrationIntensity } from '@/lib/celebrate';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Heart, 
  Sparkles, 
  CheckCircle, 
  Calendar, 
  Palette, 
  User, 
  Copy, 
  Check, 
  Search, 
  UserPlus, 
  ChevronRight, 
  ChevronLeft, 
  Loader2, 
  Link2,
  Crown,
  LogOut,
  Volume2
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const steps = [
  {
    id: 1,
    title: "Create Your Identity",
    subtitle: "How you will appear to your partner",
    icon: User,
  },
  {
    id: 2,
    title: "Set Your Story",
    subtitle: "Mark your special milestones",
    icon: Calendar,
  },
  {
    id: 3,
    title: "Choose Your Vibe",
    subtitle: "Select a theme for your private world",
    icon: Palette,
  },
  {
    id: 4,
    title: "Link Your Partner",
    subtitle: "Connect your hearts & devices",
    icon: Heart,
  },
  {
    id: 5,
    title: "All Set!",
    subtitle: "Your private space is ready",
    icon: CheckCircle,
  }
];

const AVATAR_PRESETS = [
  { id: 'cat', emoji: '🐱', color: 'from-amber-200 to-orange-400', label: 'Kitty' },
  { id: 'bunny', emoji: '🐰', color: 'from-rose-200 to-pink-400', label: 'Bunny' },
  { id: 'bear', emoji: '🐻', color: 'from-amber-600 to-yellow-800', label: 'Bear' },
  { id: 'fox', emoji: '🦊', color: 'from-orange-300 to-red-500', label: 'Fox' },
  { id: 'panda', emoji: '🐼', color: 'from-slate-200 to-slate-400', label: 'Panda' },
  { id: 'koala', emoji: '🐨', color: 'from-sky-200 to-slate-400', label: 'Koala' }
];

const THEME_PRESETS = [
  {
    id: 'romantic' as const,
    name: 'Romantic Pink',
    description: 'Soft roses, warm candlelight, and sweet moments',
    colors: 'bg-gradient-to-br from-rose-400 to-pink-500',
    emoji: '🌸',
    primary: '350 89% 60%',
    secondary: '350 60% 95%',
    bg: '#FDF8F6',
    font: 'default',
    chatUser: '#EC4899',
  },
  {
    id: 'cosmic' as const,
    name: 'Midnight Cosmic',
    description: 'Deep violet space with neon highlights and stars',
    colors: 'bg-gradient-to-br from-purple-600 to-indigo-900',
    emoji: '🌌',
    primary: '262 83% 58%',
    secondary: '262 30% 15%',
    bg: '#0B0813',
    font: 'modern',
    chatUser: '#8B5CF6',
  },
  {
    id: 'lavender' as const,
    name: 'Lavender Mist',
    description: 'Dreamy pastel violets and calming atmosphere',
    colors: 'bg-gradient-to-br from-indigo-300 to-purple-400',
    emoji: '🪻',
    primary: '250 89% 65%',
    secondary: '250 60% 98%',
    bg: '#FAF9FF',
    font: 'elegant',
    chatUser: '#6366F1',
  },
  {
    id: 'emerald' as const,
    name: 'Emerald Garden',
    description: 'Fresh mints, natural earth tones, and warm leaves',
    colors: 'bg-gradient-to-br from-emerald-400 to-teal-600',
    emoji: '🌿',
    primary: '142 70% 45%',
    secondary: '142 50% 96%',
    bg: '#F4FAF6',
    font: 'cozy',
    chatUser: '#10B981',
  }
];

export function OnboardingFlow() {
  const [currentStep, setCurrentStep] = useState(0);
  const { profile, partner, couple, refreshProfile, signOut } = useAuth();
  const { updateTheme } = useTheme();
  const navigate = useNavigate();

  // Celebration intensity (Off / Subtle / Full) governs confetti + voice note
  const celebrationIntensity = getCelebrationIntensity(couple?.id);
  const celebrationsOn = celebrationIntensity !== 'off';

  // Soft one-shot "Welcome home" voice note from the partner on the celebration screen
  const partnerName = partner?.display_name || partner?.username || null;
  const isSpeaking = useWelcomeVoiceNote(partnerName, currentStep === 4 && celebrationsOn);

  // Onboarding state
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  
  const [anniversaryDate, setAnniversaryDate] = useState('');
  const [nextVisitDate, setNextVisitDate] = useState('');
  
  const [selectedTheme, setSelectedTheme] = useState<'romantic' | 'cosmic' | 'lavender' | 'emerald'>('romantic');

  // Pairing state
  const [partnerCode, setPartnerCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);

  // Transition to success screen if already paired from partner side in real-time
  useEffect(() => {
    if (profile?.is_paired && currentStep !== 4) {
      setCurrentStep(4);
    }
  }, [profile?.is_paired]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || profile.username);
      if (profile.avatar_url) {
        setAvatarUrl(profile.avatar_url);
      } else {
        // Default to first preset
        setSelectedPreset('cat');
        setAvatarUrl('🐱');
      }
    }
  }, [profile]);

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
      const { data, error } = await supabase.rpc('search_partner', { search_query: searchQuery });
      if (error) {
        console.error(error);
        toast.error('Search failed');
      } else if (data) {
        setSearchResults(data);
        if (data.length === 0) {
          toast.info('No unpaired users found');
        }
      }
    } catch (err) {
      console.error(err);
      toast.error('Search failed');
    } finally {
      setSearching(false);
    }
  };

  const handlePair = async (codeToUse?: string) => {
    const code = codeToUse || partnerCode;
    if (!code.trim() || !profile) return;

    setLoading(true);
    try {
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
          await supabase.from('profiles').update({ 
            is_paired: true,
            onboarding_completed: true,
            display_name: displayName,
            avatar_url: avatarUrl
          }).eq('user_id', profile.user_id);
          
          // Save selected theme to local storage
          const themeConfig = THEME_PRESETS.find(t => t.id === selectedTheme) || THEME_PRESETS[0];
          await updateTheme({
            themeMode: selectedTheme === 'cosmic' ? 'dark' : 'light',
            chatBubbleUser: themeConfig.chatUser,
            chatBubblePartner: '#10B981',
            backgroundColor: themeConfig.bg,
            primaryColor: themeConfig.primary,
            secondaryColor: themeConfig.secondary,
            fontChoice: themeConfig.font as any,
          });

          await refreshProfile();
          toast.success('Successfully paired! 💕');
          setCurrentStep(4);
          setLoading(false);
          return;
        } else {
          toast.error('This user is already paired with someone else.');
          setLoading(false);
          return;
        }
      }

      // 1. Create the couple
      const themeConfig = THEME_PRESETS.find(t => t.id === selectedTheme) || THEME_PRESETS[0];

      const { error: coupleError } = await supabase.from('couples').insert([{
        user1_id: profile.user_id,
        user2_id: partnerProfile.user_id,
        anniversary_date: anniversaryDate || null,
        next_visit_date: nextVisitDate || null,
        couple_icon: 'heart',
        primary_color: themeConfig.primary,
        secondary_color: themeConfig.secondary,
        background_color: themeConfig.bg,
        font_choice: themeConfig.font,
        theme_mode: selectedTheme === 'cosmic' ? 'dark' : 'light',
        chat_bubble_user: themeConfig.chatUser,
        chat_bubble_partner: '#10B981',
        is_premium: true,
      }]);

      if (coupleError) throw coupleError;

      // 2. Update profiles to paired and save displayName/avatar
      await Promise.all([
        supabase.from('profiles').update({ 
          is_paired: true,
          onboarding_completed: true,
          display_name: displayName,
          avatar_url: avatarUrl
        }).eq('user_id', profile.user_id),
        supabase.from('profiles').update({ is_paired: true }).eq('user_id', partnerProfile.user_id),
      ]);

      // Save selected theme to local storage
      await updateTheme({
        themeMode: selectedTheme === 'cosmic' ? 'dark' : 'light',
        chatBubbleUser: themeConfig.chatUser,
        chatBubblePartner: '#10B981',
        backgroundColor: themeConfig.bg,
        primaryColor: themeConfig.primary,
        secondaryColor: themeConfig.secondary,
        fontChoice: themeConfig.font as any,
      });

      toast.success('Successfully paired! 💕');
      await refreshProfile();
      setCurrentStep(4); // Advance to Success page
    } catch (err) {
      console.error(err);
      toast.error('Something went wrong during pairing');
    } finally {
      setLoading(false);
    }
  };

  const handleConnectDemoPartner = async () => {
    setLoading(true);
    try {
      const demoPartnerId = 'demo-partner-' + Math.floor(1000 + Math.random() * 9000);
      const demoCode = 'DEMO99';
      
      // Create demo partner profile
      const { error: insertProfileError } = await supabase.from('profiles').insert([{
        user_id: demoPartnerId,
        username: 'taylor_demo',
        email: 'taylor@demo.com',
        display_name: 'Taylor 💖',
        avatar_url: '🦊',
        mood: 'happy',
        couple_code: demoCode,
        is_paired: true,
        onboarding_completed: true,
      }]);
      
      if (insertProfileError) throw insertProfileError;
      
      // Create couple
      const themeConfig = THEME_PRESETS.find(t => t.id === selectedTheme) || THEME_PRESETS[0];

      const { data: newCouple, error: coupleError } = await supabase.from('couples').insert([{
        user1_id: profile.user_id,
        user2_id: demoPartnerId,
        anniversary_date: anniversaryDate || new Date().toISOString().split('T')[0],
        next_visit_date: nextVisitDate || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().split('T')[0],
        couple_icon: 'heart',
        primary_color: themeConfig.primary,
        secondary_color: themeConfig.secondary,
        background_color: themeConfig.bg,
        font_choice: themeConfig.font,
        theme_mode: selectedTheme === 'cosmic' ? 'dark' : 'light',
        chat_bubble_user: themeConfig.chatUser,
        chat_bubble_partner: '#10B981',
        is_premium: true,
      }]).select().single();
      
      if (coupleError || !newCouple) throw coupleError || new Error("Couple creation failed");
      
      // Seed nice initial messages for exploration
      const { error: msgErr } = await supabase.from('messages').insert([
        {
          couple_id: newCouple.id,
          sender_id: demoPartnerId,
          content: `Hey! Welcome to our private space! I setup DuoConnect for us. ❤️`,
          is_starred: true,
          created_at: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
        },
        {
          couple_id: newCouple.id,
          sender_id: profile.user_id,
          content: `Wow this looks amazing! I love the theme we chose.`,
          is_starred: true,
          created_at: new Date(Date.now() - 3600 * 1000 * 1.8).toISOString(),
        },
        {
          couple_id: newCouple.id,
          sender_id: demoPartnerId,
          content: `Me too! Let's answer the daily question or play a game together. 🥰`,
          is_starred: false,
          created_at: new Date(Date.now() - 600 * 1000).toISOString(),
        }
      ]);
      
      if (msgErr) throw msgErr;
      
      // Update our profile
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          is_paired: true,
          onboarding_completed: true,
          display_name: displayName || profile.username,
          avatar_url: avatarUrl,
        })
        .eq('user_id', profile.user_id);
        
      if (profileError) throw profileError;

      // Save selected theme to local storage
      await updateTheme({
        themeMode: selectedTheme === 'cosmic' ? 'dark' : 'light',
        chatBubbleUser: themeConfig.chatUser,
        chatBubblePartner: '#10B981',
        backgroundColor: themeConfig.bg,
        primaryColor: themeConfig.primary,
        secondaryColor: themeConfig.secondary,
        fontChoice: themeConfig.font as any,
      });
      
      toast.success('Connected with demo partner Taylor! 💕');
      await refreshProfile();
      setCurrentStep(4); // Advance to success
    } catch (err) {
      console.error(err);
      toast.error('Failed to set up demo partner');
    } finally {
      setLoading(false);
    }
  };

  const saveProfileNoPair = async () => {
    // Just save the display name, avatar and mark onboarding as complete so they can go to the pairing screen later or test around
    setLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: displayName,
          avatar_url: avatarUrl,
          onboarding_completed: true,
        })
        .eq('user_id', profile?.user_id);

      if (error) throw error;

      // Save selected theme to local storage
      const themeConfig = THEME_PRESETS.find(t => t.id === selectedTheme) || THEME_PRESETS[0];
      await updateTheme({
        themeMode: selectedTheme === 'cosmic' ? 'dark' : 'light',
        chatBubbleUser: themeConfig.chatUser,
        chatBubblePartner: '#10B981',
        backgroundColor: themeConfig.bg,
        primaryColor: themeConfig.primary,
        secondaryColor: themeConfig.secondary,
        fontChoice: themeConfig.font as any,
      });

      localStorage.setItem('skip_pairing', 'true');
      await refreshProfile();
      toast.success('Profile created! Pair anytime from your dashboard.');
      navigate('/');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save profile');
    } finally {
      setLoading(false);
    }
  };

  const handleEnterPrivateSpace = async () => {
    setLoading(true);
    try {
      if (profile) {
        const { error } = await supabase
          .from('profiles')
          .update({
            display_name: displayName || profile.username,
            avatar_url: avatarUrl,
            onboarding_completed: true,
            is_paired: true
          })
          .eq('user_id', profile.user_id);
          
        if (error) throw error;
        
        // Save selected theme to local storage
        const themeConfig = THEME_PRESETS.find(t => t.id === selectedTheme) || THEME_PRESETS[0];
        await updateTheme({
          themeMode: selectedTheme === 'cosmic' ? 'dark' : 'light',
          chatBubbleUser: themeConfig.chatUser,
          chatBubblePartner: '#10B981',
          backgroundColor: themeConfig.bg,
          primaryColor: themeConfig.primary,
          secondaryColor: themeConfig.secondary,
          fontChoice: themeConfig.font as any,
        });

        await refreshProfile();
      }
      navigate('/');
    } catch (err) {
      console.error(err);
      toast.error('Failed to finalize profile');
    } finally {
      setLoading(false);
    }
  };

  const nextStep = () => {
    if (currentStep === 0 && !displayName.trim()) {
      toast.error('Please enter a display name');
      return;
    }
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  // ─── Full-bleed celebration screen when onboarding is complete ───────────
  if (currentStep === 4) {
    return (
      <div className="min-h-screen relative overflow-hidden flex flex-col items-center justify-center p-6 text-center">
        {/* Ambient glow lights over the cosmic background */}
        <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-pink-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* One-shot confetti burst over everything */}
        {celebrationsOn && <ConfettiBurst />}

        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 flex flex-col items-center"
        >
          <Hero3D parallax />

          {/* Animated voice-note indicator while the welcome message plays */}
          <AnimatePresence>
            {isSpeaking && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="mt-8 flex items-center gap-2.5 rounded-full bg-background/40 backdrop-blur-xl border border-white/15 px-4 py-2 shadow-glow"
              >
                <Volume2 className="h-4 w-4 text-primary" />
                <span className="text-xs text-foreground/80 font-medium">
                  {partnerName ? `${partnerName} sent you a voice note…` : 'You have a voice note…'}
                </span>
                <span className="flex items-end gap-0.5 h-3" aria-hidden>
                  {[0, 1, 2, 3].map((i) => (
                    <motion.span
                      key={i}
                      className="w-0.5 rounded-full bg-primary"
                      animate={{ height: [3, 12, 3] }}
                      transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }}
                    />
                  ))}
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <h3 className="text-3xl font-elegant font-bold text-foreground mt-12">
            Your Private World is Ready!
          </h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed mt-3">
            Congratulations! DuoConnect has linked your identities and initialized your customized theme. Enter your private sanctuary to begin chatting, logging moments, and playing games.
          </p>

          <div className="mt-10 flex flex-col items-center gap-4">
            <Button
              onClick={handleEnterPrivateSpace}
              disabled={loading}
              variant="ghost"
              className="rounded-full px-10 py-5 h-auto bg-background/45 backdrop-blur-2xl border border-white/25 text-foreground font-semibold text-base shadow-glow hover:bg-background/65 hover:shadow-2xl transition-all"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
              ) : (
                <Heart className="h-5 w-5 mr-2 text-primary" />
              )}
              Enter Our Private Space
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
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative background lights (over the cosmic layer) */}
      <div className="absolute top-1/4 left-1/4 w-72 h-72 bg-pink-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-xl mx-auto flex flex-col items-center relative z-10">
        <Card className="w-full glass-card relative border-border/40 shadow-2xl animate-scale-in">
        <CardHeader className="text-center pb-2">
          <div className="flex justify-between items-center mb-6">
            <Badge variant="outline" className="rounded-full px-3 py-1 text-xs border-primary/20 text-primary bg-primary/5">
              Step {currentStep + 1} of {steps.length}
            </Badge>
            <div className="text-sm font-semibold text-muted-foreground">
              {steps[currentStep].title}
            </div>
          </div>
          
          <div className="flex justify-center mb-4">
            <Hero3D compact />
          </div>
          
          <CardTitle className="text-2xl font-elegant font-semibold text-foreground">
            {steps[currentStep].title}
          </CardTitle>
          <CardDescription className="text-muted-foreground text-sm mt-1">
            {steps[currentStep].subtitle}
          </CardDescription>
        </CardHeader>
        
        <CardContent className="pb-8">
          <Progress value={((currentStep + 1) / steps.length) * 100} className="h-1.5 mb-6 bg-secondary" />
          
          <div className="min-h-[250px] flex flex-col justify-center">
            
            {/* STEP 1: IDENTITY */}
            {currentStep === 0 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="displayName" className="text-foreground font-medium">Your Display Name</Label>
                  <Input
                    id="displayName"
                    placeholder="E.g. Sweetheart, Alex, Honey..."
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-12 bg-background/50 text-base"
                  />
                </div>

                <div className="space-y-3">
                  <Label className="text-foreground font-medium block">Choose Your Avatar Emblem</Label>
                  <div className="grid grid-cols-6 gap-3">
                    {AVATAR_PRESETS.map((preset) => {
                      const isSelected = selectedPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setSelectedPreset(preset.id);
                            setAvatarUrl(preset.emoji);
                          }}
                          className={`relative flex flex-col items-center justify-center p-3 rounded-2xl border transition-all duration-300 ${
                            isSelected 
                              ? 'border-primary bg-primary/10 scale-105 shadow-md' 
                              : 'border-border bg-background/40 hover:bg-background/80 hover:border-border/80'
                          }`}
                        >
                          <span className="text-2xl mb-1">{preset.emoji}</span>
                          <span className="text-[10px] text-muted-foreground">{preset.label}</span>
                          {isSelected && (
                            <span className="absolute -top-1 -right-1 bg-primary text-white rounded-full p-0.5">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: DATES */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <div className="p-4 rounded-xl bg-secondary/30 border border-border/50 text-sm text-muted-foreground flex gap-3">
                  <Sparkles className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                  <p>Adding your anniversary enables countdowns, reminders, and locks in special celebration themes automatically!</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="anniversary" className="text-foreground font-medium">Your Anniversary</Label>
                    <Input
                      id="anniversary"
                      type="date"
                      value={anniversaryDate}
                      onChange={(e) => setAnniversaryDate(e.target.value)}
                      className="h-12 bg-background/50"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="nextVisit" className="text-foreground font-medium">Next Date or Meet-up</Label>
                    <Input
                      id="nextVisit"
                      type="date"
                      value={nextVisitDate}
                      onChange={(e) => setNextVisitDate(e.target.value)}
                      className="h-12 bg-background/50"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: VIBE / THEME */}
            {currentStep === 2 && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {THEME_PRESETS.map((theme) => {
                    const isSelected = selectedTheme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => setSelectedTheme(theme.id)}
                        className={`text-left p-4 rounded-2xl border transition-all duration-300 flex items-start gap-3.5 relative ${
                          isSelected 
                            ? 'border-primary bg-primary/5 shadow-md scale-[1.02]' 
                            : 'border-border bg-background/30 hover:bg-background/60'
                        }`}
                      >
                        <div className={`w-11 h-11 rounded-xl ${theme.colors} flex items-center justify-center text-xl shadow-inner flex-shrink-0`}>
                          {theme.emoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-semibold text-sm text-foreground">{theme.name}</h4>
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-snug">{theme.description}</p>
                        </div>
                        {isSelected && (
                          <span className="absolute top-3 right-3 bg-primary text-white rounded-full p-0.5">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 4: PAIRING */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <Tabs defaultValue="code" className="w-full">
                  <TabsList className="grid w-full grid-cols-2 mb-6">
                    <TabsTrigger value="code">Pair via Code</TabsTrigger>
                    <TabsTrigger value="search">Search Partner</TabsTrigger>
                  </TabsList>

                  <TabsContent value="code" className="space-y-5">
                    <div className="text-center p-4 bg-secondary/20 border border-border/40 rounded-xl">
                      <p className="text-xs text-muted-foreground font-medium mb-2 uppercase tracking-wider">Your Personal Invitation Code</p>
                      <div className="flex items-center justify-center gap-3">
                        <span className="text-3xl font-mono font-bold tracking-widest text-primary">
                          {profile?.couple_code || '------'}
                        </span>
                        <Button variant="ghost" size="icon" onClick={copyCode} className="h-9 w-9">
                          {copied ? <Check className="h-4.5 w-4.5 text-green-500" /> : <Copy className="h-4.5 w-4.5" />}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="partnerCode" className="text-xs text-muted-foreground font-medium">Partner's Invitation Code</Label>
                      <div className="flex gap-2.5">
                        <Input
                          id="partnerCode"
                          placeholder="Enter 6-digit code"
                          value={partnerCode}
                          onChange={(e) => setPartnerCode(e.target.value.toUpperCase())}
                          maxLength={6}
                          className="text-center text-lg font-mono tracking-widest bg-background/50 h-12"
                        />
                        <Button
                          onClick={() => handlePair()}
                          disabled={loading || partnerCode.length !== 6}
                          className="gradient-romantic text-primary-foreground h-12 px-6 shadow-romantic"
                        >
                          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4 mr-1.5" />}
                          Pair
                        </Button>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="search" className="space-y-4">
                    <div className="flex gap-2">
                      <Input 
                        placeholder="Search by username or email..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                        className="h-11"
                      />
                      <Button onClick={handleSearch} disabled={searching} className="h-11 px-4">
                        {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                      </Button>
                    </div>

                    <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                      {searchResults.map((user) => (
                        <div key={user.user_id} className="flex items-center justify-between p-2.5 rounded-xl border border-border/60 bg-background/50">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                                {user.username.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="font-semibold text-xs text-foreground truncate">{user.display_name || user.username}</p>
                              <p className="text-[10px] text-muted-foreground truncate">@{user.username}</p>
                            </div>
                          </div>
                          <Button size="sm" className="h-8 text-xs px-3" onClick={() => handlePair(user.couple_code)} disabled={loading}>
                            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserPlus className="h-3.5 w-3.5 mr-1" />}
                            Connect
                          </Button>
                        </div>
                      ))}
                      {searchResults.length === 0 && !searching && searchQuery && (
                        <p className="text-center text-xs text-muted-foreground py-4">No matching users found.</p>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>

                <div className="relative flex py-1 items-center">
                  <div className="flex-grow border-t border-border/40"></div>
                  <span className="flex-shrink mx-4 text-xs text-muted-foreground">OR SEAMLESS PLAYGROUND</span>
                  <div className="flex-grow border-t border-border/40"></div>
                </div>

                <Button
                  onClick={handleConnectDemoPartner}
                  disabled={loading}
                  variant="outline"
                  className="w-full h-12 border-primary/20 text-primary hover:bg-primary/5 hover:border-primary/40 flex items-center justify-center gap-2 font-semibold"
                >
                  <Crown className="h-4 w-4 text-amber-500 fill-amber-500" />
                  Testing Solo? Instant Pair with Demo Partner
                </Button>
              </div>
            )}

          </div>

          {/* CONTROL NAVIGATION */}
          <div className="flex justify-between items-center mt-8 pt-4 border-t border-border/40">
            {currentStep > 0 && currentStep < 4 ? (
              <Button variant="ghost" onClick={prevStep} className="text-muted-foreground hover:text-foreground">
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
            ) : (
              <div />
            )}

            {currentStep < 3 ? (
              <Button onClick={nextStep} className="gradient-romantic text-primary-foreground px-6 py-5 rounded-xl font-medium h-auto flex items-center gap-1.5 shadow-md">
                Continue <ChevronRight className="h-4 w-4" />
              </Button>
            ) : currentStep === 3 ? (
              <Button variant="link" onClick={saveProfileNoPair} className="text-muted-foreground hover:text-primary">
                Pair Later (Skip for now)
              </Button>
            ) : null}
          </div>

        </CardContent>
      </Card>
      
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => signOut()}
          className="mt-6 text-muted-foreground hover:text-foreground bg-background/50 backdrop-blur-sm rounded-full shadow-sm border border-border/20 px-6 py-2 h-auto"
        >
          <LogOut className="h-4 w-4 mr-2" />
          Sign Out
        </Button>
      </div>
    </div>
  );
}
