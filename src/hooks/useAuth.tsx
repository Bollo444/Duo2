import { useState, useEffect, createContext, useContext, ReactNode, useCallback } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

interface Profile {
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

interface Couple {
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

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  partner: Profile | null;
  couple: Couple | null;
  loading: boolean;
  signUp: (email: string, password: string, username: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null; message?: string }>;
  updatePassword: (password: string, currentPassword?: string) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [loading, setLoading] = useState(true);
  const isAdmin = Boolean((session?.user as { is_admin?: boolean } | null)?.is_admin);

  const fetchProfile = async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error) {
      console.error('Error fetching profile:', error);
      return null;
    }
    return ensureProfileFields(data);
  };

  const fetchCouple = async (userId: string) => {
    const { data, error } = await supabase
      .from('couples')
      .select('*')
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`)
      .single();

    if (error) {
      if (error.code !== 'PGRST116') {
        console.error('Error fetching couple:', error);
      }
      return null;
    }
    return data as Couple;
  };

  const fetchPartner = async (couple: Couple, userId: string) => {
    const partnerId = couple.user1_id === userId ? couple.user2_id : couple.user1_id;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', partnerId)
      .single();

    if (error) {
      console.error('Error fetching partner:', error);
      return null;
    }
    return ensureProfileFields(data);
  };

  const refreshProfile = useCallback(async () => {
    if (!user) return;

    const profileData = await fetchProfile(user.id);
    setProfile(profileData);

    // ALWAYS lookup couple data to ensure pairing status is fully synchronized and self-healed
    const coupleData = await fetchCouple(user.id);
    if (coupleData) {
      setCouple(coupleData);
      const partnerData = await fetchPartner(coupleData, user.id);
      setPartner(partnerData);
      // Pairing state is derived from the couple record, which only the server
      // can create or remove; never from a client-writable profile flag.
      if (profileData) setProfile({ ...profileData, is_paired: true });
    } else {
      setCouple(null);
      setPartner(null);
      if (profileData) setProfile({ ...profileData, is_paired: false });
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshProfile();
    } else {
      setProfile(null);
      setPartner(null);
      setCouple(null);
    }
  }, [user, refreshProfile]);

  // Subscribe to profile updates
  useEffect(() => {
    if (!user) return;
    
    const profileSubscription = supabase
      .channel('profile-updates')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          refreshProfile();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(profileSubscription);
    };
  }, [user, refreshProfile]);

  // Subscribe to partner profile updates
  useEffect(() => {
    if (!user || !partner?.user_id) return;
    
    const partnerSubscription = supabase
      .channel(`partner-profile-updates-${partner.user_id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `user_id=eq.${partner.user_id}`,
        },
        () => {
          refreshProfile();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(partnerSubscription);
    };
  }, [user, partner?.user_id, refreshProfile]);

  // Helper function to ensure profile has all required fields
  const ensureProfileFields = (profileData: {
    id: string;
    user_id: string;
    username: string | null;
    email: string | null;
    display_name: string | null;
    avatar_url: string | null;
    mood: string | null;
    couple_code: string;
    is_paired: boolean;
    onboarding_completed: boolean | null;
    created_at: string;
    updated_at: string;
  }): Profile | null => {
    if (!profileData) return null;

    return {
      id: profileData.id,
      user_id: profileData.user_id,
      username: profileData.username,
      email: profileData.email,
      display_name: profileData.display_name,
      avatar_url: profileData.avatar_url,
      mood: profileData.mood,
      couple_code: profileData.couple_code,
      is_paired: profileData.is_paired,
      onboarding_completed: profileData.onboarding_completed ?? false,
      created_at: profileData.created_at,
      updated_at: profileData.updated_at,
    };
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, username: string, turnstileToken = '') => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();

    // Validation and duplicate checks are enforced by the server; the client
    // only supplies the fields.
    const { error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          username: cleanUsername,
          display_name: cleanUsername,
        },
        turnstile_token: turnstileToken,
      },
    });

    return { error: error ?? null };
  };

  const signIn = async (email: string, password: string, turnstileToken = '') => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      turnstile_token: turnstileToken,
    } as never);
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setPartner(null);
    setCouple(null);
  };

  const resetPassword = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    // The server records the request for an admin and never returns a reset
    // code to the caller.
    const { data, error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    if (error) return { error };
    return { error: null, message: (data as { message?: string } | null)?.message };
  };

  const updatePassword = async (password: string, currentPassword?: string) => {
    if (password.length < 8) {
      return { error: new Error('Password must be at least 8 characters') };
    }
    const { error } = await supabase.auth.updateUser({ password, current_password: currentPassword });
    return { error: error ?? null };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isAdmin,
        profile,
        partner,
        couple,
        loading,
        signUp,
        signIn,
        signOut,
        resetPassword,
        updatePassword,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
