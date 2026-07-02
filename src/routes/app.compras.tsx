import { createFileRoute } from "@tanstack/react-router";
import { ShoppingCart } from "lucide-react";
import { WorkQueue } from "@/components/solicitation/work-queue";

export const Route = createFileRoute("/app/compras")({
  head: () => ({ meta: [{ title: "Compras & Cotações — Solicita" }] }),
  component: () => (
    <WorkQueue
      icon={ShoppingCart}
      title="Compras & Cotações"
      description="Solicitações aguardando cotação, aprovação de compra e envio do comprovante."
      statuses={["aguardando_compras","aguardando_gerente_compras","aguardando_comprovante"]}
    />
  ),
});