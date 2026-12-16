import 'server-only';

import { createClient } from '@supabase/supabase-js';

export function memberWriter() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Member sync is not configured');
  return createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}});
}

/** A Supabase client acting as the signed-in member who sent this request, so row-level security applies. */
export function memberClientFor( request: Request )
{
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const token = request.headers.get( 'authorization' )?.match( /^Bearer (\S+)$/ )?.[ 1 ];
  if ( !url || !key || !token ) return null;
  return createClient( url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  } );
}
