import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const members = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: false },
}) : null;

/** Starts Google sign-in and returns to the current page afterwards. Resolves only if it could not start. */
export async function signInMember() {
  if (!members) return new Error('Members are not configured.');
  sessionStorage.setItem('member-return', location.href);
  const { error } = await members.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + '/member/callback' },
  });
  return error;
}

/** Authorization header for our own API routes when a member is signed in. */
export async function memberAuthHeader(): Promise<Record<string, string>> {
  const token = members && (await members.auth.getSession()).data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Panels on /member that the navbar menu can open: via `?open=` when navigating there, or this event when already on the page. */
export type MemberPanel = 'edit' | 'settings';
export const MEMBER_PANEL_EVENT = 'member:open-panel';
export const MEMBER_AVATAR_EVENT = 'member:avatar-changed';
