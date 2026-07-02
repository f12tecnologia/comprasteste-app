import { createFileRoute } from "@tanstack/react-router";
import { Tag } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/categorias")({
  head: () => ({ meta: [{ title: "Categorias — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Tag}
      title="Categorias"
      description="Categorias para classificar itens."
      eta="Fase 1 - próximo turno"
    />
  ),
});
