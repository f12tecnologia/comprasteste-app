import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  CheckSquare,
  ShoppingCart,
  Wallet,
  Clock,
  TrendingUp,
} from "lucide-react";
import { useAuth, ROLE_LABELS } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import {
  formatBRL,
  formatDate,
  STATUS_LABEL,
  STATUS_TONE,
  type SolicitationRow,
} from "@/lib/solicitations";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { NeonCard } from "@/components/neon-card";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Dashboard — Solicita" }] }),
  component: Dashboard,
});

function Dashboard() {
  const auth = useAuth();
  const name = (auth.user?.user_metadata?.full_name as string) || auth.user?.email?.split("@")[0] || "";

  const mineQ = useQuery({
    queryKey: ["dashboard-mine", auth.user?.id],
    queryFn: async () => {
      if (!auth.user) return [] as SolicitationRow[];
      const { data, error } = await supabase
        .from("solicitations").select("*").eq("requester_id", auth.user.id);
      if (error) throw error;
      return (data ?? []) as SolicitationRow[];
    },
    enabled: !!auth.user,
  });

  const purchasesQ = useQuery({
    queryKey: ["dashboard-purchases"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitations").select("*")
        .in("status", ["aguardando_compras","aguardando_gerente_compras","aguardando_comprovante"])
        .order("submitted_at", { ascending: true }).limit(5);
      if (error) throw error;
      return (data ?? []) as SolicitationRow[];
    },
    enabled: auth.hasAnyRole(["admin","compras","gerente_compras"]),
  });

  const financeQ = useQuery({
    queryKey: ["dashboard-finance"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitations").select("*")
        .eq("status", "aguardando_pagamento")
        .order("submitted_at", { ascending: true }).limit(5);
      if (error) throw error;
      return (data ?? []) as SolicitationRow[];
    },
    enabled: auth.hasAnyRole(["admin","financeiro"]),
  });

  const mine = mineQ.data ?? [];
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const inMonth = mine.filter((s) => s.completed_at && new Date(s.completed_at) >= monthStart);
  const totalMonth = inMonth.reduce((acc, s) => acc + Number(s.final_total ?? s.estimated_total ?? 0), 0);
  const pending = mine.filter((s) => !["concluido","rejeitado","cancelado"].includes(s.status)).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-bold">Olá, {name} 👋</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Suas funções: <span className="font-medium text-foreground">
            {auth.roles.map((r) => ROLE_LABELS[r]).join(", ") || "nenhuma atribuída"}
          </span>
        </p>
      </div>

      <div className="grid gap-4 stagger-children sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={FileText} label="Minhas solicitações" value={String(mine.length)} tone="primary" />
        <StatCard icon={Clock} label="Em andamento" value={String(pending)} tone="warning" />
        <StatCard icon={CheckSquare} label="Concluídas no mês" value={String(inMonth.length)} tone="success" />
        <StatCard icon={TrendingUp} label="Total do mês" value={formatBRL(totalMonth)} tone="accent" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <QueueCard
          icon={ShoppingCart}
          title="Fila de compras"
          description="Solicitações aprovadas aguardando cotação ou compra."
          rows={purchasesQ.data ?? []}
          empty="Nada na fila."
          show={auth.hasAnyRole(["admin","compras","gerente_compras"])}
        />
        <QueueCard
          icon={Wallet}
          title="Financeiro"
          description="Comprovantes anexados aguardando liberação de pagamento."
          rows={financeQ.data ?? []}
          empty="Sem pagamentos pendentes."
          show={auth.hasAnyRole(["admin","financeiro"])}
        />
      </div>
    </div>
  );
}

function QueueCard({
  icon: Icon, title, description, rows, empty, show,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string; description: string; rows: SolicitationRow[]; empty: string; show: boolean;
}) {
  if (!show) return null;
  return (
    <Card className="p-6">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="font-heading text-lg font-semibold">{title}</h3>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      {rows.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {empty}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {rows.map((s) => (
            <li key={s.id}>
              <Link
                to="/app/solicitacoes/$id"
                params={{ id: s.id }}
                className="flex items-center justify-between gap-3 py-3 hover:bg-muted/30"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{s.number}</span>
                    <span className="truncate font-medium">{s.title}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    Enviada em {formatDate(s.submitted_at)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-sm">{formatBRL(s.estimated_total)}</span>
                  <Badge className={cn("border-0", STATUS_TONE[s.status])}>{STATUS_LABEL[s.status]}</Badge>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone: "primary" | "warning" | "success" | "accent";
}) {
  const tones = {
    primary: "bg-primary/10 text-primary",
    warning: "bg-warning/15 text-warning-foreground",
    success: "bg-success/15 text-success",
    accent: "bg-accent/20 text-accent-foreground",
  } as const;
  return (
    <NeonCard tone={tone === "warning" ? "warning" : tone === "success" ? "success" : tone === "accent" ? "accent" : "primary"}>
      <div className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${tones[tone]}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </NeonCard>
  );
}
