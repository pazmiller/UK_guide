import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const members = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: false },
}) : null;
