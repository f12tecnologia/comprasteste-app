import { createFileRoute } from "@tanstack/react-router";
import { Truck } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/fornecedores")({
  head: () => ({ meta: [{ title: "Fornecedores — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Truck}
      title="Fornecedores"
      description="Cadastro dos fornecedores."
      eta="Fase 1 - próximo turno"
    />
  ),
});
