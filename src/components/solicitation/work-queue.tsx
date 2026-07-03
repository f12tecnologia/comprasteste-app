import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { downloadCSV } from "@/lib/export-csv";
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

export function WorkQueue({
  icon: Icon,
  title,
  description,
  statuses,
  showConcluded,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  statuses: SolicitationStatus[];
  showConcluded?: boolean;
}) {
  const activeQ = useQuery({
    queryKey: ["work-queue", statuses.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitations")
        .select("*")
        .in("status", statuses)
        .order("submitted_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as SolicitationRow[];
    },
  });

  const doneQ = useQuery({
    queryKey: ["work-queue-done", statuses.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitations")
        .select("*")
        .eq("status", "concluido")
        .order("completed_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as SolicitationRow[];
    },
    enabled: !!showConcluded,
  });

  return (
    <div className="space-y-6 stagger-children">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Icon className="h-5 w-5 text-primary" />
            <h1 className="font-heading text-2xl font-semibold">{title}</h1>
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={(activeQ.data ?? []).length === 0}
          onClick={() =>
            downloadCSV(
              `${title.toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`,
              (activeQ.data ?? []).map((s) => ({
                numero: s.number,
                titulo: s.title,
                status: STATUS_LABEL[s.status],
                prioridade: PRIORITY_LABEL[s.priority],
                total: s.final_total ?? s.estimated_total,
                enviada_em: s.submitted_at,
              })),
            )
          }
        >
          <Download className="mr-2 h-4 w-4" /> Exportar CSV
        </Button>
      </div>

      <QueueTable
        heading="Pendentes"
        rows={activeQ.data ?? []}
        loading={activeQ.isLoading}
        empty="Nada pendente na fila."
      />

      {showConcluded && (
        <QueueTable
          heading="Concluídas recentes"
          rows={doneQ.data ?? []}
          loading={doneQ.isLoading}
          empty="Nenhuma concluída ainda."
        />
      )}
    </div>
  );
}

function QueueTable({
  heading, rows, loading, empty,
}: {
  heading: string; rows: SolicitationRow[]; loading: boolean; empty: string;
}) {
  return (
    <Card className={cn("overflow-hidden", heading === "Pendentes" && "neon-card neon-accent")}>
      <div className="border-b border-border px-4 py-3 text-sm font-medium">{heading}</div>
      {loading ? (
        <div className="p-10 text-center text-sm text-muted-foreground">Carregando...</div>
      ) : rows.length === 0 ? (
        <div className="p-10 text-center text-sm text-muted-foreground">{empty}</div>
      ) : (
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
              {rows.map((s) => (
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
                  <td className="px-4 py-3 text-right tabular-nums">{formatBRL(Number(s.final_total ?? s.estimated_total))}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(s.submitted_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}