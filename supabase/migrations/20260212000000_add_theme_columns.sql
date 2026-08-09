-- Add theme customization columns to couples table
ALTER TABLE public.couples 
ADD COLUMN IF NOT EXISTS theme_mode TEXT DEFAULT 'system' CHECK (theme_mode IN ('light', 'dark', 'system')),
ADD COLUMN IF NOT EXISTS chat_bubble_user TEXT DEFAULT '#F43F5E',
ADD COLUMN IF NOT EXISTS chat_bubble_partner TEXT DEFAULT '#6366F1',
ADD COLUMN IF NOT EXISTS background_color TEXT DEFAULT '#FDF8F6';

-- Add comment
COMMENT ON COLUMN public.couples.theme_mode IS 'UI theme mode preference';
