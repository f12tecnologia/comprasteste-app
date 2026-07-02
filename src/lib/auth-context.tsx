import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export type AppRole =
  | "admin"
  | "solicitante"
  | "gerente"
  | "compras"
  | "gerente_compras"
  | "financeiro"
  | "estoque";

export interface AuthState {
  loading: boolean;
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  isAuthenticated: boolean;
  hasRole: (role: AppRole) => boolean;
  hasAnyRole: (roles: AppRole[]) => boolean;
  signOut: () => Promise<void>;
  refreshRoles: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

async function fetchRoles(): Promise<AppRole[]> {
  const { data, error } = await supabase.rpc("get_my_roles");
  if (error) {
    console.error("Failed to fetch roles", error);
    return [];
  }
  return (data ?? []) as AppRole[];
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const refreshRoles = async () => {
    if (!session) {
      setRoles([]);
      return;
    }
    const r = await fetchRoles();
    setRoles(r);
  };

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session) {
        const r = await fetchRoles();
        if (mounted) setRoles(r);
      }
      if (mounted) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setSession(newSession);
      if (event === "SIGNED_OUT") {
        setRoles([]);
        queryClient.clear();
      } else if (newSession) {
        // Defer to avoid deadlock inside onAuthStateChange
        setTimeout(() => {
          fetchRoles().then(setRoles);
          queryClient.invalidateQueries();
        }, 0);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value: AuthState = {
    loading,
    session,
    user: session?.user ?? null,
    roles,
    isAuthenticated: !!session,
    hasRole: (role) => roles.includes(role),
    hasAnyRole: (list) => list.some((r) => roles.includes(r)),
    refreshRoles,
    signOut: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  solicitante: "Solicitante",
  gerente: "Gerente",
  compras: "Compras",
  gerente_compras: "Gerente de Compras",
  financeiro: "Financeiro",
  estoque: "Estoque",
};