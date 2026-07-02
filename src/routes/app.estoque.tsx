import { createFileRoute } from "@tanstack/react-router";
import { Boxes } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/estoque")({
  head: () => ({ meta: [{ title: "Estoque & Ferramentas — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Boxes}
      title="Estoque & Ferramentas"
      description="Inventário interno e controle de empréstimos."
      eta="Fase 4"
    />
  ),
});
