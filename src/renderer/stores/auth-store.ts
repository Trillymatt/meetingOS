import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { UserRoleType } from '../../shared/types';
import { formatAppError } from '../lib/error-utils';

export interface Profile {
  name: string;
  role: string;
  role_type: UserRoleType;
  onboarded: boolean;
  gmail_email: string | null;
  voice_registered: boolean;
}

interface AuthStore {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  initialized: boolean;
  error: string | null;

  /** Call once on app mount — restores session & subscribes to auth changes. */
  initialize: () => Promise<void>;

  signUp: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null; requiresEmailConfirmation?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<{ error: string | null }>;

  /** Fetch the profile row from Supabase. */
  fetchProfile: () => Promise<void>;

  /** Update the profile (name, role, onboarded, etc.). */
  updateProfile: (updates: Partial<Profile>) => Promise<void>;

  clearError: () => void;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  loading: true,
  initialized: false,
  error: null,

  initialize: async () => {
    try {
      // Restore existing session
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        set({ session, user: session.user, loading: false, initialized: true });
        // fetchProfile is best-effort — don't let it block the app
        get().fetchProfile().catch((err) => {
          console.warn('[auth] fetchProfile failed during init:', err);
        });
      } else {
        set({ loading: false, initialized: true });
      }
    } catch (err) {
      console.error('[auth] initialize failed:', err);
      set({
        loading: false,
        initialized: true,
        error: formatAppError(err, { action: 'initialize authentication' }),
      });
    }

    // Listen for future auth changes (sign in, sign out, token refresh)
    supabase.auth.onAuthStateChange((_event, session) => {
      set({ session, user: session?.user ?? null });
      if (session) {
        get().fetchProfile().catch(() => {});
      } else {
        set({ profile: null });
      }
    });
  },

  signUp: async (email, password) => {
    set({ error: null, loading: true });
    try {
      const { error, data } = await supabase.auth.signUp({ email, password });
      if (error) {
        const message = formatAppError(error, { action: 'create your account' });
        set({ error: message, loading: false });
        return { error: message };
      }
      if (data.session) {
        set({ session: data.session, user: data.session.user, loading: false });
        await get().fetchProfile();
        return { error: null, requiresEmailConfirmation: false };
      }
      set({ loading: false });
      return { error: null, requiresEmailConfirmation: true };
    } catch (err) {
      const message = formatAppError(err, { action: 'create your account' });
      set({ error: message, loading: false });
      return { error: message };
    }
  },

  signIn: async (email, password) => {
    set({ error: null, loading: true });
    try {
      const { error, data } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        const message = formatAppError(error, { action: 'sign in' });
        set({ error: message, loading: false });
        return { error: message };
      }
      set({ session: data.session, user: data.session?.user ?? null, loading: false });
      await get().fetchProfile();
      return { error: null };
    } catch (err) {
      const message = formatAppError(err, { action: 'sign in' });
      set({ error: message, loading: false });
      return { error: message };
    }
  },

  signOut: async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        set({ error: formatAppError(error, { action: 'sign out' }) });
        return;
      }
      set({ session: null, user: null, profile: null, error: null });
    } catch (err) {
      set({ error: formatAppError(err, { action: 'sign out' }) });
    }
  },

  resendConfirmation: async (email) => {
    set({ error: null });
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });
      if (error) {
        const message = formatAppError(error, { action: 'resend confirmation email' });
        set({ error: message });
        return { error: message };
      }
      return { error: null };
    } catch (err) {
      const message = formatAppError(err, { action: 'resend confirmation email' });
      set({ error: message });
      return { error: message };
    }
  },

  fetchProfile: async () => {
    const user = get().user;
    if (!user) return;

    // Try with new columns first, fall back to original columns if migration hasn't run
    let { data, error } = await supabase
      .from('profiles')
      .select('name, role, role_type, onboarded, gmail_email, voice_registered')
      .eq('id', user.id)
      .single();

    if (error) {
      // Fallback: the new columns may not exist yet
      const fallback = await supabase
        .from('profiles')
        .select('name, role, onboarded, gmail_email')
        .eq('id', user.id)
        .single();

      if (fallback.error) {
        console.error('[auth] Failed to fetch profile:', fallback.error.message);
        set({ error: formatAppError(fallback.error, { action: 'load your profile' }) });
        return;
      }
      data = {
        ...fallback.data,
        role_type: 'member' as const,
        voice_registered: false,
      };
    }
    set({ profile: data as Profile, error: null });
  },

  updateProfile: async (updates) => {
    const user = get().user;
    if (!user) return;

    const payload = {
      id: user.id,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    const { error, data } = await supabase
      .from('profiles')
      .upsert(payload, { onConflict: 'id' })
      .select('name, role, role_type, onboarded, gmail_email, voice_registered')
      .single();

    if (error) {
      console.error('[auth] Failed to update profile:', error.message);
      set({ error: formatAppError(error, { action: 'update your profile' }) });
      return;
    }
    set({ profile: data as Profile, error: null });
  },

  clearError: () => set({ error: null }),
}));
