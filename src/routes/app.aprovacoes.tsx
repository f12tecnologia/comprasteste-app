import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  STATUS_LABEL,
  STATUS_TONE,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  formatBRL,
  formatDate,
  type SolicitationRow,
  type SolicitationStatus,
} from "@/lib/solicitations";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/aprovacoes")({
  head: () => ({ meta: [{ title: "Aprovações — Solicita" }] }),
  component: AprovacoesPage,
});

function AprovacoesPage() {
  const auth = useAuth();

  // Descobre quais status o usuário pode aprovar/avançar
  const eligibleStatuses: SolicitationStatus[] = [];
  if (auth.hasRole("admin") || auth.hasRole("gerente")) eligibleStatuses.push("aguardando_gerente");
  if (auth.hasRole("admin") || auth.hasRole("compras")) {
    eligibleStatuses.push("aguardando_compras", "aguardando_comprovante");
  }
  if (auth.hasRole("admin") || auth.hasRole("gerente_compras")) eligibleStatuses.push("aguardando_gerente_compras");
  if (auth.hasRole("admin") || auth.hasRole("financeiro")) eligibleStatuses.push("aguardando_pagamento");

  const q = useQuery({
    queryKey: ["approvals", eligibleStatuses.join(",")],
    queryFn: async () => {
      if (eligibleStatuses.length === 0) return [] as SolicitationRow[];
      const { data, error } = await supabase
        .from("solicitations")
        .select("*")
        .in("status", eligibleStatuses)
        .order("submitted_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as SolicitationRow[];
    },
    enabled: eligibleStatuses.length > 0,
  });

  return (
    <div className="space-y-6 stagger-children">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Aprovações</h1>
        <p className="text-sm text-muted-foreground">
          Solicitações aguardando sua ação no fluxo de aprovação.
        </p>
      </div>

      {eligibleStatuses.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <CheckSquare className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Você não tem funções que participem do fluxo de aprovação.
          </p>
        </Card>
      ) : q.isLoading ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">Carregando...</Card>
      ) : (q.data ?? []).length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <CheckSquare className="h-10 w-10 text-emerald-500" />
          <div>
            <p className="font-medium">Nada pendente</p>
            <p className="text-sm text-muted-foreground">Todas as aprovações estão em dia.</p>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden neon-card neon-warning md:!animate-none">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Número</th>
                  <th className="px-4 py-3 text-left font-medium">Título</th>
                  <th className="px-4 py-3 text-left font-medium">Prioridade</th>
                  <th className="px-4 py-3 text-left font-medium">Etapa</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 text-left font-medium">Enviada</th>
                </tr>
              </thead>
              <tbody>
                {(q.data ?? []).map((s) => (
                  <tr key={s.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-4 py-3 font-mono text-xs">
                      <Link to="/app/solicitacoes/$id" params={{ id: s.id }} className="text-primary hover:underline">
                        {s.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link to="/app/solicitacoes/$id" params={{ id: s.id }} className="hover:underline">
                        {s.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={cn("border-0", PRIORITY_TONE[s.priority])}>{PRIORITY_LABEL[s.priority]}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={cn("border-0", STATUS_TONE[s.status])}>{STATUS_LABEL[s.status]}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatBRL(s.estimated_total)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(s.submitted_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
