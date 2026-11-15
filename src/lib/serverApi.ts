import { apiRequest } from '@/integrations/supabase/client';

/**
 * Thin typed wrapper over the server's pairing and admin endpoints. All
 * authorization decisions happen server-side; these calls never send a couple
 * or user id that the server would trust for access control.
 */

export interface PairRequestRecord {
  id: string;
  requester_id: string;
  target_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  created_at: string;
  resolved_at: string | null;
  requester?: PublicProfile;
  target?: PublicProfile;
}

export interface PublicProfile {
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface SearchResult {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  couple_code: string | null;
  is_paired: boolean;
}

function messageFrom(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
    return (data as { error: string }).error;
  }
  return fallback;
}

export async function sendPairRequest(input: { code?: string; userId?: string }): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest('/api/pair/requests', {
    method: 'POST',
    body: JSON.stringify({ code: input.code, user_id: input.userId }),
  });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not send the pairing request') };
  return { ok: true };
}

export async function loadPairRequests(): Promise<{
  incoming: PairRequestRecord[];
  outgoing: PairRequestRecord[];
}> {
  const res = await apiRequest('/api/pair/requests');
  if (!res.ok || !res.data) return { incoming: [], outgoing: [] };
  return res.data as { incoming: PairRequestRecord[]; outgoing: PairRequestRecord[] };
}

export async function resolvePairRequest(
  id: string,
  action: 'accept' | 'decline' | 'cancel',
): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest(`/api/pair/requests/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    body: '{}',
  });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not update the request') };
  return { ok: true };
}

export async function unpair(): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest('/api/pair/unpair', { method: 'POST', body: '{}' });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not unpair') };
  return { ok: true };
}

export async function searchPartner(query: string): Promise<{ results: SearchResult[]; error?: string }> {
  const res = await apiRequest(`/api/partner/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) return { results: [], error: messageFrom(res.data, 'Search failed') };
  return { results: (res.data as { results?: SearchResult[] })?.results ?? [] };
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export interface AdminUser {
  id: string;
  email: string;
  username: string;
  couple_code: string;
  is_admin: boolean;
  created_at: string;
}

export interface AdminProfile {
  id: string;
  user_id: string;
  username: string | null;
  email: string | null;
  display_name: string | null;
  couple_code: string | null;
  is_paired: boolean;
  has_account?: boolean;
  [key: string]: unknown;
}

export interface AdminOverview {
  profiles: AdminProfile[];
  couples: Array<Record<string, unknown>>;
  users: AdminUser[];
  pending_resets: Array<{ id: string; email: string; requested_at: string }>;
}

export async function adminOverview(): Promise<{ data: AdminOverview | null; error?: string }> {
  const res = await apiRequest('/api/admin/overview');
  if (!res.ok || !res.data) return { data: null, error: messageFrom(res.data, 'Could not load admin data') };
  return { data: res.data as AdminOverview };
}

export async function adminCreateUser(input: {
  email: string;
  username: string;
  displayName: string;
  password: string;
}): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({
      email: input.email,
      username: input.username,
      display_name: input.displayName,
      password: input.password,
    }),
  });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not create the user') };
  return { ok: true };
}

export async function adminAdoptProfile(
  profileId: string,
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest(`/api/admin/profiles/${encodeURIComponent(profileId)}/adopt`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not create the account') };
  return { ok: true };
}

export async function adminSetPassword(userId: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/password`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not set the password') };
  return { ok: true };
}

export async function adminDeleteUser(userId: string): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not delete the user') };
  return { ok: true };
}

export async function adminPair(user1Id: string, user2Id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest('/api/admin/pair', {
    method: 'POST',
    body: JSON.stringify({ user1_id: user1Id, user2_id: user2Id }),
  });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not pair the users') };
  return { ok: true };
}

export async function adminUnpair(userId: string): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest('/api/admin/unpair', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  });
  if (!res.ok) return { ok: false, error: messageFrom(res.data, 'Could not unpair the user') };
  return { ok: true };
}
