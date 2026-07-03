import { createFileRoute } from "@tanstack/react-router";
import { Wrench } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SimpleList } from "@/components/simple-list";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/solicitations";

export const Route = createFileRoute("/app/emprestimos")({
  head: () => ({ meta: [{ title: "Empréstimos — Solicita" }] }),
  component: LoansPage,
});

interface Row {
  id: string;
  quantity: number;
  status: string;
  borrowed_at: string;
  due_at: string | null;
  returned_at: string | null;
  stock_item: { name: string | null; unit: string | null } | null;
  borrower: { full_name: string | null; email: string | null } | null;
}

const STATUS_META: Record<string, { label: string; tone: string }> = {
  aberto: { label: "Em uso", tone: "bg-blue-500/15 text-blue-700 dark:text-blue-300" },
  devolvido: { label: "Devolvido", tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  atrasado: { label: "Atrasado", tone: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  perdido: { label: "Perdido", tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
};

function LoansPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["tool-loans-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tool_loans")
        .select("id,quantity,status,borrowed_at,due_at,returned_at,stock_item:stock_items(name,unit),borrower:profiles!tool_loans_borrower_id_fkey(full_name,email)")
        .order("borrowed_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  return (
    <SimpleList
      title="Empréstimos de Ferramentas"
      description="Ferramentas emprestadas aos colaboradores e status de devolução."
      icon={Wrench}
      data={data}
      isLoading={isLoading}
      columns={[
        { key: "stock_item", label: "Ferramenta", render: (r) => <span className="font-medium">{r.stock_item?.name ?? "—"}</span> },
        { key: "borrower", label: "Colaborador", render: (r) => r.borrower?.full_name || r.borrower?.email || "—" },
        { key: "quantity", label: "Qtd", render: (r) => `${r.quantity} ${r.stock_item?.unit ?? ""}` },
        {
          key: "status",
          label: "Status",
          render: (r) => {
            const m = STATUS_META[r.status] ?? { label: r.status, tone: "bg-muted text-muted-foreground" };
            return <Badge className={m.tone}>{m.label}</Badge>;
          },
        },
        { key: "borrowed_at", label: "Retirada", render: (r) => formatDateTime(r.borrowed_at) },
        { key: "due_at", label: "Prazo", render: (r) => (r.due_at ? formatDateTime(r.due_at) : "—") },
        { key: "returned_at", label: "Devolução", render: (r) => (r.returned_at ? formatDateTime(r.returned_at) : "—") },
      ]}
    />
  );
}