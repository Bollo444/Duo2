import { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useSyncSetting } from '@/hooks/useSyncSetting';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Palette, Type, Heart, Calendar, Loader2, User, Upload, LogOut, Trash2, Bell, Shield, Lock, Key, KeyRound, Copy, Check, Link2, Search, UserPlus, Users, Link, Unlink, RefreshCw, Wrench } from 'lucide-react';
import { ThemeSettings } from './ThemeSettings';
import { AppLockSettings } from '../app-lock/AppLockSettings';
import { CelebrationSettings } from './CelebrationSettings';
import { isE2EESetup, setPrivacyKey } from '@/lib/crypto';
import { sendPartnerNotification, requestNotificationPermission } from '@/lib/notifications';
// import { PremiumPortal } from './PremiumPortal'; // TEMPORARILY DISABLED

const MOODS = [
  { value: 'happy', label: 'Happy 😊', emoji: '😊' },
  { value: 'tired', label: 'Tired 😴', emoji: '😴' },
  { value: 'miss_you', label: 'Miss you 💕', emoji: '💕' },
  { value: 'busy', label: 'Busy 💼', emoji: '💼' },
  { value: 'excited', label: 'Excited 🎉', emoji: '🎉' },
  { value: 'relaxed', label: 'Relaxed 😌', emoji: '😌' },
];

const FONTS = [
  { value: 'default', label: 'Default (Inter)' },
  { value: 'elegant', label: 'Elegant (Playfair)' },
  { value: 'playful', label: 'Playful (Dancing Script)' },
  { value: 'modern', label: 'Modern (Quicksand)' },
  { value: 'cozy', label: 'Cozy (Cormorant)' },
];

const COUPLE_ICONS = ['💕', '❤️', '💖', '💗', '💘', '🥰', '😘', '🌹', '✨', '🦋'];

interface SearchResult {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  couple_code: string;
}

interface AdminProfile {
  id: string;
  user_id: string;
  username: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  mood: string;
  couple_code: string | null;
  is_paired: boolean;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

interface AdminCouple {
  id: string;
  user1_id: string;
  user2_id: string;
  anniversary_date: string | null;
  next_visit_date: string | null;
  couple_icon: string;
  primary_color: string;
  secondary_color: string;
  font_choice: string;
  chat_background_url?: string;
  gallery_pin?: string;
  created_at: string;
}

export function Settings() {
  const { profile, couple, refreshProfile } = useAuth();
  const { syncEnabled, toggleSync } = useSyncSetting();
  const [loading, setLoading] = useState(false);
  const [privacyKey, setPrivacyKeyInput] = useState('');
  const [isE2EEActive, setIsE2EEActive] = useState(isE2EESetup());
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [mood, setMood] = useState(profile?.mood || 'happy');
  const [fontChoice, setFontChoice] = useState(couple?.font_choice || 'default');
  const [coupleIcon, setCoupleIcon] = useState(couple?.couple_icon || '💕');
  const [anniversaryDate, setAnniversaryDate] = useState(
    couple?.anniversary_date || ''
  );
  const [nextVisitDate, setNextVisitDate] = useState(
    couple?.next_visit_date ? couple.next_visit_date.split('T')[0] : ''
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || '');
      setMood(profile.mood || 'happy');
    }
  }, [profile]);

  useEffect(() => {
    if (couple) {
      setFontChoice(couple.font_choice || 'default');
      setCoupleIcon(couple.couple_icon || '💕');
      setAnniversaryDate(couple.anniversary_date || '');
      setNextVisitDate(
        typeof couple.next_visit_date === 'string' && couple.next_visit_date
          ? couple.next_visit_date.split('T')[0]
          : ''
      );
    }
  }, [couple]);

  // Pairing states for un-paired users inside Settings
  const [partnerCode, setPartnerCode] = useState('');
  const [loadingPairing, setLoadingPairing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  // Admin Panel states for creator (ariel.m@decouvertquatrieme.online)
  const [allProfiles, setAllProfiles] = useState<AdminProfile[]>([]);
  const [allCouples, setAllCouples] = useState<AdminCouple[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [adminSearchQuery, setAdminSearchQuery] = useState('');
  const [adminPairUser1, setAdminPairUser1] = useState('');
  const [adminPairUser2, setAdminPairUser2] = useState('');
  const [unpairTargetProfile, setUnpairTargetProfile] = useState<AdminProfile | null>(null);
  const [resetPasswordTargetProfile, setResetPasswordTargetProfile] = useState<AdminProfile | null>(null);
  const [deleteTargetProfile, setDeleteTargetProfile] = useState<AdminProfile | null>(null);
  const [adminNewPassword, setAdminNewPassword] = useState('');

  // Admin Create User states
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleAdminResetPassword = (p: AdminProfile) => {
    setResetPasswordTargetProfile(p);
    setAdminNewPassword('');
  };

  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    const cleanUsername = newUsername.trim().toLowerCase();
    const cleanDisplayName = newDisplayName.trim() || cleanUsername;
    const cleanPassword = newPassword.trim() || 'secret123';

    if (!cleanEmail || !cleanUsername) {
      toast.error('Email and Username are required');
      return;
    }

    // Check duplicate email
    if (allProfiles.some(p => p.email?.toLowerCase() === cleanEmail)) {
      toast.error(`A profile with email "${cleanEmail}" already exists!`);
      return;
    }

    // Check duplicate username
    if (allProfiles.some(p => p.username?.toLowerCase() === cleanUsername)) {
      toast.error(`A profile with username "${cleanUsername}" already exists!`);
      return;
    }

    setLoadingAdmin(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

      if (supabaseUrl && supabaseAnonKey) {
        const { createClient } = await import('@supabase/supabase-js');
        // Create a temporary client that doesn't persist the session,
        // so the current admin user is not logged out during the process.
        const tempSupabase = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false }
        });

        const { data: signUpData, error: signUpErr } = await tempSupabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: {
            data: {
              username: cleanUsername,
              display_name: cleanDisplayName,
            }
          }
        });

        if (signUpErr) throw signUpErr;

        if (signUpData.user) {
          // Wait a small bit for DB triggers, then update the newly created profile
          const { error: updateErr } = await supabase
            .from('profiles')
            .update({
              display_name: cleanDisplayName,
              onboarding_completed: true,
            })
            .eq('user_id', signUpData.user.id);

          if (updateErr) {
            console.error('Failed to update profile display name:', updateErr);
          }
        }
      } else {
        // Local database emulator fallback (offline-first mode)
        const newUserId = 'user-' + crypto.randomUUID();
        const newProfile = {
          id: crypto.randomUUID(),
          user_id: newUserId,
          username: cleanUsername,
          email: cleanEmail,
          display_name: cleanDisplayName,
          avatar_url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop',
          mood: 'neutral',
          couple_code: Math.floor(100000 + Math.random() * 900000).toString(),
          is_paired: false,
          onboarding_completed: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        const { error: insertErr } = await supabase
          .from('profiles')
          .insert(newProfile);

        if (insertErr) throw insertErr;
      }

      toast.success(`Created profile for ${cleanDisplayName} (@${cleanUsername})! 💕`);
      setNewEmail('');
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setIsCreateUserOpen(false);
      await loadAdminData();
    } catch (err: unknown) {
      console.error('Failed to create user profile:', err);
      const errMsg = err instanceof Error ? err.message : 'Failed to create user profile';
      toast.error(errMsg);
    } finally {
      setLoadingAdmin(false);
    }
  };

  const loadAdminData = useCallback(async () => {
    if (profile?.email !== 'ariel.m@decouvertquatrieme.online') return;
    setLoadingAdmin(true);
    try {
      const profilesRes = await supabase.from('profiles').select('*');
      const couplesRes = await supabase.from('couples').select('*');
      if (profilesRes.data) {
        setAllProfiles(profilesRes.data as AdminProfile[]);
      }
      if (couplesRes.data) {
        setAllCouples(couplesRes.data as AdminCouple[]);
      }
    } catch (err) {
      console.error('Failed to load admin data:', err);
      toast.error('Failed to load registered users database');
    } finally {
      setLoadingAdmin(false);
    }
  }, [profile?.email]);

  useEffect(() => {
    if (profile?.email === 'ariel.m@decouvertquatrieme.online') {
      loadAdminData();
    }
  }, [profile?.email, loadAdminData]);

  const handleAdminPair = async () => {
    if (!adminPairUser1 || !adminPairUser2) {
      toast.error('Please select two users to pair');
      return;
    }
    if (adminPairUser1 === adminPairUser2) {
      toast.error('Cannot pair a user with themselves');
      return;
    }

    setLoadingAdmin(true);
    try {
      const user1 = allProfiles.find(p => p.user_id === adminPairUser1);
      const user2 = allProfiles.find(p => p.user_id === adminPairUser2);

      if (!user1 || !user2) {
        toast.error('Selected user not found');
        setLoadingAdmin(false);
        return;
      }

      // Check if either is already paired
      const isUser1Paired = allCouples.some(c => c.user1_id === adminPairUser1 || c.user2_id === adminPairUser1);
      const isUser2Paired = allCouples.some(c => c.user1_id === adminPairUser2 || c.user2_id === adminPairUser2);

      if (isUser1Paired) {
        toast.error(`${user1.display_name || user1.username} is already paired! Please unpair them first.`);
        setLoadingAdmin(false);
        return;
      }
      if (isUser2Paired) {
        toast.error(`${user2.display_name || user2.username} is already paired! Please unpair them first.`);
        setLoadingAdmin(false);
        return;
      }

      // Insert real couple record in Supabase
      const { error: coupleErr } = await supabase
        .from('couples')
        .insert({
          user1_id: adminPairUser1,
          user2_id: adminPairUser2,
          couple_icon: '💕',
          primary_color: '350 89% 60%',
          secondary_color: '350 80% 95%',
          font_choice: 'default',
        });

      if (coupleErr) throw coupleErr;

      // Update profiles to paired in Supabase
      const { error: p1Err } = await supabase
        .from('profiles')
        .update({ is_paired: true })
        .eq('user_id', adminPairUser1);

      if (p1Err) throw p1Err;

      const { error: p2Err } = await supabase
        .from('profiles')
        .update({ is_paired: true })
        .eq('user_id', adminPairUser2);

      if (p2Err) throw p2Err;

      toast.success(`Successfully paired ${user1.display_name || user1.username} & ${user2.display_name || user2.username}! 💕`);
      setAdminPairUser1('');
      setAdminPairUser2('');
      await loadAdminData();
      await refreshProfile();
    } catch (err: unknown) {
      console.error(err);
      const errMsg = err instanceof Error ? err.message : 'Failed to pair users';
      toast.error(errMsg);
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleAdminUnpair = async (userId: string) => {
    setLoadingAdmin(true);
    try {
      const targetCouple = allCouples.find(c => c.user1_id === userId || c.user2_id === userId);
      if (!targetCouple) {
        toast.error('No couple connection found for this user');
        setLoadingAdmin(false);
        return;
      }

      const user1Id = targetCouple.user1_id;
      const user2Id = targetCouple.user2_id;

      // Delete couple record from Supabase
      const { error: deleteErr } = await supabase
        .from('couples')
        .delete()
        .eq('id', targetCouple.id);

      if (deleteErr) throw deleteErr;

      // Update profiles to unpaired in Supabase
      const { error: p1Err } = await supabase
        .from('profiles')
        .update({ is_paired: false })
        .eq('user_id', user1Id);

      if (p1Err) throw p1Err;

      const { error: p2Err } = await supabase
        .from('profiles')
        .update({ is_paired: false })
        .eq('user_id', user2Id);

      if (p2Err) throw p2Err;

      toast.success('Successfully unpaired couple connection!');
      await loadAdminData();
      await refreshProfile();
    } catch (err: unknown) {
      console.error(err);
      const errMsg = err instanceof Error ? err.message : 'Failed to unpair users';
      toast.error(errMsg);
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleAdminDeleteProfile = async (targetProfile: AdminProfile) => {
    if (!targetProfile) return;
    setLoadingAdmin(true);
    try {
      // 1. Unpair if they are currently in a couple
      const targetCouple = allCouples.find(c => c.user1_id === targetProfile.user_id || c.user2_id === targetProfile.user_id);
      if (targetCouple) {
        const partnerId = targetCouple.user1_id === targetProfile.user_id ? targetCouple.user2_id : targetCouple.user1_id;

        await supabase.from('couples').delete().eq('id', targetCouple.id);

        if (partnerId) {
          await supabase.from('profiles').update({ is_paired: false }).eq('user_id', partnerId);
        }
      }

      // 2. Delete profile record from Supabase table
      const { error: deleteErr } = await supabase
        .from('profiles')
        .delete()
        .eq('id', targetProfile.id);

      if (deleteErr) {
        // Fallback delete by user_id
        await supabase.from('profiles').delete().eq('user_id', targetProfile.user_id);
      }

      // 3. Clean up local mock_db_profiles cache if present
      const mockProfilesRaw = localStorage.getItem('mock_db_profiles');
      if (mockProfilesRaw) {
        try {
          const mockProfiles = JSON.parse(mockProfilesRaw);
          const filtered = mockProfiles.filter((p: { id?: string; user_id?: string; email?: string }) => 
            p.id !== targetProfile.id && 
            p.user_id !== targetProfile.user_id && 
            p.email?.toLowerCase() !== targetProfile.email?.toLowerCase()
          );
          localStorage.setItem('mock_db_profiles', JSON.stringify(filtered));
        } catch (e) {
          console.error('Error updating mock_db_profiles:', e);
        }
      }

      // 4. Clean up mock_passwords cache if present
      const mockPasswordsRaw = localStorage.getItem('mock_passwords');
      if (mockPasswordsRaw && targetProfile.email) {
        try {
          const mockPasswords = JSON.parse(mockPasswordsRaw);
          delete mockPasswords[targetProfile.email.toLowerCase()];
          localStorage.setItem('mock_passwords', JSON.stringify(mockPasswords));
        } catch (e) {
          console.error('Error updating mock_passwords:', e);
        }
      }

      toast.success(`Permanently erased account and profile for ${targetProfile.display_name || targetProfile.username}! 🗑️`);
      setDeleteTargetProfile(null);
      await loadAdminData();
      await refreshProfile();
    } catch (err: unknown) {
      console.error('Failed to delete profile:', err);
      const errMsg = err instanceof Error ? err.message : 'Failed to delete user profile';
      toast.error(errMsg);
    } finally {
      setLoadingAdmin(false);
    }
  };

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'granted') {
      setNotificationsEnabled(true);
    }
  }, []);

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
    handlePair(user.couple_code);
  };

  const handlePair = async (codeToUse?: string) => {
    const code = codeToUse || partnerCode;
    if (!code.trim() || !profile) return;

    setLoadingPairing(true);
    try {
      const { data: partnerProfile, error: findError } = await supabase
        .from('profiles')
        .select('*')
        .eq('couple_code', code.toUpperCase())
        .single();

      if (findError || !partnerProfile) {
        toast.error('Invalid couple code. Please check and try again.');
        setLoadingPairing(false);
        return;
      }

      if (partnerProfile.user_id === profile.user_id) {
        toast.error("You can't pair with yourself!");
        setLoadingPairing(false);
        return;
      }

      if (partnerProfile.is_paired) {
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
          await supabase.from('profiles').update({ is_paired: true }).eq('user_id', profile.user_id);
          await refreshProfile();
          toast.success('Successfully paired! 💕');
          setLoadingPairing(false);
          return;
        } else {
          toast.error('This user is already paired with someone.');
          setLoadingPairing(false);
          return;
        }
      }

      const { error: coupleError } = await supabase.from('couples').insert({
        user1_id: profile.user_id,
        user2_id: partnerProfile.user_id,
      });

      if (coupleError) {
        toast.error('Failed to create pair. Please try again.');
        setLoadingPairing(false);
        return;
      }

      await Promise.all([
        supabase.from('profiles').update({ is_paired: true }).eq('user_id', profile.user_id),
        supabase.from('profiles').update({ is_paired: true }).eq('user_id', partnerProfile.user_id),
      ]);

      toast.success('Successfully paired! 💕');
      await refreshProfile();
      window.location.reload();
    } catch (err) {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setLoadingPairing(false);
    }
  };

  const toggleNotifications = async () => {
    if (!('Notification' in window)) {
      toast.error('This browser does not support notifications');
      return;
    }

    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      toast.info('Notifications disabled in app settings');
    } else {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        // Subscribe to Web Push
        const { subscribeToPushNotifications } = await import('@/lib/serviceWorker');
        const subscription = await subscribeToPushNotifications();
        if (subscription) {
          setNotificationsEnabled(true);
          toast.success('Push notifications enabled!');
        } else {
          setNotificationsEnabled(false);
          toast.error('Failed to subscribe to push notifications');
        }
      } else {
        setNotificationsEnabled(false);
        toast.error('Permission denied');
      }
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const file = event.target.files?.[0];
      if (!file || !profile) return;

      const fileExt = file.name.split('.').pop();
      const filePath = `${profile.user_id}/${Math.random()}.${fileExt}`;

      setLoading(true);
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('user_id', profile.user_id);

      if (updateError) throw updateError;

      toast.success('Avatar updated!');
      await refreshProfile();
    } catch (error) {
      toast.error('Error uploading avatar');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleUnpair = async () => {
    try {
      setLoading(true);
      const { error } = await supabase.rpc('unpair_users');

      if (error) throw error;

      toast.success('Unpaired successfully');
      window.location.reload(); // Force reload to reset state
    } catch (error) {
      toast.error('Failed to unpair');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      setLoading(true);
      // 1. If paired, unpair first to clear relationships
      if (couple) {
        const { error: unpairErr } = await supabase.rpc('unpair_users');
        if (unpairErr) throw unpairErr;
      }

      // 2. Delete the profile record
      if (profile) {
        const { error: deleteErr } = await supabase
          .from('profiles')
          .delete()
          .eq('user_id', profile.user_id);
        if (deleteErr) throw deleteErr;
      }

      // 3. Sign out the user session
      await supabase.auth.signOut();
      toast.success('Your account has been permanently deleted');
      window.location.reload();
    } catch (error) {
      toast.error('Failed to delete account');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const saveProfile = async () => {
    if (!profile) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: displayName,
          mood,
        })
        .eq('user_id', profile.user_id);

      if (error) throw error;

      toast.success('Profile updated!');
      await refreshProfile();
    } catch (err) {
      toast.error('Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const saveCoupleSettings = async () => {
    if (!couple) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('couples')
        .update({
          font_choice: fontChoice,
          couple_icon: coupleIcon,
          anniversary_date: anniversaryDate || null,
          next_visit_date: nextVisitDate ? new Date(nextVisitDate).toISOString() : null,
        })
        .eq('id', couple.id);

      if (error) throw error;

      toast.success('Settings saved!');
      await refreshProfile();
    } catch (err) {
      toast.error('Failed to save settings');
    } finally {
      setLoading(false);
    }
  };

  const handleSetPrivacyKey = () => {
    if (privacyKey.length < 8) {
      toast.error('Privacy key must be at least 8 characters long');
      return;
    }
    setPrivacyKey(privacyKey);
    setIsE2EEActive(true);
    setPrivacyKeyInput('');
    toast.success('End-to-End Encryption activated! 💕');
  };

  const filteredProfiles = allProfiles.filter(p => {
    const q = adminSearchQuery.toLowerCase();
    return (
      p.email?.toLowerCase().includes(q) ||
      p.username?.toLowerCase().includes(q) ||
      p.display_name?.toLowerCase().includes(q) ||
      p.couple_code?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 overflow-y-auto p-4 pb-32">
      <div className={`${profile?.email === 'ariel.m@decouvertquatrieme.online' ? 'max-w-4xl' : 'max-w-lg'} mx-auto space-y-8`}>
        <div className="flex items-center justify-between">
          <h2 className="font-elegant text-2xl font-semibold text-foreground">
            Settings
          </h2>
          {profile?.email === 'ariel.m@decouvertquatrieme.online' && (
            <span className="text-xs bg-red-500/15 text-red-500 border border-red-500/20 px-3 py-1 rounded-full font-mono font-medium tracking-wide">
              Administrator Logged In
            </span>
          )}
        </div>

        {/* Creator Administration Portal */}
        {profile?.email === 'ariel.m@decouvertquatrieme.online' && (
          <div className="glass-card rounded-xl p-6 space-y-6 border border-primary/30 shadow-glow relative overflow-hidden animate-scale-in">
            <div className="absolute top-0 right-0 w-24 h-24 bg-primary/10 rounded-bl-full pointer-events-none" />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/60">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground text-lg flex items-center gap-2">
                    Creator Admin Control Panel
                    <span className="text-[10px] font-mono font-normal uppercase bg-primary/20 text-primary px-2 py-0.5 rounded-full tracking-wider">
                      Sysop
                    </span>
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Link/unpair accounts, look up folder security PINs, and troubleshoot registered users.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Dialog open={isCreateUserOpen} onOpenChange={setIsCreateUserOpen}>
                  <DialogTrigger asChild>
                    <Button
                      size="sm"
                      className="gap-1.5 gradient-romantic h-9 text-xs shadow-sm"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Create New Profile
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
                        <UserPlus className="h-5 w-5 text-primary" />
                        Create New User Profile
                      </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleAdminCreateUser} className="space-y-4 pt-2">
                      <p className="text-xs text-muted-foreground">
                        Directly provision a new registered user profile in the database.
                      </p>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium">Email Address *</Label>
                        <Input
                          type="email"
                          placeholder="Enter partner email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          required
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium">Username *</Label>
                        <Input
                          type="text"
                          placeholder="e.g. partner_handle"
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          required
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium">Display Name (Optional)</Label>
                        <Input
                          type="text"
                          placeholder="e.g. Sweetheart"
                          value={newDisplayName}
                          onChange={(e) => setNewDisplayName(e.target.value)}
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium">Initial Password (Optional)</Label>
                        <Input
                          type="password"
                          placeholder="•••••••• (Default: secret123)"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="text-xs"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setIsCreateUserOpen(false)}
                          className="text-xs"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          disabled={loadingAdmin || !newEmail.trim() || !newUsername.trim()}
                          size="sm"
                          className="text-xs gradient-romantic gap-1.5"
                        >
                          {loadingAdmin ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <UserPlus className="h-3.5 w-3.5" />
                              Create Profile
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>

                <Button
                  onClick={() => {
                    const next = toggleSync();
                    loadAdminData();
                    if (next) {
                      toast.success('Sync Enabled: Real-time messages & reactions active');
                    } else {
                      toast.info('Sync Disabled: Messages & reactions will show upon refresh');
                    }
                  }}
                  variant={syncEnabled ? "default" : "outline"}
                  size="sm"
                  disabled={loadingAdmin}
                  className={`gap-2 h-9 text-xs font-medium transition-all ${
                    syncEnabled 
                      ? 'gradient-romantic text-white shadow-sm' 
                      : 'bg-background/80 text-muted-foreground border-border'
                  }`}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${(loadingAdmin || syncEnabled) ? 'animate-spin' : ''}`} />
                  Sync
                </Button>
              </div>
            </div>

            {/* Grid layout for admin features */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Left Column Controls */}
              <div className="md:col-span-1 space-y-4">
                {/* Quick Create Profile Panel */}
                <div className="bg-secondary/20 rounded-xl p-4 border border-border/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                      <UserPlus className="h-3.5 w-3.5" />
                      Create New Profile
                    </div>
                  </div>
                  <form onSubmit={handleAdminCreateUser} className="space-y-2.5 pt-1">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Email Address *</Label>
                      <Input
                        type="email"
                        placeholder="Enter email address"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        required
                        className="h-8 text-xs bg-background/60"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Username *</Label>
                      <Input
                        type="text"
                        placeholder="username"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        required
                        className="h-8 text-xs bg-background/60"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Display Name</Label>
                      <Input
                        type="text"
                        placeholder="Display Name"
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        className="h-8 text-xs bg-background/60"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Password</Label>
                      <Input
                        type="password"
                        placeholder="••••••••"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="h-8 text-xs bg-background/60"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={loadingAdmin || !newEmail.trim() || !newUsername.trim()}
                      className="w-full text-xs h-8 gradient-romantic gap-1.5 mt-1"
                    >
                      {loadingAdmin ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <UserPlus className="h-3.5 w-3.5" />
                          Add User to Database
                        </>
                      )}
                    </Button>
                  </form>
                </div>

                {/* Force Linker Panel */}
                <div className="bg-secondary/20 rounded-xl p-4 border border-border/40 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                    <Link className="h-3.5 w-3.5" />
                    Manual Force-Linker
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed font-sans">
                    Individually link any two users who are struggling to pair. This will establish an active server connection.
                  </p>

                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">User A (First Partner)</Label>
                    <select
                      value={adminPairUser1}
                      onChange={(e) => setAdminPairUser1(e.target.value)}
                      className="w-full text-xs rounded-md border border-input bg-background px-3 py-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <option value="">Select first user...</option>
                      {allProfiles.map((p) => (
                        <option key={p.user_id} value={p.user_id} disabled={p.user_id === adminPairUser2}>
                          {p.display_name || p.username} ({p.email}) {p.is_paired ? '🔒 Paired' : '🔓 Unpaired'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[11px]">User B (Second Partner)</Label>
                    <select
                      value={adminPairUser2}
                      onChange={(e) => setAdminPairUser2(e.target.value)}
                      className="w-full text-xs rounded-md border border-input bg-background px-3 py-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <option value="">Select second user...</option>
                      {allProfiles.map((p) => (
                        <option key={p.user_id} value={p.user_id} disabled={p.user_id === adminPairUser1}>
                          {p.display_name || p.username} ({p.email}) {p.is_paired ? '🔒 Paired' : '🔓 Unpaired'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    onClick={handleAdminPair}
                    disabled={loadingAdmin || !adminPairUser1 || !adminPairUser2}
                    className="w-full text-xs h-9 gradient-romantic"
                  >
                    {loadingAdmin ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5 mr-1.5" />
                        Create Server Pairing
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

              {/* Directory Panel (Right 2/3 columns on large screens) */}
              <div className="md:col-span-2 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Users className="h-3.5 w-3.5" />
                    Registered Directory ({filteredProfiles.length} total)
                  </div>
                  <div className="relative w-full sm:w-48">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                    <Input
                      placeholder="Search users..."
                      value={adminSearchQuery}
                      onChange={(e) => setAdminSearchQuery(e.target.value)}
                      className="pl-8 h-8 text-xs bg-background/50"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-border bg-card/30 max-h-[350px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-secondary/40 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider sticky top-0 backdrop-blur">
                        <th className="p-2.5">User</th>
                        <th className="p-2.5">Email</th>
                        <th className="p-2.5">Details / PIN</th>
                        <th className="p-2.5">Joined</th>
                        <th className="p-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 text-xs">
                      {loadingAdmin && allProfiles.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-muted-foreground">
                            <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-primary" />
                            Loading registration logs...
                          </td>
                        </tr>
                      ) : filteredProfiles.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-muted-foreground font-mono text-xs">
                            No registered profiles found matching "{adminSearchQuery}"
                          </td>
                        </tr>
                      ) : (
                        filteredProfiles.map((p) => {
                          const userCouple = allCouples.find(c => c.user1_id === p.user_id || c.user2_id === p.user_id);
                          const partnerId = userCouple ? (userCouple.user1_id === p.user_id ? userCouple.user2_id : userCouple.user1_id) : null;
                          const partner = partnerId ? allProfiles.find(ap => ap.user_id === partnerId) : null;
                          const signupDate = p.created_at ? new Date(p.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown';

                          return (
                            <tr key={p.id} className="hover:bg-secondary/10 transition-colors">
                              <td className="p-2.5">
                                <div className="flex items-center gap-2">
                                  <Avatar className="h-6 w-6">
                                    <AvatarImage src={p.avatar_url || ''} />
                                    <AvatarFallback className="text-[10px]">{p.display_name?.[0] || p.username?.[0] || '?'}</AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-foreground truncate max-w-[110px]" title={p.display_name || p.username}>
                                      {p.display_name || p.username}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground font-mono truncate">@{p.username}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="p-2.5">
                                <span className="font-mono text-[11px] truncate block max-w-[120px] select-all text-muted-foreground" title={p.email}>
                                  {p.email}
                                </span>
                              </td>
                              <td className="p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded-full ${p.is_paired ? 'bg-green-500/10 text-green-500' : 'bg-yellow-500/10 text-yellow-500'}`}>
                                    {p.is_paired ? 'Paired' : 'Single'}
                                  </span>
                                  {p.couple_code && (
                                    <span className="text-[9px] font-mono bg-secondary px-1.5 py-0.5 rounded text-muted-foreground" title="Personal Invite Code">
                                      {p.couple_code}
                                    </span>
                                  )}
                                </div>
                                {userCouple && (
                                  <div className="text-[10px] text-muted-foreground font-medium space-y-0.5">
                                    {partner && (
                                      <p className="truncate max-w-[130px]">
                                        Partner: <span className="text-foreground font-semibold">{partner.display_name || partner.username}</span>
                                      </p>
                                    )}
                                    {userCouple.gallery_pin ? (
                                      <p className="font-mono text-primary flex items-center gap-1">
                                        <Lock className="h-2.5 w-2.5 shrink-0" />
                                        Folder PIN: <span className="bg-primary/10 px-1 py-0.2 rounded font-bold">{userCouple.gallery_pin}</span>
                                      </p>
                                    ) : (
                                      <p className="text-[9px] text-muted-foreground/60 italic">No Private PIN set</p>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="p-2.5 font-mono text-[10px] text-muted-foreground">
                                {signupDate}
                              </td>
                              <td className="p-2.5 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleAdminResetPassword(p)}
                                    className="h-7 w-7 text-primary hover:text-primary hover:bg-primary/10"
                                    title={`Set/Reset password for ${p.display_name || p.username}`}
                                  >
                                    <KeyRound className="h-3.5 w-3.5" />
                                  </Button>
                                  {p.is_paired ? (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => setUnpairTargetProfile(p)}
                                      className="h-7 w-7 text-amber-500 hover:text-amber-500 hover:bg-amber-500/10"
                                      title="Force Unpair users"
                                    >
                                      <Unlink className="h-3.5 w-3.5" />
                                    </Button>
                                  ) : null}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setDeleteTargetProfile(p)}
                                    className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                                    title={`Erase account & profile for ${p.display_name || p.username}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Admin Password Reset Dialog */}
            <Dialog open={!!resetPasswordTargetProfile} onOpenChange={(open) => { if (!open) setResetPasswordTargetProfile(null); }}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
                    <KeyRound className="h-5 w-5 text-primary" />
                    Set Password for {resetPasswordTargetProfile?.display_name || resetPasswordTargetProfile?.username}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  <p className="text-xs text-muted-foreground">
                    Enter the new password for <span className="font-semibold text-foreground">{resetPasswordTargetProfile?.email}</span>.
                  </p>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">New Password</Label>
                    <Input
                      type="password"
                      placeholder="Minimum 6 characters"
                      value={adminNewPassword}
                      onChange={(e) => setAdminNewPassword(e.target.value)}
                      className="text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setResetPasswordTargetProfile(null);
                        setAdminNewPassword('');
                      }}
                      className="text-xs"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={async () => {
                        if (!resetPasswordTargetProfile) return;
                        if (adminNewPassword.length < 6) {
                          toast.error('Password must be at least 6 characters.');
                          return;
                        }
                        setLoadingAdmin(true);
                        try {
                          const passwords = JSON.parse(localStorage.getItem('mock_passwords') || '{}');
                          passwords[resetPasswordTargetProfile.email.toLowerCase()] = adminNewPassword;
                          localStorage.setItem('mock_passwords', JSON.stringify(passwords));
                          toast.success(`Password updated for ${resetPasswordTargetProfile.display_name || resetPasswordTargetProfile.username} (${resetPasswordTargetProfile.email})! 💕`);
                          setResetPasswordTargetProfile(null);
                          setAdminNewPassword('');
                        } catch (err) {
                          toast.error('Failed to update user password');
                        } finally {
                          setLoadingAdmin(false);
                        }
                      }}
                      disabled={loadingAdmin || adminNewPassword.length < 6}
                      className="text-xs gradient-romantic"
                    >
                      {loadingAdmin ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Set Password'}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            {/* Admin Force Unpair AlertDialog */}
            <AlertDialog open={!!unpairTargetProfile} onOpenChange={(open) => { if (!open) setUnpairTargetProfile(null); }}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Force Unpair Users?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to force unpair <span className="font-semibold text-foreground">{unpairTargetProfile?.display_name || unpairTargetProfile?.username}</span> from their partner? This will instantly terminate their couple connection and restore both profiles to single status.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel onClick={() => setUnpairTargetProfile(null)}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                    onClick={async () => {
                      if (!unpairTargetProfile) return;
                      const userId = unpairTargetProfile.user_id;
                      setLoadingAdmin(true);
                      try {
                        const targetCouple = allCouples.find(c => c.user1_id === userId || c.user2_id === userId);
                        if (!targetCouple) {
                          toast.error('No couple connection found for this user');
                          return;
                        }

                        const user1Id = targetCouple.user1_id;
                        const user2Id = targetCouple.user2_id;

                        // Delete couple record from Supabase
                        const { error: deleteErr } = await supabase
                          .from('couples')
                          .delete()
                          .eq('id', targetCouple.id);

                        if (deleteErr) throw deleteErr;

                        // Update profiles to unpaired in Supabase
                        const { error: p1Err } = await supabase
                          .from('profiles')
                          .update({ is_paired: false })
                          .eq('user_id', user1Id);

                        if (p1Err) throw p1Err;

                        const { error: p2Err } = await supabase
                          .from('profiles')
                          .update({ is_paired: false })
                          .eq('user_id', user2Id);

                        if (p2Err) throw p2Err;

                        toast.success('Successfully unpaired couple connection!');
                        setUnpairTargetProfile(null);
                        await loadAdminData();
                        await refreshProfile();
                      } catch (err: unknown) {
                        console.error(err);
                        const errMsg = err instanceof Error ? err.message : 'Failed to unpair users';
                        toast.error(errMsg);
                      } finally {
                        setLoadingAdmin(false);
                      }
                    }}
                  >
                    {loadingAdmin ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Yes, Force Unpair'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Admin Erase Profile Dialog */}
            <Dialog open={!!deleteTargetProfile} onOpenChange={(open) => { if (!open) setDeleteTargetProfile(null); }}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-destructive">
                    <Trash2 className="h-5 w-5 text-destructive" />
                    Erase Account & Profile
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 text-xs text-destructive space-y-1">
                    <p className="font-semibold">⚠️ Irreversible Action</p>
                    <p>
                      Are you sure you want to permanently delete the profile for{' '}
                      <span className="font-bold underline">{deleteTargetProfile?.display_name || deleteTargetProfile?.username}</span>?
                    </p>
                  </div>
                  <div className="text-xs space-y-1 font-mono bg-secondary/60 p-3 rounded-lg border border-border">
                    <p><span className="text-muted-foreground">Email:</span> <span className="text-foreground font-semibold">{deleteTargetProfile?.email}</span></p>
                    <p><span className="text-muted-foreground">Username:</span> <span className="text-foreground font-semibold">@{deleteTargetProfile?.username}</span></p>
                    <p><span className="text-muted-foreground">Status:</span> <span className="text-foreground font-semibold">{deleteTargetProfile?.is_paired ? 'Paired' : 'Single'}</span></p>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    This will permanently erase their profile record, unpair any connected partner, and free up their email address so it can be re-registered or re-created cleanly.
                  </p>
                </div>
                <DialogFooter className="gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setDeleteTargetProfile(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => deleteTargetProfile && handleAdminDeleteProfile(deleteTargetProfile)}
                    disabled={loadingAdmin}
                    className="gap-1.5"
                  >
                    {loadingAdmin ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Erase Account Permanently
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        )}

        {/* Profile Settings */}
        <div className="glass-card rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3 mb-4">
            <User className="h-5 w-5 text-primary" />
            <h3 className="font-medium text-foreground">Your Profile</h3>
          </div>

          <div className="flex items-center gap-4">
            <Avatar className="h-20 w-20 border-2 border-primary/20 shrink-0">
              <AvatarImage src={profile?.avatar_url || ''} />
              <AvatarFallback>{profile?.display_name?.[0] || '?'}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0 space-y-1">
              <p className="font-semibold text-foreground text-lg leading-tight truncate">
                {profile?.display_name || profile?.username || 'User'}
              </p>
              <p className="text-xs text-muted-foreground font-mono truncate select-all" title="Your Signed-in Email">
                {profile?.email || 'No email associated'}
              </p>
              <div className="pt-1">
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-2 h-8 text-xs bg-background/50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Change Photo
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <Label>Display Name</Label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your display name"
              className="bg-background/50"
            />
          </div>

          <div className="space-y-3">
            <Label>Current Mood</Label>
            <Select value={mood} onValueChange={setMood}>
              <SelectTrigger className="bg-background/50">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MOODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-muted-foreground" />
              <Label>Push Notifications</Label>
            </div>
            <Switch
              checked={notificationsEnabled}
              onCheckedChange={toggleNotifications}
            />
          </div>

          <Button
            onClick={saveProfile}
            disabled={loading}
            className="w-full gradient-romantic text-primary-foreground"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              'Save Profile'
            )}
          </Button>
        </div>

        {/* Link Partner / Pairing section when not paired */}
        {!couple && (
          <div className="glass-card rounded-xl p-6 space-y-5 border border-primary/20">
            <div className="flex items-center gap-3">
              <Heart className="h-5 w-5 text-primary animate-pulse" />
              <h3 className="font-semibold text-foreground text-lg">Link with Your Partner</h3>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Connect your accounts to unlock private chat, media galleries, shared calendars, games, and synced daily questions!
            </p>

            <Tabs defaultValue="code" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-4 bg-background/50 p-1 rounded-lg">
                <TabsTrigger value="code" className="text-xs">Use Code</TabsTrigger>
                <TabsTrigger value="search" className="text-xs">Search Partner</TabsTrigger>
              </TabsList>

              <TabsContent value="code" className="space-y-4 pt-1">
                <div className="bg-secondary/40 border border-border/60 rounded-xl p-4 text-center">
                  <span className="text-xs font-medium text-muted-foreground block mb-2">
                    Your Personal Invitation Code
                  </span>
                  <div className="flex items-center gap-2 justify-center">
                    <span className="text-2xl font-mono font-bold tracking-wider text-primary">
                      {profile?.couple_code || '------'}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={copyCode}
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-green-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-1 block">
                    Give this code to your partner so they can link with you
                  </span>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-medium">Enter Partner's Invitation Code</Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="e.g. AB12CD"
                      value={partnerCode}
                      onChange={(e) => setPartnerCode(e.target.value.toUpperCase())}
                      maxLength={6}
                      className="text-center font-mono tracking-widest text-base uppercase bg-background/50 h-10"
                    />
                    <Button
                      onClick={() => handlePair()}
                      disabled={loadingPairing || partnerCode.length !== 6}
                      className="gradient-romantic text-primary-foreground h-10 px-4"
                    >
                      {loadingPairing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Link2 className="mr-1.5 h-4 w-4" />
                          Link
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="search" className="space-y-3 pt-1">
                <div className="flex gap-2">
                  <Input 
                    placeholder="Search username or email..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    className="bg-background/50 h-10 text-sm"
                  />
                  <Button onClick={handleSearch} disabled={searching} variant="outline" className="h-10">
                    {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  </Button>
                </div>

                <div className="space-y-2 max-h-[220px] overflow-y-auto">
                  {searchResults.map((user) => (
                    <div key={user.user_id} className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-card/40 hover:bg-secondary/30 transition-colors">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={user.avatar_url || undefined} />
                          <AvatarFallback className="text-xs">{user.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-semibold text-xs text-foreground">{user.display_name || user.username}</p>
                          <p className="text-[10px] text-muted-foreground">@{user.username}</p>
                        </div>
                      </div>
                      <Button size="sm" onClick={() => connectWithUser(user)} disabled={loadingPairing} className="h-8 px-2.5 text-xs">
                        {loadingPairing ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserPlus className="h-3.5 w-3.5 mr-1" />}
                        Connect
                      </Button>
                    </div>
                  ))}
                  {searchResults.length === 0 && !searching && searchQuery && (
                    <p className="text-center text-xs text-muted-foreground py-3">
                      No matching unpaired users found.
                    </p>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}

        {/* Couple Settings */}
        {couple && (
          <div className="glass-card rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-3 mb-4">
              <Heart className="h-5 w-5 text-primary" />
              <h3 className="font-medium text-foreground">Couple Settings</h3>
            </div>

            <div className="space-y-3">
              <Label>Couple Icon</Label>
              <div className="flex gap-2 flex-wrap">
                {COUPLE_ICONS.map((icon) => (
                  <button
                    key={icon}
                    onClick={() => setCoupleIcon(icon)}
                    className={`text-2xl p-2 rounded-lg transition-all ${coupleIcon === icon
                      ? 'bg-primary/20 ring-2 ring-primary'
                      : 'bg-secondary hover:bg-secondary/80'
                      }`}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Type className="h-4 w-4 text-muted-foreground" />
                <Label>Chat Font</Label>
              </div>
              <Select value={fontChoice} onValueChange={setFontChoice}>
                <SelectTrigger className="bg-background/50">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FONTS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <Label>Anniversary Date</Label>
              </div>
              <Input
                type="date"
                value={anniversaryDate}
                onChange={(e) => setAnniversaryDate(e.target.value)}
                className="bg-background/50"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <Label>Next Visit Date</Label>
              </div>
              <Input
                type="date"
                value={nextVisitDate}
                onChange={(e) => setNextVisitDate(e.target.value)}
                className="bg-background/50"
              />
            </div>

            <Button
              onClick={saveCoupleSettings}
              disabled={loading}
              className="w-full gradient-romantic text-primary-foreground"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Save Couple Settings'
              )}
            </Button>
          </div>
        )}

        {/* Real-time Background Sync & Refresh */}
        <div className="glass-card rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <RefreshCw className={`h-5 w-5 ${syncEnabled ? 'text-primary' : 'text-muted-foreground'}`} />
            <h3 className="font-medium text-foreground">Message & Reaction Sync</h3>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <Label className="text-sm font-semibold font-medium">Background Real-Time Sync</Label>
              <p className="text-xs text-muted-foreground">
                {syncEnabled 
                  ? 'Sync Enabled — Messages and reactions update automatically in real time.' 
                  : 'Sync Disabled — Messages and reactions will only update upon page refresh.'}
              </p>
            </div>
            <div className="shrink-0">
              <Button
                onClick={() => {
                  const next = toggleSync();
                  if (next) {
                    toast.success('Sync Enabled: Real-time messages & reactions active');
                  } else {
                    toast.info('Sync Disabled: Messages & reactions will show upon page refresh');
                  }
                }}
                variant={syncEnabled ? "default" : "outline"}
                size="sm"
                className={syncEnabled ? "gradient-romantic text-white shadow-sm font-medium" : "bg-background/80 text-muted-foreground border-border"}
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncEnabled ? 'animate-spin' : ''}`} />
                Sync: {syncEnabled ? 'On' : 'Off'}
              </Button>
            </div>
          </div>
        </div>

        {/* Mobile PWA Push Notifications */}
        <div className="glass-card rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3 mb-2">
            <Bell className="h-5 w-5 text-primary" />
            <h3 className="font-medium text-foreground">Mobile & PWA Push Notifications</h3>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-semibold">Instant Alert System</Label>
                <p className="text-xs text-muted-foreground">
                  Receive sound alerts, vibration, and background notifications when your partner messages or nudges you.
                </p>
              </div>
              <div className="shrink-0">
                <Button
                  onClick={async () => {
                    const granted = await requestNotificationPermission();
                    if (granted) {
                      setNotificationsEnabled(true);
                      toast.success('💕 Mobile Notifications Enabled!');
                      sendPartnerNotification('💕 DuoConnect Enabled', 'You will now receive instant alerts from your partner!');
                    } else {
                      toast.error('Notification permission was denied in browser settings.');
                    }
                  }}
                  variant={notificationsEnabled ? "outline" : "default"}
                  size="sm"
                  className={notificationsEnabled ? "border-green-500/50 text-green-600 bg-green-500/10" : "gradient-romantic text-primary-foreground"}
                >
                  <Bell className="h-3.5 w-3.5 mr-1.5" />
                  {notificationsEnabled ? 'Enabled' : 'Enable Alerts'}
                </Button>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-border/40">
              <span className="text-xs font-medium text-muted-foreground">Test Sound, Vibration & Phone Alert</span>
              <Button
                size="sm"
                onClick={() => {
                  sendPartnerNotification('💕 Partner Test Alert!', 'This is a test notification with sound chime & vibration!');
                  toast.success('Test alert sent! Listen for chime & vibration 💕');
                }}
                className="h-8 text-xs gap-1.5 gradient-romantic text-white hover:opacity-95 shadow-sm font-medium"
              >
                <Bell className="h-3.5 w-3.5 fill-white/20" />
                Test Alert
              </Button>
            </div>
          </div>
        </div>

        {/* Security & Privacy */}
        {couple && (
          <div className="glass-card rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-3 mb-4">
              <Shield className="h-5 w-5 text-primary" />
              <h3 className="font-medium text-foreground">Security & Privacy</h3>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-primary" />
                  <Label>End-to-End Encryption</Label>
                </div>
                <div className={`text-xs px-2 py-1 rounded-full ${isE2EEActive ? 'bg-green-500/10 text-green-500' : 'bg-amber-500/10 text-amber-500'}`}>
                  {isE2EEActive ? 'Active' : 'Not Setup'}
                </div>
              </div>

              {!isE2EEActive ? (
                <div className="space-y-3 pt-2">
                  <p className="text-xs text-muted-foreground">
                    Set a shared Privacy Key with your partner to enable End-to-End Encryption.
                    This key stays on your device and is never sent to our servers.
                  </p>
                  <div className="flex gap-2">
                    <Input
                      type="password"
                      placeholder="Enter shared secret..."
                      value={privacyKey}
                      onChange={(e) => setPrivacyKeyInput(e.target.value)}
                      className="bg-background/50 h-9"
                    />
                    <Button onClick={handleSetPrivacyKey} size="sm" className="shrink-0">
                      Setup
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-green-600 bg-green-50 dark:bg-green-900/10 p-2 rounded">
                  ✅ Your messages are being encrypted with your private key.
                </p>
              )}
            </div>

            <Separator />

            <CelebrationSettings />

            <Separator />

            <AppLockSettings />
          </div>
        )}

        {/* DuoConnect Premium — TEMPORARILY DISABLED
        {couple && (
          <div className="glass-card rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-3 mb-4">
              <Crown className="h-5 w-5 text-amber-500" />
              <h3 className="font-medium text-foreground">DuoConnect Premium</h3>
            </div>
            <PremiumPortal />
          </div>
        )}
        */}

        {/* Theme & Appearance */}
        <div className="glass-card rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3 mb-4">
            <Palette className="h-5 w-5 text-primary" />
            <h3 className="font-medium text-foreground">Theme & Appearance</h3>
          </div>
          <ThemeSettings />
        </div>

        {/* Danger Zone */}
        <div className="border border-destructive/20 rounded-xl p-6 space-y-5 bg-destructive/5 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <LogOut className="h-5 w-5 text-destructive" />
            <h3 className="font-medium text-destructive">Account Actions</h3>
          </div>

          {couple && (
            <div className="flex items-center justify-between pb-4 border-b border-destructive/10">
              <div className="space-y-1">
                <Label className="text-destructive">Unpair Account</Label>
                <p className="text-xs text-muted-foreground">
                  Disconnect from your partner. This cannot be undone.
                </p>
              </div>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm" className="gap-2 shrink-0">
                    <Trash2 className="h-4 w-4" />
                    Unpair
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete your connection with your partner.
                      You will both need to pair again if you want to reconnect.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleUnpair}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Unpair
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}

          <div className="flex items-center justify-between pb-4 border-b border-destructive/10">
            <div className="space-y-1">
              <Label className="text-destructive">Sign Out</Label>
              <p className="text-xs text-muted-foreground">
                Sign out of this device.
              </p>
            </div>
            
            <Button variant="outline" size="sm" onClick={() => supabase.auth.signOut()} className="gap-2 shrink-0 text-orange-600 dark:text-orange-400 hover:text-orange-700 hover:bg-orange-500/10 border-orange-500/30">
              <LogOut className="h-4 w-4 text-orange-500" />
              Sign Out
            </Button>
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label className="text-destructive">Delete Account</Label>
              <p className="text-xs text-muted-foreground">
                Permanently delete your profile and account data. This cannot be undone.
              </p>
            </div>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" className="gap-2 shrink-0" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Delete Account
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-destructive flex items-center gap-2">
                    <Trash2 className="h-5 w-5" />
                    Permanently Delete Your Account?
                  </AlertDialogTitle>
                  <AlertDialogDescription className="space-y-2 text-sm text-muted-foreground">
                    <span>This is an absolute and irreversible action. Deleting your account will:</span>
                    <span className="block pl-3 font-medium text-foreground">
                      • Permanently erase your profile from our database.<br />
                      • Delete your couple's chat history, media, calendar, and memories.<br />
                      • Instantly unpair and disconnect your partner.
                    </span>
                    <span className="block pt-1">
                      Are you sure you want to proceed?
                    </span>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleDeleteAccount}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Yes, Delete My Account
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>
    </div>
  );
}
