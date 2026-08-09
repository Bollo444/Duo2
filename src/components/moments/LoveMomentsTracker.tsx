import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Heart, 
  Plus, 
  Sparkles, 
  Flame, 
  Calendar, 
  Search, 
  Filter, 
  MessageSquare, 
  ThumbsUp, 
  Share2, 
  Trash2, 
  Lightbulb, 
  CheckCircle2, 
  X, 
  ChevronDown, 
  Smile, 
  Clock,
  Award
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { sendPartnerNotification } from '@/lib/notifications';
import { toast } from 'sonner';
import { format, parseISO, isToday, isYesterday, subDays } from 'date-fns';

export interface LoveMoment {
  id: string;
  couple_id: string;
  user_id: string;
  sender_name?: string;
  sender_avatar?: string;
  date: string;
  category: 'Acts of Kindness' | 'Quality Time' | 'Sweet Gesture' | 'Deep Connection' | 'Laughter & Joy' | 'Appreciation';
  title: string;
  description: string;
  mood_emoji: string;
  photo_url?: string;
  likes?: string[];
  partner_comment?: string;
  created_at: string;
}

const CATEGORIES = [
  { id: 'Acts of Kindness', label: 'Acts of Kindness', icon: '💖', color: 'bg-rose-500/10 text-rose-500 border-rose-500/30' },
  { id: 'Quality Time', label: 'Quality Time', icon: '⏳', color: 'bg-amber-500/10 text-amber-500 border-amber-500/30' },
  { id: 'Sweet Gesture', label: 'Sweet Gesture', icon: '💌', color: 'bg-pink-500/10 text-pink-500 border-pink-500/30' },
  { id: 'Deep Connection', label: 'Deep Connection', icon: '💬', color: 'bg-purple-500/10 text-purple-500 border-purple-500/30' },
  { id: 'Laughter & Joy', label: 'Laughter & Joy', icon: '😂', color: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30' },
  { id: 'Appreciation', label: 'Appreciation', icon: '🌸', color: 'bg-sky-500/10 text-sky-500 border-sky-500/30' },
] as const;

const MOODS = ['🥰', '🌟', '😊', '🔥', '💖', '🎉'];

const INSPIRATION_PROMPTS = [
  "What small gesture did your partner do today that warmed your heart?",
  "Name a moment today when you felt deeply connected to your partner.",
  "What made you laugh out loud together today?",
  "What is something sweet your partner said or texted you today?",
  "How did your partner make a routine part of today feel extra special?",
  "What is one thing about your partner you felt especially grateful for today?"
];

export function LoveMomentsTracker() {
  const { couple, profile, partner } = useAuth();
  const [moments, setMoments] = useState<LoveMoment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLogForm, setShowLogForm] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'history' | 'habits'>('history');

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<LoveMoment['category']>('Acts of Kindness');
  const [moodEmoji, setMoodEmoji] = useState('🥰');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [photoUrl, setPhotoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Comment draft for moment cards
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Fetch moments from Supabase
  const fetchMoments = React.useCallback(async () => {
    if (!couple) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('love_moments')
      .select('*')
      .eq('couple_id', couple.id)
      .order('date', { ascending: false });

    if (!error && data) {
      setMoments(data as LoveMoment[]);
    }
    setLoading(false);
  }, [couple]);

  useEffect(() => {
    fetchMoments();

    if (!couple) return;

    // Realtime channel for love moments updates
    const channel = supabase
      .channel('love_moments_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'love_moments', filter: `couple_id=eq.${couple.id}` },
        () => {
          fetchMoments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [couple, fetchMoments]);

  // Calculate Streak & Habits Stats
  const stats = useMemo(() => {
    if (!moments.length) return { currentStreak: 0, totalMoments: 0, thisWeekCount: 0, todayLogged: false };

    const sortedDates = Array.from(new Set(moments.map(m => m.date))).sort().reverse();
    const todayStr = new Date().toISOString().split('T')[0];
    const yesterdayStr = subDays(new Date(), 1).toISOString().split('T')[0];

    const todayLogged = sortedDates.includes(todayStr);

    let currentStreak = 0;
    let checkDate = todayLogged ? new Date() : subDays(new Date(), 1);

    while (true) {
      const dateStr = checkDate.toISOString().split('T')[0];
      if (sortedDates.includes(dateStr)) {
        currentStreak++;
        checkDate = subDays(checkDate, 1);
      } else {
        break;
      }
    }

    // Weekly habit count (last 7 days distinct days logged)
    const last7Days = Array.from({ length: 7 }, (_, i) => subDays(new Date(), i).toISOString().split('T')[0]);
    const distinctDaysThisWeek = new Set(moments.filter(m => last7Days.includes(m.date)).map(m => m.date)).size;

    return {
      currentStreak,
      totalMoments: moments.length,
      thisWeekCount: distinctDaysThisWeek,
      todayLogged,
    };
  }, [moments]);

  // Handle Form Submission
  const handleLogMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couple || !profile) return;
    if (!title.trim() || !description.trim()) {
      toast.error('Please enter a title and description for your moment');
      return;
    }

    setSubmitting(true);
    const newMoment: Partial<LoveMoment> = {
      couple_id: couple.id,
      user_id: profile.user_id,
      sender_name: profile.display_name || profile.username || 'Partner',
      sender_avatar: profile.avatar_url || '💕',
      date,
      category,
      title: title.trim(),
      description: description.trim(),
      mood_emoji: moodEmoji,
      photo_url: photoUrl.trim() || undefined,
      likes: [],
      created_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('love_moments').insert([newMoment]);

    setSubmitting(false);

    if (error) {
      toast.error('Failed to log moment');
    } else {
      toast.success('💕 Love Moment logged successfully!');
      
      // Send real-time notification to partner
      const partnerName = partner?.display_name || 'Partner';
      sendPartnerNotification(
        `💕 New Love Moment Logged!`,
        `${profile.display_name || 'Your partner'} logged: "${title.trim()}"`,
        '/',
        {
          avatar: profile.avatar_url,
          senderName: profile.display_name,
        }
      );

      // Reset Form
      setTitle('');
      setDescription('');
      setPhotoUrl('');
      setShowLogForm(false);
      fetchMoments();
    }
  };

  // Toggle Heart / Like
  const handleToggleLike = async (moment: LoveMoment) => {
    if (!profile) return;

    const currentLikes = moment.likes || [];
    const userLiked = currentLikes.includes(profile.user_id);
    const newLikes = userLiked
      ? currentLikes.filter(id => id !== profile.user_id)
      : [...currentLikes, profile.user_id];

    // Optimistic update
    setMoments(prev =>
      prev.map(m => (m.id === moment.id ? { ...m, likes: newLikes } : m))
    );

    const { error } = await supabase
      .from('love_moments')
      .update({ likes: newLikes })
      .eq('id', moment.id);

    if (error) {
      toast.error('Failed to update heart');
      fetchMoments();
    } else if (!userLiked) {
      toast('❤️ Hearted moment!', { duration: 1500 });
    }
  };

  // Submit Partner Response Comment
  const handleSaveComment = async (momentId: string) => {
    const text = commentDrafts[momentId]?.trim();
    if (!text) return;

    const { error } = await supabase
      .from('love_moments')
      .update({ partner_comment: text })
      .eq('id', momentId);

    if (error) {
      toast.error('Failed to save comment');
    } else {
      toast.success('💬 Response added to Love Moment!');
      setCommentDrafts(prev => ({ ...prev, [momentId]: '' }));
      fetchMoments();
    }
  };

  // Delete Moment
  const handleDeleteMoment = async (momentId: string) => {
    if (!confirm('Are you sure you want to delete this moment?')) return;

    const { error } = await supabase.from('love_moments').delete().eq('id', momentId);
    if (error) {
      toast.error('Failed to delete moment');
    } else {
      toast.success('Moment removed');
      fetchMoments();
    }
  };

  // Random Inspiration Prompt
  const handlePickPrompt = () => {
    const random = INSPIRATION_PROMPTS[Math.floor(Math.random() * INSPIRATION_PROMPTS.length)];
    setDescription(random + ' ');
    toast.info('💡 Inspiration prompt inserted!');
  };

  // Filtered Moments
  const filteredMoments = useMemo(() => {
    return moments.filter(m => {
      const matchesCategory = filterCategory === 'All' || m.category === filterCategory;
      const matchesQuery = 
        m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (m.sender_name && m.sender_name.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCategory && matchesQuery;
    });
  }, [moments, filterCategory, searchQuery]);

  return (
    <div className="w-full max-w-4xl mx-auto h-full flex flex-col p-3 sm:p-6 space-y-5 overflow-y-auto pb-28">
      {/* ── HEADER BANNER ──────────────────────────────────────── */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 bg-gradient-to-br from-rose-500/10 via-background to-pink-500/10 border border-rose-500/20 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Heart className="w-40 h-40 text-rose-500 fill-current animate-pulse-heart" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl gradient-romantic text-white shadow-sm">
                <Sparkles className="w-5 h-5" />
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground">Daily Love Moments</h2>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-lg">
              Log a sweet moment each day to celebrate kindness, connection, and build positive relationship habits together.
            </p>
          </div>

          <Button
            onClick={() => setShowLogForm(!showLogForm)}
            className="gradient-romantic text-white shadow-md hover:scale-105 transition-all gap-2 self-start md:self-auto h-11 px-5 rounded-xl font-semibold"
          >
            {showLogForm ? (
              <>
                <X className="w-4 h-4" />
                <span>Close Form</span>
              </>
            ) : (
              <>
                <Plus className="w-5 h-5 stroke-[2.5]" />
                <span>Log Today's Moment</span>
              </>
            )}
          </Button>
        </div>

        {/* STATS STRIP */}
        <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-4 pt-4 border-t border-border/40">
          <div className="flex flex-col items-center justify-center p-2.5 sm:p-3 rounded-xl bg-background/60 backdrop-blur-md border border-border/50 text-center">
            <div className="flex items-center gap-1 text-rose-500 font-bold text-base sm:text-lg">
              <Flame className="w-4 h-4 sm:w-5 sm:h-5 fill-current animate-bounce" />
              <span>{stats.currentStreak} Days</span>
            </div>
            <span className="text-[10px] sm:text-xs text-muted-foreground font-medium mt-0.5">Habit Streak</span>
          </div>

          <div className="flex flex-col items-center justify-center p-2.5 sm:p-3 rounded-xl bg-background/60 backdrop-blur-md border border-border/50 text-center">
            <div className="flex items-center gap-1 text-pink-500 font-bold text-base sm:text-lg">
              <Award className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>{stats.totalMoments}</span>
            </div>
            <span className="text-[10px] sm:text-xs text-muted-foreground font-medium mt-0.5">Total Captured</span>
          </div>

          <div className="flex flex-col items-center justify-center p-2.5 sm:p-3 rounded-xl bg-background/60 backdrop-blur-md border border-border/50 text-center">
            <div className="flex items-center gap-1 text-amber-500 font-bold text-base sm:text-lg">
              <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>{stats.thisWeekCount} / 7</span>
            </div>
            <span className="text-[10px] sm:text-xs text-muted-foreground font-medium mt-0.5">This Week</span>
          </div>
        </div>
      </div>

      {/* ── LOG MOMENT FORM (EXPANDABLE) ────────────────────────── */}
      <AnimatePresence>
        {showLogForm && (
          <motion.form
            onSubmit={handleLogMoment}
            initial={{ opacity: 0, height: 0, y: -20 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -20 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="glass-card rounded-2xl p-5 sm:p-6 space-y-5 border-2 border-rose-500/30 shadow-xl overflow-hidden bg-background/90"
          >
            <div className="flex items-center justify-between pb-2 border-b border-border/50">
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-rose-500 fill-current" />
                <h3 className="text-base font-bold text-foreground">Log a Love Moment</h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handlePickPrompt}
                className="text-xs text-rose-500 hover:bg-rose-500/10 gap-1.5 h-8"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Inspiration Prompt</span>
              </Button>
            </div>

            {/* Date & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                  Date
                </label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="bg-background/60 border-border"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Smile className="w-3.5 h-3.5 text-muted-foreground" />
                  Feeling / Mood
                </label>
                <div className="flex items-center gap-2">
                  {MOODS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setMoodEmoji(emoji)}
                      className={`text-xl p-2 rounded-xl transition-all ${
                        moodEmoji === emoji
                          ? 'bg-rose-500/25 border-2 border-rose-500 scale-110 shadow-md'
                          : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/20'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Category Chips */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">Category</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`text-xs px-3.5 py-1.5 rounded-full border transition-all flex items-center gap-1.5 font-medium ${
                      category === cat.id
                        ? 'gradient-romantic text-white border-rose-500 shadow-md scale-105 font-bold'
                        : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/20'
                    }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Title */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Title / Headline</label>
              <Input
                placeholder="e.g. Surprise cinnamon latte in bed ☕"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-background/60 border-border"
                required
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Reflection & Detail</label>
              <Textarea
                placeholder="Describe what happened and why it brought warmth or joy to your heart..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="bg-background/60 border-border resize-none"
                required
              />
            </div>

            {/* Submit */}
            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowLogForm(false)}
                className="h-10 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="gradient-romantic text-white shadow-md gap-2 h-10 text-xs font-semibold"
              >
                <Heart className="w-4 h-4 fill-current" />
                <span>Save Love Moment</span>
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* ── SEARCH & FILTER STRIP ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search moments..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 bg-background/60 border-border/70 text-xs h-9 rounded-xl"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide py-1">
          <Badge
            onClick={() => setFilterCategory('All')}
            className={`cursor-pointer text-xs px-3.5 py-1.5 rounded-full transition-all border ${
              filterCategory === 'All'
                ? 'gradient-romantic text-white font-bold shadow-sm border-transparent'
                : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-500/20 font-medium'
            }`}
          >
            All
          </Badge>
          {CATEGORIES.map(cat => (
            <Badge
              key={cat.id}
              onClick={() => setFilterCategory(cat.id)}
              className={`cursor-pointer text-xs px-3.5 py-1.5 rounded-full whitespace-nowrap transition-all border ${
                filterCategory === cat.id
                  ? 'gradient-romantic text-white font-bold shadow-sm border-transparent'
                  : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-500/20 font-medium'
              }`}
            >
              {cat.icon} {cat.label}
            </Badge>
          ))}
        </div>
      </div>

      {/* ── SHARED HISTORY FEED ─────────────────────────────────── */}
      <div className="space-y-4">
        {loading ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            Loading love moments...
          </div>
        ) : filteredMoments.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center space-y-3 bg-rose-500/5 border border-rose-500/20">
            <Heart className="w-12 h-12 text-rose-500/40 mx-auto animate-pulse" />
            <h3 className="text-base font-semibold text-foreground">No love moments found</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Start a daily habit! Tap "Log Today's Moment" above to capture your first sweet relationship memory together.
            </p>
          </div>
        ) : (
          filteredMoments.map((moment) => {
            const categoryObj = CATEGORIES.find(c => c.id === moment.category) || CATEGORIES[0];
            const isAuthor = moment.user_id === profile?.user_id;
            const hasLiked = moment.likes?.includes(profile?.user_id || '');

            return (
              <motion.div
                key={moment.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="glass-card rounded-2xl p-5 space-y-4 border border-rose-500/20 hover:border-rose-500/40 transition-all bg-background/90 shadow-sm relative group"
              >
                {/* Author & Header info */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full gradient-romantic flex items-center justify-center text-white text-base shadow-xs overflow-hidden shrink-0">
                      {moment.sender_avatar?.startsWith('http') ? (
                        <img src={moment.sender_avatar} alt={moment.sender_name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        <span>{moment.sender_avatar || '💕'}</span>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-foreground">
                          {moment.sender_name || 'Partner'}
                        </span>
                        <span className="text-lg">{moment.mood_emoji}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Clock className="w-3 h-3" />
                        <span>
                          {format(parseISO(moment.date), 'MMMM d, yyyy')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge className={`text-[10px] px-2.5 py-0.5 rounded-full border font-medium ${categoryObj.color}`}>
                      {categoryObj.icon} {categoryObj.label}
                    </Badge>

                    {isAuthor && (
                      <button
                        onClick={() => handleDeleteMoment(moment.id)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-full"
                        title="Delete moment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Content */}
                <div className="space-y-1.5 pl-1">
                  <h4 className="text-base font-semibold text-foreground break-words [overflow-wrap:anywhere]">
                    {moment.title}
                  </h4>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {moment.description}
                  </p>
                </div>

                {/* Optional Photo */}
                {moment.photo_url && (
                  <div className="rounded-xl overflow-hidden max-h-60 bg-black/5 border border-border">
                    <img src={moment.photo_url} alt="Love moment photo" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </div>
                )}

                {/* Footer Interactions (Heart & Partner Comment) */}
                <div className="pt-3 border-t border-border/40 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => handleToggleLike(moment)}
                      className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-all border ${
                        hasLiked
                          ? 'bg-rose-500/20 text-rose-500 border-rose-500/40 shadow-xs'
                          : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-500/20'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${hasLiked ? 'fill-current text-rose-500' : ''}`} />
                      <span>{moment.likes?.length || 0} {moment.likes?.length === 1 ? 'Heart' : 'Hearts'}</span>
                    </button>

                    <span className="text-[10px] text-muted-foreground">
                      Captured with love 💕
                    </span>
                  </div>

                  {/* Existing Partner Comment */}
                  {moment.partner_comment ? (
                    <div className="bg-rose-500/5 rounded-xl p-3 border border-rose-500/20 text-xs space-y-1">
                      <span className="font-semibold text-rose-500 text-[11px] flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" />
                        Partner Note:
                      </span>
                      <p className="text-muted-foreground italic break-words [overflow-wrap:anywhere]">
                        "{moment.partner_comment}"
                      </p>
                    </div>
                  ) : (
                    /* Add Comment Bar */
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Add a sweet reply note..."
                        value={commentDrafts[moment.id] || ''}
                        onChange={(e) => setCommentDrafts(prev => ({ ...prev, [moment.id]: e.target.value }))}
                        className="text-xs h-8 bg-background/50 border-border"
                      />
                      <Button
                        size="sm"
                        onClick={() => handleSaveComment(moment.id)}
                        className="h-8 text-xs gradient-romantic text-white shrink-0"
                      >
                        Reply
                      </Button>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
}
