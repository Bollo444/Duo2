-- ==========================================
-- DuoConnect - Complete Database Setup Script
-- ==========================================
-- Run this script in your Supabase SQL Editor to set up the entire project backend.

-- 1. Create Tables
-- =================

-- Create profiles table for user data
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  mood TEXT DEFAULT 'happy' CHECK (mood IN ('happy', 'tired', 'miss_you', 'busy', 'excited', 'relaxed')),
  couple_code TEXT UNIQUE,
  is_paired BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create couples table to link two users
CREATE TABLE IF NOT EXISTS public.couples (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user1_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  user2_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  anniversary_date DATE,
  next_visit_date TIMESTAMP WITH TIME ZONE,
  couple_icon TEXT DEFAULT '💕',
  primary_color TEXT DEFAULT '350 89% 60%',
  secondary_color TEXT DEFAULT '350 80% 95%',
  font_choice TEXT DEFAULT 'default' CHECK (font_choice IN ('default', 'elegant', 'playful', 'modern', 'cozy')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user1_id, user2_id)
);

-- Create messages table for chat
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  content TEXT,
  message_type TEXT DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'video', 'file', 'voice', 'nudge')),
  file_url TEXT,
  file_name TEXT,
  reactions JSONB DEFAULT '[]'::jsonb,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create nudges table for poke/nudge feature
CREATE TABLE IF NOT EXISTS public.nudges (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create location_shares table for temporary location sharing
CREATE TABLE IF NOT EXISTS public.location_shares (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 2. Security (RLS)
-- =================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nudges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_shares ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can view partner profile" ON public.profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE (user1_id = auth.uid() AND user2_id = user_id)
         OR (user2_id = auth.uid() AND user1_id = user_id)
    )
  );

CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = user_id);

-- NOTE: pairing search is served by public.search_partner(), which is
-- SECURITY DEFINER, exact-match only and authenticated-only. There must be no
-- blanket SELECT policy on profiles: any policy using
-- `USING (couple_code IS NOT NULL)` is effectively "every row is world-readable".

-- Couples policies
CREATE POLICY "Users can view own couple" ON public.couples
  FOR SELECT USING (user1_id = auth.uid() OR user2_id = auth.uid());

CREATE POLICY "Users can insert couple" ON public.couples
  FOR INSERT WITH CHECK (user1_id = auth.uid() OR user2_id = auth.uid());

CREATE POLICY "Users can update own couple" ON public.couples
  FOR UPDATE USING (user1_id = auth.uid() OR user2_id = auth.uid());

-- Messages policies
CREATE POLICY "Users can view couple messages" ON public.messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

CREATE POLICY "Users can send messages" ON public.messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

CREATE POLICY "Users can update own messages" ON public.messages
  FOR UPDATE USING (sender_id = auth.uid());

-- Nudges policies
CREATE POLICY "Users can view couple nudges" ON public.nudges
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

CREATE POLICY "Users can send nudges" ON public.nudges
  FOR INSERT WITH CHECK (
    sender_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

-- Location shares policies
CREATE POLICY "Users can view couple locations" ON public.location_shares
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

CREATE POLICY "Users can share own location" ON public.location_shares
  FOR INSERT WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

CREATE POLICY "Users can delete own location" ON public.location_shares
  FOR DELETE USING (user_id = auth.uid());

-- 3. Functions & Triggers
-- =======================

-- Create function to update timestamps (Secure version)
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER 
SECURITY INVOKER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Create trigger for profiles
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Realtime
-- ===========

-- Enable realtime for messages and nudges
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.nudges;
ALTER PUBLICATION supabase_realtime ADD TABLE public.location_shares;

-- 5. Storage
-- ==========

-- Private bucket: objects are served only through short-lived signed URLs or
-- RLS-checked requests, and only to members of the owning couple.
INSERT INTO storage.buckets (id, name, public)
VALUES ('couple-media', 'couple-media', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Couple members can read their media"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'couple-media'
  AND (storage.foldername(name))[1] IN (
    SELECT c.id::text FROM public.couples c
    WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
  )
);

CREATE POLICY "Couple members can upload their media"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'couple-media'
  AND (storage.foldername(name))[1] IN (
    SELECT c.id::text FROM public.couples c
    WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
  )
);

CREATE POLICY "Couple members can update their media"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'couple-media'
  AND (storage.foldername(name))[1] IN (
    SELECT c.id::text FROM public.couples c
    WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
  )
);

CREATE POLICY "Couple members can delete their media"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'couple-media'
  AND (storage.foldername(name))[1] IN (
    SELECT c.id::text FROM public.couples c
    WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
  )
);


-- ============================================================================
-- Privileged function rights (see 20260315000000_security_hardening.sql)
-- ============================================================================
REVOKE ALL ON FUNCTION public.send_due_scheduled_messages() FROM PUBLIC, anon, authenticated;
