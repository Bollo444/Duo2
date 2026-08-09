-- Create a function to search for unpaired partners by email or username
CREATE OR REPLACE FUNCTION public.search_partner(search_query TEXT)
RETURNS TABLE (
  user_id UUID,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  couple_code TEXT
) LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
  SELECT p.user_id, p.username, p.display_name, p.avatar_url, p.couple_code
  FROM public.profiles p
  WHERE (p.email ILIKE search_query OR p.username ILIKE search_query)
    AND p.is_paired = false
    AND p.user_id != auth.uid()
  LIMIT 5;
END;
$$;
