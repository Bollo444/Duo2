-- Add user preferences to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS time_format TEXT DEFAULT '24hr' CHECK (time_format IN ('12hr', '24hr'));

-- Add chat background to couples table
ALTER TABLE public.couples 
ADD COLUMN IF NOT EXISTS chat_background_url TEXT;
