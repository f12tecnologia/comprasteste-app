import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, BarChart3, TrendingUp, Clock, CheckCircle2, AlertCircle } from "lucide-react";
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBRL } from "@/lib/solicitations";
import { downloadCSV } from "@/lib/export-csv";

export const Route = createFileRoute("/app/relatorios")({
  head: () => ({ meta: [{ title: "Relatórios — Solicita" }] }),
  component: RelatoriosPage,
});

type Aggregated = {
  kpis: {
    total_count: number;
    total_amount: number;
    completed_count: number;
    pending_count: number;
    avg_days: number;
  };
  by_month: { month: string; amount: number; count: number }[];
  by_category: { label: string | null; amount: number; count: number }[];
  by_department: { label: string | null; amount: number; count: number }[];
  by_supplier: { label: string | null; amount: number; count: number }[];
  by_status: { label: string; amount: number; count: number }[];
};

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"];

const STATUS_LABELS: Record<string, string> = {
  rascunho: "Rascunho",
  aguardando_gerente: "Ag. gerente",
  aguardando_compras: "Ag. compras",
  aguardando_gerente_compras: "Ag. ger. compras",
  aguardando_comprovante: "Ag. comprovante",
  aguardando_pagamento: "Ag. pagamento",
  concluido: "Concluído",
  rejeitado: "Rejeitado",
  cancelado: "Cancelado",
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function monthsAgoISO(n: number) {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return d.toISOString().slice(0, 10);
}

function RelatoriosPage() {
  const auth = useAuth();
  const allowed = auth.hasAnyRole(["admin", "gerente", "gerente_compras", "financeiro"]);

  const [from, setFrom] = useState(monthsAgoISO(12));
  const [to, setTo] = useState(todayISO());
  const [dept, setDept] = useState<string>("all");
  const [cat, setCat] = useState<string>("all");

  const deps = useQuery({
    queryKey: ["departments-list"],
    queryFn: async () => {
      const { data } = await supabase.from("departments").select("id,name").order("name");
      return data ?? [];
    },
  });
  const cats = useQuery({
    queryKey: ["categories-list"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("id,name").order("name");
      return data ?? [];
    },
  });

  const report = useQuery({
    queryKey: ["report_summary", from, to, dept, cat],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("report_summary", {
        _from: new Date(from).toISOString(),
        _to: new Date(to + "T23:59:59").toISOString(),
        _department: dept === "all" ? undefined : dept,
        _category: cat === "all" ? undefined : cat,
      });
      if (error) throw error;
      return data as unknown as Aggregated;
    },
  });

  const data = report.data;

  const monthlyData = useMemo(
    () =>
      (data?.by_month ?? []).map((m) => ({
        month: m.month,
        Valor: Number(m.amount),
        Qtd: m.count,
      })),
    [data],
  );

  function exportAll() {
    if (!data) return;
    downloadCSV(
      `relatorio-${from}-${to}.csv`,
      [
        { grupo: "kpi", chave: "total_solicitacoes", valor: data.kpis.total_count },
        { grupo: "kpi", chave: "valor_total", valor: data.kpis.total_amount },
        { grupo: "kpi", chave: "concluidas", valor: data.kpis.completed_count },
        { grupo: "kpi", chave: "pendentes", valor: data.kpis.pending_count },
        { grupo: "kpi", chave: "dias_medio_aprovacao", valor: Number(data.kpis.avg_days).toFixed(2) },
        ...data.by_month.map((r) => ({ grupo: "mes", chave: r.month, valor: r.amount, qtd: r.count })),
        ...data.by_category.map((r) => ({ grupo: "categoria", chave: r.label ?? "Sem categoria", valor: r.amount, qtd: r.count })),
        ...data.by_department.map((r) => ({ grupo: "departamento", chave: r.label ?? "Sem depto", valor: r.amount, qtd: r.count })),
        ...data.by_supplier.map((r) => ({ grupo: "fornecedor", chave: r.label ?? "-", valor: r.amount, qtd: r.count })),
        ...data.by_status.map((r) => ({ grupo: "status", chave: r.label, valor: r.amount, qtd: r.count })),
      ],
      ["grupo", "chave", "valor", "qtd"],
    );
  }

  function exportSection(section: "mes" | "categoria" | "departamento" | "fornecedor" | "status") {
    if (!data) return;
    const map = {
      mes: data.by_month.map((r) => ({ mes: r.month, valor: r.amount, quantidade: r.count })),
      categoria: data.by_category.map((r) => ({ categoria: r.label ?? "Sem categoria", valor: r.amount, quantidade: r.count })),
      departamento: data.by_department.map((r) => ({ departamento: r.label ?? "Sem depto", valor: r.amount, quantidade: r.count })),
      fornecedor: data.by_supplier.map((r) => ({ fornecedor: r.label ?? "-", valor: r.amount, quantidade: r.count })),
      status: data.by_status.map((r) => ({ status: STATUS_LABELS[r.label] ?? r.label, valor: r.amount, quantidade: r.count })),
    };
    downloadCSV(`relatorio-${section}-${from}-${to}.csv`, map[section]);
  }

  const totalAmount = Number(data?.kpis.total_amount ?? 0);

  if (!allowed) {
    return (
      <Card className="p-10 text-center text-sm text-muted-foreground">
        Você não tem permissão para acessar os relatórios.
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Relatórios</h1>
          <p className="text-sm text-muted-foreground">Análise consolidada de gastos e desempenho.</p>
        </div>
        <Button variant="outline" onClick={exportAll} disabled={!data}>
          <Download className="mr-2 h-4 w-4" /> Exportar CSV
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label>De</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Até</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Departamento</Label>
            <Select value={dept} onValueChange={setDept}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {(deps.data ?? []).map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Categoria</Label>
            <Select value={cat} onValueChange={setCat}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {(cats.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {report.isLoading || !data ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">Carregando relatório...</Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard icon={<TrendingUp className="h-4 w-4" />} label="Valor total" value={formatBRL(Number(data.kpis.total_amount))} />
            <KpiCard icon={<BarChart3 className="h-4 w-4" />} label="Solicitações" value={String(data.kpis.total_count)} />
            <KpiCard icon={<CheckCircle2 className="h-4 w-4" />} label="Concluídas" value={String(data.kpis.completed_count)} />
            <KpiCard icon={<Clock className="h-4 w-4" />} label="Tempo médio aprovação" value={`${Number(data.kpis.avg_days).toFixed(1)} dias`} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
            <KpiCard icon={<AlertCircle className="h-4 w-4" />} label="Pendentes" value={String(data.kpis.pending_count)} />
            <KpiCard
              icon={<CheckCircle2 className="h-4 w-4" />}
              label="Taxa de conclusão"
              value={
                data.kpis.total_count > 0
                  ? `${((data.kpis.completed_count / data.kpis.total_count) * 100).toFixed(1)}%`
                  : "-"
              }
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Gastos por mês</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => exportSection("mes")}>
                  <Download className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: number) => formatBRL(v)} />
                    <Bar dataKey="Valor" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Distribuição por status</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => exportSection("status")}>
                  <Download className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.by_status.map((s) => ({ name: STATUS_LABELS[s.label] ?? s.label, value: s.count }))}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={90}
                      label={(e: { name?: string }) => e.name ?? ""}
                    >
                      {data.by_status.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Gastos por categoria</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => exportSection("categoria")}>
                  <Download className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent>
                <CategoryTable rows={data.by_category} total={totalAmount} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Top departamentos</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => exportSection("departamento")}>
                  <Download className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent>
                <RankingTable rows={data.by_department} />
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Top fornecedores</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => exportSection("fornecedor")}>
                  <Download className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent>
                <RankingTable rows={data.by_supplier} />
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}<span>{label}</span></div>
        <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function RankingTable({ rows }: { rows: { label: string | null; amount: number; count: number }[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Sem dados no período.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th className="pb-2 text-left font-medium">Nome</th>
          <th className="pb-2 text-right font-medium">Qtd</th>
          <th className="pb-2 text-right font-medium">Valor</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-border">
            <td className="py-2">{r.label ?? "-"}</td>
            <td className="py-2 text-right tabular-nums">{r.count}</td>
            <td className="py-2 text-right tabular-nums">{formatBRL(Number(r.amount))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CategoryTable({
  rows,
  total,
}: {
  rows: { label: string | null; amount: number; count: number }[];
  total: number;
}) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Sem dados no período.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th className="pb-2 text-left font-medium">Categoria</th>
          <th className="pb-2 text-right font-medium">Qtd</th>
          <th className="pb-2 text-right font-medium">Valor</th>
          <th className="pb-2 text-right font-medium">% total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const pct = total > 0 ? (Number(r.amount) / total) * 100 : 0;
          return (
            <tr key={i} className="border-t border-border">
              <td className="py-2">{r.label ?? "Sem categoria"}</td>
              <td className="py-2 text-right tabular-nums">{r.count}</td>
              <td className="py-2 text-right tabular-nums">{formatBRL(Number(r.amount))}</td>
              <td className="py-2 text-right tabular-nums text-muted-foreground">{pct.toFixed(1)}%</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}