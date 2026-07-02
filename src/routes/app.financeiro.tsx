import { createFileRoute } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { WorkQueue } from "@/components/solicitation/work-queue";

export const Route = createFileRoute("/app/financeiro")({
  head: () => ({ meta: [{ title: "Financeiro — Solicita" }] }),
  component: () => (
    <WorkQueue
      icon={Wallet}
      title="Financeiro"
      description="Solicitações com comprovante anexado aguardando liberação de pagamento."
      statuses={["aguardando_pagamento"]}
      showConcluded
    />
  ),
});