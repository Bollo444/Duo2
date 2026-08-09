-- Add gallery_pin to couples table
ALTER TABLE public.couples 
ADD COLUMN IF NOT EXISTS gallery_pin TEXT;

-- Add comment
COMMENT ON COLUMN public.couples.gallery_pin IS '4-6 digit PIN for hidden gallery folder';
