import { createFileRoute } from "@tanstack/react-router";
import {
  FileText,
  CheckSquare,
  ShoppingCart,
  Wallet,
  Clock,
  TrendingUp,
} from "lucide-react";
import { useAuth, ROLE_LABELS } from "@/lib/auth-context";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Dashboard — Solicita" }] }),
  component: Dashboard,
});

function Dashboard() {
  const auth = useAuth();
  const name = (auth.user?.user_metadata?.full_name as string) || auth.user?.email?.split("@")[0] || "";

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={FileText} label="Minhas solicitações" value="—" tone="primary" />
        <StatCard icon={Clock} label="Aguardando ação" value="—" tone="warning" />
        <StatCard icon={CheckSquare} label="Aprovadas no mês" value="—" tone="success" />
        <StatCard icon={TrendingUp} label="Total do mês" value="R$ —" tone="accent" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-primary" />
            <h3 className="font-heading text-lg font-semibold">Fila de compras</h3>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            As solicitações aprovadas aparecerão aqui para cotação.
          </p>
          <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Fluxo de compras será liberado na Fase 2.
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            <h3 className="font-heading text-lg font-semibold">Financeiro</h3>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Comprovantes anexados aguardando liberação de pagamento.
          </p>
          <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Liberação de pagamento será liberada na Fase 3.
          </div>
        </div>
      </div>
    </div>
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
    <div className="rounded-xl border border-border bg-card p-5">
      <div className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${tones[tone]}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
