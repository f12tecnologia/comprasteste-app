import { createFileRoute } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/admin/destinos")({
  head: () => ({ meta: [{ title: "Destinos — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={MapPin}
      title="Destinos"
      description="Destinos possíveis para as compras."
      eta="Fase 1 - próximo turno"
    />
  ),
});
