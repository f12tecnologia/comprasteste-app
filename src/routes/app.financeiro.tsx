import { createFileRoute } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export const Route = createFileRoute("/app/financeiro")({
  head: () => ({ meta: [{ title: "Financeiro — Solicita" }] }),
  component: () => (
    <PagePlaceholder
      icon={Wallet}
      title="Financeiro"
      description="Comprovantes e liberação de pagamento."
      eta="Fase 3"
    />
  ),
});
