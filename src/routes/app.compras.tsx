import { createFileRoute } from "@tanstack/react-router";
import { ShoppingCart } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/compras")({
  head: () => ({ meta: [{ title: "Compras & Cotações — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={ShoppingCart}
      title="Compras & Cotações"
      description="Cotações com múltiplos fornecedores e ordens de compra."
      eta="Fase 3"
    />
  ),
});
