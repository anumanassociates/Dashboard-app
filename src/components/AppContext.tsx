"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { DemoUser, Role } from "@/lib/auth";

export interface DashboardFiltersState {
  building: string;
  discipline: string;
  lookupBucket: string;
  status: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DashboardPayload = any;

interface AppContextValue {
  loggedIn: boolean | null;
  activeProjectId: number;
  user: DemoUser | null;
  availableRoles: DemoUser[];
  login: (role: Role) => Promise<void>;
  logout: () => Promise<void>;
  selectProject: (projectId: number) => Promise<void>;
  switchRole: (role: Role) => Promise<void>;
  filters: DashboardFiltersState;
  setFilters: React.Dispatch<React.SetStateAction<DashboardFiltersState>>;
  dashboard: DashboardPayload | null;
  loading: boolean;
  refreshDashboard: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<number>(1);
  const [user, setUser] = useState<DemoUser | null>(null);
  const [availableRoles, setAvailableRoles] = useState<DemoUser[]>([]);
  const [filters, setFilters] = useState<DashboardFiltersState>({
    building: "ALL",
    discipline: "ALL",
    lookupBucket: "ALL",
    status: "ALL",
  });
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSession = useCallback(async () => {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setLoggedIn(Boolean(data.loggedIn));
      setActiveProjectId(Number(data.activeProjectId || 1));
      setUser(data.user);
      setAvailableRoles(data.availableRoles || []);
    } else {
      setLoggedIn(false);
    }
  }, []);

  const refreshDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.building !== "ALL") params.set("building", filters.building);
      if (filters.discipline !== "ALL") params.set("discipline", filters.discipline);
      if (filters.lookupBucket !== "ALL") params.set("lookupBucket", filters.lookupBucket);
      if (filters.status !== "ALL") params.set("status", filters.status);

      const res = await fetch(`/api/dashboard?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
      }
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const login = useCallback(
    async (role: Role) => {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", role }),
      });
      if (res.ok) {
        const data = await res.json();
        setLoggedIn(true);
        setUser(data.user);
        await refreshDashboard();
      }
    },
    [refreshDashboard]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setLoggedIn(false);
  }, []);

  const selectProject = useCallback(
    async (projectId: number) => {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "select_project", projectId }),
      });
      if (res.ok) {
        setActiveProjectId(projectId);
        await refreshDashboard();
      }
    },
    [refreshDashboard]
  );

  const switchRole = useCallback(
    async (role: Role) => {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        await refreshDashboard();
      }
    },
    [refreshDashboard]
  );

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (loggedIn) {
      refreshDashboard();
    }
  }, [loggedIn, refreshDashboard]);

  return (
    <AppContext.Provider
      value={{
        loggedIn,
        activeProjectId,
        user,
        availableRoles,
        login,
        logout,
        selectProject,
        switchRole,
        filters,
        setFilters,
        dashboard,
        loading,
        refreshDashboard,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
