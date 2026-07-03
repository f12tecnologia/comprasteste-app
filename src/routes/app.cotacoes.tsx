import { createFileRoute, Link } from "@tanstack/react-router";
import { FileSpreadsheet, Trophy } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SimpleList } from "@/components/simple-list";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/solicitations";

export const Route = createFileRoute("/app/cotacoes")({
  head: () => ({ meta: [{ title: "Cotações — Solicita" }] }),
  component: QuotationsPage,
});

interface Row {
  id: string;
  total: number | null;
  is_winner: boolean | null;
  created_at: string;
  solicitation_id: string;
  supplier: { name: string | null } | null;
  solicitation: { number: number | null; title: string | null } | null;
}

function QuotationsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["quotations-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotations")
        .select("id,total,is_winner,created_at,solicitation_id,supplier:suppliers(name),solicitation:solicitations(number,title)")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  return (
    <SimpleList
      title="Cotações"
      description="Todas as cotações registradas pelos compradores nas solicitações."
      icon={FileSpreadsheet}
      data={data}
      isLoading={isLoading}
      columns={[
        {
          key: "solicitation",
          label: "Solicitação",
          render: (r) => (
            <Link to="/app/solicitacoes/$id" params={{ id: r.solicitation_id }} className="font-medium hover:underline">
              #{r.solicitation?.number ?? "—"} · {r.solicitation?.title ?? "—"}
            </Link>
          ),
        },
        { key: "supplier", label: "Fornecedor", render: (r) => r.supplier?.name ?? "—" },
        {
          key: "total",
          label: "Total",
          render: (r) =>
            r.total != null
              ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(r.total))
              : "—",
        },
        {
          key: "is_winner",
          label: "Vencedora",
          render: (r) =>
            r.is_winner ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Trophy className="mr-1 h-3 w-3" /> Sim
              </Badge>
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        { key: "created_at", label: "Criada em", render: (r) => formatDateTime(r.created_at) },
      ]}
    />
  );
}