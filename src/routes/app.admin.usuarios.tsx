import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Search, ShieldCheck, Users as UsersIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { ROLE_LABELS, type AppRole } from "@/lib/auth-context";

export const Route = createFileRoute("/app/admin/usuarios")({
  head: () => ({ meta: [{ title: "Usuários — Solicita" }] }),
  component: UsersPage,
});

interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
}
interface UserRole { user_id: string; role: AppRole; }

const ALL_ROLES: AppRole[] = [
  "admin",
  "gerente",
  "compras",
  "gerente_compras",
  "financeiro",
  "estoque",
  "solicitante",
];

function UsersPage() {
  const [search, setSearch] = useState("");
  const qc = useQueryClient();

  const profilesQ = useQuery({
    queryKey: ["profiles", "list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url, is_active, created_at")
        .order("full_name");
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });

  const rolesQ = useQuery({
    queryKey: ["user_roles", "all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("user_id, role");
      if (error) throw error;
      return (data ?? []) as UserRole[];
    },
  });

  const toggleRole = useMutation({
    mutationFn: async ({ userId, role, on }: { userId: string; role: AppRole; on: boolean }) => {
      if (on) {
        const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
        if (error) throw error;
      }
    },
    onMutate: async ({ userId, role, on }) => {
      await qc.cancelQueries({ queryKey: ["user_roles", "all"] });
      const prev = qc.getQueryData<UserRole[]>(["user_roles", "all"]) ?? [];
      const next = on
        ? [...prev, { user_id: userId, role }]
        : prev.filter((r) => !(r.user_id === userId && r.role === role));
      qc.setQueryData(["user_roles", "all"], next);
      return { prev };
    },
    onError: (e: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["user_roles", "all"], ctx.prev);
      toast.error(e.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["user_roles"] }),
  });

  const profiles = profilesQ.data ?? [];
  const roles = rolesQ.data ?? [];
  const rolesOf = (uid: string) => roles.filter((r) => r.user_id === uid).map((r) => r.role);

  const filtered = profiles.filter((p) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q);
  });

  const initials = (name: string, email: string) =>
    (name || email).split(/\s+/).map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UsersIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-bold">Usuários</h1>
            <p className="text-sm text-muted-foreground">
              Gerencie as funções de cada usuário. Um usuário pode acumular várias funções.
            </p>
          </div>
        </div>
        <div className="relative w-72 max-w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou e-mail..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {profilesQ.isLoading ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground">
          Nenhum usuário encontrado.
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((p) => {
            const userRoles = rolesOf(p.id);
            return (
              <div key={p.id} className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-11 w-11">
                      <AvatarFallback className="bg-primary text-primary-foreground">
                        {initials(p.full_name, p.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-medium">{p.full_name || "(sem nome)"}</div>
                      <div className="text-xs text-muted-foreground">{p.email}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {userRoles.length === 0 ? (
                      <Badge variant="secondary">Sem função</Badge>
                    ) : (
                      userRoles.map((r) => (
                        <Badge key={r} className={r === "admin" ? "bg-accent text-accent-foreground border-transparent" : ""}>
                          {r === "admin" && <ShieldCheck className="mr-1 h-3 w-3" />}
                          {ROLE_LABELS[r]}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {ALL_ROLES.map((role) => {
                    const checked = userRoles.includes(role);
                    const isPending =
                      toggleRole.isPending &&
                      toggleRole.variables?.userId === p.id &&
                      toggleRole.variables?.role === role;
                    return (
                      <label
                        key={role}
                        className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm hover:border-primary/40"
                      >
                        <Checkbox
                          checked={checked}
                          disabled={isPending}
                          onCheckedChange={(v) =>
                            toggleRole.mutate({ userId: p.id, role, on: v === true })
                          }
                        />
                        <span>{ROLE_LABELS[role]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 text-xs text-muted-foreground">
        <Label className="text-xs font-semibold">Sobre os perfis</Label>
        <p className="mt-1">
          <strong>Administrador</strong> tem acesso total. <strong>Solicitante</strong> cria pedidos.{" "}
          <strong>Gerente</strong> aprova solicitações do seu setor. <strong>Compras</strong> executa cotações.{" "}
          <strong>Gerente de Compras</strong> valida antes do financeiro. <strong>Financeiro</strong> libera pagamentos.{" "}
          <strong>Estoque</strong> controla itens e ferramentas.
        </p>
      </div>
    </div>
  );
}