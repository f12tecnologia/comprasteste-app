import { createFileRoute, Link } from "@tanstack/react-router";
import { PackageCheck } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SimpleList } from "@/components/simple-list";
import { formatDateTime } from "@/lib/solicitations";

export const Route = createFileRoute("/app/recebimentos")({
  head: () => ({ meta: [{ title: "Recebimentos — Solicita" }] }),
  component: ReceiptsPage,
});

interface Row {
  id: string;
  invoice_number: string | null;
  received_at: string;
  solicitation_id: string;
  solicitation: { number: number | null; title: string | null } | null;
  receiver: { full_name: string | null; email: string | null } | null;
}

function ReceiptsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["receipts-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receipts")
        .select("id,invoice_number,received_at,solicitation_id,solicitation:solicitations(number,title),receiver:profiles!receipts_received_by_fkey(full_name,email)")
        .order("received_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  return (
    <SimpleList
      title="Recebimentos"
      description="Confirmações de recebimento de material das solicitações."
      icon={PackageCheck}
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
        { key: "invoice_number", label: "NF", render: (r) => r.invoice_number || "—" },
        { key: "receiver", label: "Recebido por", render: (r) => r.receiver?.full_name || r.receiver?.email || "—" },
        { key: "received_at", label: "Data", render: (r) => formatDateTime(r.received_at) },
      ]}
    />
  );
}