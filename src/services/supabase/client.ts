import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

/** Whether Supabase is configured and available. */
export const SUPABASE_AVAILABLE = !!(supabaseUrl && supabaseAnonKey && supabaseUrl !== 'http://localhost:54321');

// Create client (uses placeholder values when not configured — calls will fail gracefully)
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'http://localhost:54321',
  supabaseAnonKey || 'placeholder',
);
