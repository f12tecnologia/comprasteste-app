import { createFileRoute } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/departamentos")({
  head: () => ({ meta: [{ title: "Departamentos — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Building2}
      title="Departamentos"
      description="Cadastro dos setores da empresa."
      eta="Fase 1 - próximo turno"
    />
  ),
});
