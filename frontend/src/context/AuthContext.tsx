import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { EventStateDTO, TeamDTO, UserDTO } from '@raven/shared';
import { api } from '../api/client';

interface AuthContextValue {
  user: UserDTO | null;
  team: TeamDTO | null;
  eventState: EventStateDTO | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [team, setTeam] = useState<TeamDTO | null>(null);
  const [eventState, setEventState] = useState<EventStateDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const state = await api.getEventStatus();
      setEventState(state);
    } catch {
      // Ignore if backend is offline
    }

    try {
      const me = await api.getMe();
      setUser(me.user);
      const teamRes = await api.getMyTeam();
      setTeam(teamRes.team);
    } catch {
      setUser(null);
      setTeam(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
    setTeam(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, team, eventState, loading, refreshAuth, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
