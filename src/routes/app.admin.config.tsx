import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/config")({
  head: () => ({ meta: [{ title: "Configurações — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Settings}
      title="Configurações"
      description="Ajustes gerais do sistema."
      eta="Fase 5"
    />
  ),
});
