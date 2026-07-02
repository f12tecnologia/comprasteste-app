import { createFileRoute } from "@tanstack/react-router";
import { CheckSquare } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/aprovacoes")({
  head: () => ({ meta: [{ title: "Aprovações — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={CheckSquare}
      title="Aprovações"
      description="Solicitações aguardando sua aprovação."
      eta="Fase 2"
    />
  ),
});
