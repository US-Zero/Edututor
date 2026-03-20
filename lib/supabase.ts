import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Client-side — uses anon key (respects RLS)
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);

// Server-side — uses service role key (bypasses RLS, for API routes only)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
