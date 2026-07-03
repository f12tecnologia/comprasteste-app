import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, FileText, Search, Download } from "lucide-react";
import { useMemo, useState } from "react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { downloadCSV } from "@/lib/export-csv";

export const Route = createFileRoute("/app/solicitacoes/")({
  head: () => ({ meta: [{ title: "Minhas Solicitações — Solicita" }] }),
  component: SolicitacoesPage,
});

function SolicitacoesPage() {
  const auth = useAuth();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<SolicitationStatus | "todos">("todos");
  const [scope, setScope] = useState<"minhas" | "todas">("minhas");

  const canSeeAll = auth.hasAnyRole([
    "admin",
    "gerente",
    "compras",
    "gerente_compras",
    "financeiro",
  ]);

  const query = useQuery({
    queryKey: ["solicitations", scope, status, auth.user?.id],
    queryFn: async () => {
      let req = supabase
        .from("solicitations")
        .select("*")
        .order("created_at", { ascending: false });
      if (scope === "minhas" && auth.user) req = req.eq("requester_id", auth.user.id);
      if (status !== "todos") req = req.eq("status", status);
      const { data, error } = await req;
      if (error) throw error;
      return (data ?? []) as SolicitationRow[];
    },
  });

  const rows = useMemo(() => {
    const list = query.data ?? [];
    if (!q.trim()) return list;
    const term = q.toLowerCase();
    return list.filter(
      (r) =>
        r.title.toLowerCase().includes(term) ||
        r.number.toLowerCase().includes(term) ||
        (r.justification ?? "").toLowerCase().includes(term),
    );
  }, [query.data, q]);

  return (
    <div className="space-y-6 stagger-children">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Solicitações</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie suas solicitações de compra e acompanhe o fluxo de aprovação.
          </p>
        </div>
        <Button asChild>
          <Link to="/app/solicitacoes/nova">
            <Plus className="mr-2 h-4 w-4" /> Nova solicitação
          </Link>
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            downloadCSV(
              `solicitacoes-${new Date().toISOString().slice(0, 10)}.csv`,
              rows.map((r) => ({
                numero: r.number,
                titulo: r.title,
                status: STATUS_LABEL[r.status],
                prioridade: PRIORITY_LABEL[r.priority],
                total: r.estimated_total,
                criada_em: r.created_at,
              })),
            )
          }
          disabled={rows.length === 0}
        >
          <Download className="mr-2 h-4 w-4" /> Exportar CSV
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por número, título ou justificativa..."
              className="pl-9"
            />
          </div>
          <Select value={status} onValueChange={(v) => setStatus(v as SolicitationStatus | "todos")}>
            <SelectTrigger className="w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {(Object.keys(STATUS_LABEL) as SolicitationStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canSeeAll && (
            <Select value={scope} onValueChange={(v) => setScope(v as "minhas" | "todas")}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="minhas">Minhas solicitações</SelectItem>
                <SelectItem value="todas">Todas da empresa</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </Card>

      {query.isLoading ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">Carregando...</Card>
      ) : rows.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <FileText className="h-10 w-10 text-muted-foreground" />
          <div>
            <p className="font-medium">Nenhuma solicitação encontrada</p>
            <p className="text-sm text-muted-foreground">
              Comece criando uma nova solicitação de compra.
            </p>
          </div>
          <Button asChild>
            <Link to="/app/solicitacoes/nova">
              <Plus className="mr-2 h-4 w-4" /> Nova solicitação
            </Link>
          </Button>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Número</th>
                  <th className="px-4 py-3 text-left font-medium">Título</th>
                  <th className="px-4 py-3 text-left font-medium">Prioridade</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 text-left font-medium">Criada em</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr
                    key={s.id}
                    className="border-t border-border hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 font-mono text-xs">
                      <Link
                        to="/app/solicitacoes/$id"
                        params={{ id: s.id }}
                        className="text-primary hover:underline"
                      >
                        {s.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to="/app/solicitacoes/$id"
                        params={{ id: s.id }}
                        className="hover:underline"
                      >
                        {s.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={cn("border-0", PRIORITY_TONE[s.priority])}>
                        {PRIORITY_LABEL[s.priority]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={cn("border-0", STATUS_TONE[s.status])}>
                        {STATUS_LABEL[s.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBRL(s.estimated_total)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(s.created_at)}</td>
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
