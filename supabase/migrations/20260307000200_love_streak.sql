-- File created: 2026-03-07T12:45:00-05:00 (EST)
-- Author: Antigravity Agent – DuoConnect Workspace
-- Purpose: Add Love Streak tracking for daily questions.

-- 1. Create question_streaks table
CREATE TABLE IF NOT EXISTS public.question_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  current_streak INTEGER DEFAULT 0,
  longest_streak INTEGER DEFAULT 0,
  last_answered_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(couple_id)
);

-- 2. Enable RLS
ALTER TABLE public.question_streaks ENABLE ROW LEVEL SECURITY;

-- 3. Policies
CREATE POLICY "Couple members can view their streaks" ON public.question_streaks
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

-- 4. Function to update streak when a question is revealed
CREATE OR REPLACE FUNCTION public.update_couple_streak()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_last_date DATE;
  v_current_streak INTEGER;
BEGIN
  -- Only trigger when is_revealed becomes TRUE
  IF NEW.is_revealed = TRUE AND (OLD.is_revealed = FALSE OR OLD.is_revealed IS NULL) THEN
    -- Get current streak info
    SELECT last_answered_date, current_streak INTO v_last_date, v_current_streak
    FROM question_streaks
    WHERE couple_id = NEW.couple_id;

    IF NOT FOUND THEN
      -- First time ever
      INSERT INTO question_streaks (couple_id, current_streak, longest_streak, last_answered_date)
      VALUES (NEW.couple_id, 1, 1, CURRENT_DATE);
    ELSE
      IF v_last_date = (CURRENT_DATE - INTERVAL '1 day')::DATE THEN
        -- Continued streak
        UPDATE question_streaks
        SET 
          current_streak = current_streak + 1,
          longest_streak = GREATEST(longest_streak, current_streak + 1),
          last_answered_date = CURRENT_DATE,
          updated_at = NOW()
        WHERE couple_id = NEW.couple_id;
      ELSIF v_last_date < (CURRENT_DATE - INTERVAL '1 day')::DATE OR v_last_date IS NULL THEN
        -- Broken streak, reset to 1
        UPDATE question_streaks
        SET 
          current_streak = 1,
          last_answered_date = CURRENT_DATE,
          updated_at = NOW()
        WHERE couple_id = NEW.couple_id;
      -- If v_last_date = CURRENT_DATE, they answered multiple questions today (maybe?), do nothing or just update date
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Trigger
DROP TRIGGER IF EXISTS tr_update_streak ON couple_daily_questions;
CREATE TRIGGER tr_update_streak
  AFTER UPDATE ON couple_daily_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_couple_streak();
