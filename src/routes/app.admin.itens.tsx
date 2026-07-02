import { createFileRoute } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/itens")({
  head: () => ({ meta: [{ title: "Itens — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Package}
      title="Itens"
      description="Catálogo de itens disponíveis para solicitação."
      eta="Fase 1 - próximo turno"
    />
  ),
});
