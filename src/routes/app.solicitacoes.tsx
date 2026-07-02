import { createFileRoute } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/solicitacoes")({
  head: () => ({ meta: [{ title: "Minhas Solicitações — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={FileText}
      title="Minhas Solicitações"
      description="Suas solicitações de compras aparecerão aqui."
      eta="Fase 2"
    />
  ),
});
