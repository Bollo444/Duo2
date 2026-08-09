-- Add onboarding_completed field to profiles table
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN DEFAULT FALSE;

-- Update existing profiles to have the field
UPDATE profiles 
SET onboarding_completed = FALSE 
WHERE onboarding_completed IS NULL;