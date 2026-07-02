import { createFileRoute } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/empresas")({
  head: () => ({ meta: [{ title: "Empresas — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Building2}
      title="Empresas"
      description="Cadastro das empresas do grupo."
      eta="Fase 1 - próximo turno"
    />
  ),
});
