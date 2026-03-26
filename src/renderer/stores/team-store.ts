import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import type { TeamConnection, UserRoleType } from '../../shared/types';
import { useAuthStore } from './auth-store';

interface TeamMemberProfile {
  id: string;
  name: string;
  role: string;
  role_type: UserRoleType;
  email?: string;
}

interface TeamStore {
  connections: TeamConnection[];
  allMembers: TeamMemberProfile[];
  loading: boolean;
  error: string | null;

  loadConnections: () => Promise<void>;
  loadAllMembers: () => Promise<void>;
  addConnectionByEmail: (email: string) => Promise<{ error: string | null }>;
  removeConnection: (connectionId: string) => Promise<void>;

  /** User IDs this user can see (based on role + connections). */
  getVisibleUserIds: () => string[];

  clearError: () => void;
}

export const useTeamStore = create<TeamStore>((set, get) => ({
  connections: [],
  allMembers: [],
  loading: false,
  error: null,

  loadConnections: async () => {
    const user = useAuthStore.getState().user;
    if (!user) return;

    set({ loading: true });
    const { data, error } = await supabase
      .from('team_connections')
      .select('id, manager_id, report_id, created_at')
      .or(`manager_id.eq.${user.id},report_id.eq.${user.id}`);

    if (error) {
      console.error('[team] Failed to load connections:', error.message);
      set({ loading: false });
      return;
    }

    // Collect report user IDs to fetch their profiles
    const reportIds = (data || []).map((c) => c.report_id);
    if (reportIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, name, role, role_type')
        .in('id', reportIds);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

      const enriched: TeamConnection[] = (data || []).map((c) => {
        const p = profileMap.get(c.report_id);
        return {
          ...c,
          report_name: p?.name,
          report_role: p?.role,
          report_role_type: p?.role_type,
        };
      });
      set({ connections: enriched, loading: false });
    } else {
      set({ connections: data || [], loading: false });
    }
  },

  loadAllMembers: async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, role, role_type')
      .eq('onboarded', true)
      .order('name');

    if (error) {
      console.error('[team] Failed to load members:', error.message);
      return;
    }
    set({ allMembers: (data || []) as TeamMemberProfile[] });
  },

  addConnectionByEmail: async (email: string) => {
    const user = useAuthStore.getState().user;
    if (!user) return { error: 'Not signed in.' };

    set({ error: null });

    // Look up user by email in auth.users via a profiles join
    // We need to find the user ID from the email
    const { data: authUsers, error: lookupError } = await supabase
      .rpc('get_user_id_by_email', { lookup_email: email });

    // Fallback: if the RPC doesn't exist, try matching profiles
    // (this requires the user's email to be stored somewhere accessible)
    if (lookupError || !authUsers) {
      // Try a direct approach - look for users we can see
      set({ error: 'Could not find a user with that email. They may need to sign up first.' });
      return { error: 'User not found. They may need to sign up first.' };
    }

    const reportId = typeof authUsers === 'string' ? authUsers : authUsers?.[0]?.id;
    if (!reportId) {
      set({ error: 'No user found with that email.' });
      return { error: 'No user found with that email.' };
    }

    if (reportId === user.id) {
      set({ error: "You can't add yourself." });
      return { error: "You can't add yourself." };
    }

    const { error: insertError } = await supabase
      .from('team_connections')
      .insert({ manager_id: user.id, report_id: reportId });

    if (insertError) {
      if (insertError.code === '23505') {
        set({ error: 'This person is already on your team.' });
        return { error: 'This person is already on your team.' };
      }
      set({ error: insertError.message });
      return { error: insertError.message };
    }

    await get().loadConnections();
    return { error: null };
  },

  removeConnection: async (connectionId: string) => {
    const { error } = await supabase
      .from('team_connections')
      .delete()
      .eq('id', connectionId);

    if (error) {
      console.error('[team] Failed to remove connection:', error.message);
      return;
    }
    set((state) => ({
      connections: state.connections.filter((c) => c.id !== connectionId),
    }));
  },

  getVisibleUserIds: () => {
    const user = useAuthStore.getState().user;
    const profile = useAuthStore.getState().profile;
    if (!user) return [];

    const myId = user.id;

    if (profile?.role_type === 'founder') {
      // Founders see everyone
      const { allMembers } = get();
      return allMembers.map((m) => m.id);
    }

    if (profile?.role_type === 'manager') {
      // Managers see themselves + direct reports
      const { connections } = get();
      const reportIds = connections
        .filter((c) => c.manager_id === myId)
        .map((c) => c.report_id);
      return [myId, ...reportIds];
    }

    // Members see only themselves
    return [myId];
  },

  clearError: () => set({ error: null }),
}));
