import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/usuarios")({
  head: () => ({ meta: [{ title: "Usuários — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Users}
      title="Usuários"
      description="Convide usuários e atribua funções."
      eta="Fase 1 - próximo turno"
    />
  ),
});
