import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight, ArrowDown, ArrowUp, RotateCcw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SimpleList } from "@/components/simple-list";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/solicitations";

export const Route = createFileRoute("/app/movimentacoes")({
  head: () => ({ meta: [{ title: "Movimentações — Solicita" }] }),
  component: StockMovementsPage,
});

interface Row {
  id: string;
  type: string;
  quantity: number;
  notes: string | null;
  created_at: string;
  stock_item: { name: string | null; unit: string | null } | null;
  actor: { full_name: string | null; email: string | null } | null;
}

const TYPE_META: Record<string, { label: string; tone: string; Icon: React.ComponentType<{ className?: string }> }> = {
  entrada: { label: "Entrada", tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", Icon: ArrowDown },
  saida: { label: "Saída", tone: "bg-rose-500/15 text-rose-700 dark:text-rose-300", Icon: ArrowUp },
  ajuste: { label: "Ajuste", tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300", Icon: RotateCcw },
  emprestimo: { label: "Empréstimo", tone: "bg-blue-500/15 text-blue-700 dark:text-blue-300", Icon: ArrowLeftRight },
  devolucao: { label: "Devolução", tone: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300", Icon: ArrowLeftRight },
};

function StockMovementsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["stock-movements-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_movements")
        .select("id,type,quantity,notes,created_at,stock_item:stock_items(name,unit),actor:profiles!stock_movements_actor_id_fkey(full_name,email)")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  return (
    <SimpleList
      title="Movimentações de Estoque"
      description="Histórico de entradas, saídas, ajustes e empréstimos do estoque."
      icon={ArrowLeftRight}
      data={data}
      isLoading={isLoading}
      columns={[
        { key: "stock_item", label: "Item", render: (r) => <span className="font-medium">{r.stock_item?.name ?? "—"}</span> },
        {
          key: "type",
          label: "Tipo",
          render: (r) => {
            const meta = TYPE_META[r.type] ?? { label: r.type, tone: "bg-muted text-muted-foreground", Icon: ArrowLeftRight };
            const Icon = meta.Icon;
            return <Badge className={meta.tone}><Icon className="mr-1 h-3 w-3" />{meta.label}</Badge>;
          },
        },
        { key: "quantity", label: "Qtd", render: (r) => `${r.quantity} ${r.stock_item?.unit ?? ""}` },
        { key: "actor", label: "Usuário", render: (r) => r.actor?.full_name || r.actor?.email || "—" },
        { key: "created_at", label: "Data", render: (r) => formatDateTime(r.created_at) },
      ]}
    />
  );
}