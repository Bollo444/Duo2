-- File created: 2026-03-07T12:15:00-05:00 (EST)
-- Author: Antigravity Agent – DuoConnect Workspace
-- Purpose: Add infrastructure for synced Daily Questions for couples.

-- 1. Create a pool of questions if it doesn't exist
CREATE TABLE IF NOT EXISTS public.daily_questions_pool (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  category TEXT DEFAULT 'general',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create a table to track daily assignments and answers per couple
CREATE TABLE IF NOT EXISTS public.couple_daily_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID REFERENCES public.couples(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.daily_questions_pool(id) ON DELETE SET NULL,
  assigned_date DATE DEFAULT CURRENT_DATE,
  user1_answer TEXT,
  user2_answer TEXT,
  is_revealed BOOLEAN DEFAULT FALSE, -- Revealed only when both have answered
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(couple_id, assigned_date)
);

-- 3. Enable RLS
ALTER TABLE public.daily_questions_pool ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_daily_questions ENABLE ROW LEVEL SECURITY;

-- 4. Policies
CREATE POLICY "Anyone can view the question pool" ON public.daily_questions_pool
  FOR SELECT USING (true);

CREATE POLICY "Couple members can view their daily questions" ON public.couple_daily_questions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

CREATE POLICY "Couple members can update their answers" ON public.couple_daily_questions
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

CREATE POLICY "Couple members can insert their daily questions" ON public.couple_daily_questions
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

-- 5. Seed some starter questions
INSERT INTO public.daily_questions_pool (question, category) VALUES
('What is one thing I did recently that made you feel loved?', 'romance'),
('If we could travel anywhere tomorrow, where would we go?', 'fun'),
('What is your favorite memory of us from the last month?', 'memories'),
('What is a dream you have that you haven''t shared with me yet?', 'deep'),
('If we were to start a new hobby together, what should it be?', 'future'),
('What is the best piece of advice you’ve ever received?', 'general'),
('What''s your favorite way to spend a lazy Sunday with me?', 'romance'),
('If you could have any superpower for a day, what would it be?', 'fun'),
('What is something you are currently looking forward to?', 'future'),
('What is one small thing that always makes you smile?', 'general'),
('What was your first impression of me when we first met?', 'memories'),
('If you could change one thing about our home, what would it be?', 'lifestyle'),
('What is the most adventurous thing you want to do with me?', 'fun'),
('How have you grown as a person since we started our journey together?', 'deep'),
('What is a song that always reminds you of me?', 'romance')
ON CONFLICT DO NOTHING;

-- 6. Function to get or assign today's question for a couple
CREATE OR REPLACE FUNCTION public.get_or_assign_daily_question(p_couple_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question_record RECORD;
  v_result JSONB;
BEGIN
  -- 1. Try to find an existing question for today
  SELECT cq.*, qp.question, qp.category
  INTO v_question_record
  FROM couple_daily_questions cq
  JOIN daily_questions_pool qp ON cq.question_id = qp.id
  WHERE cq.couple_id = p_couple_id AND cq.assigned_date = CURRENT_DATE;

  -- 2. If no question is assigned today, pick a random one
  IF v_question_record IS NULL THEN
    INSERT INTO couple_daily_questions (couple_id, question_id)
    SELECT p_couple_id, id
    FROM daily_questions_pool
    ORDER BY random()
    LIMIT 1
    RETURNING * INTO v_question_record;
    
    -- Re-fetch with question text
    SELECT cq.*, qp.question, qp.category
    INTO v_question_record
    FROM couple_daily_questions cq
    JOIN daily_questions_pool qp ON cq.question_id = qp.id
    WHERE cq.id = v_question_record.id;
  END IF;

  -- 3. Return as JSON
  RETURN row_to_json(v_question_record)::jsonb;
END;
$$;
