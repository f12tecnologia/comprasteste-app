import type { Database } from "@/integrations/supabase/types";
import type { AppRole } from "@/lib/auth-context";

export type SolicitationStatus = Database["public"]["Enums"]["solicitation_status"];
export type SolicitationPriority = Database["public"]["Enums"]["solicitation_priority"];
export type SolicitationRow = Database["public"]["Tables"]["solicitations"]["Row"];
export type SolicitationItemRow = Database["public"]["Tables"]["solicitation_items"]["Row"];
export type SolicitationHistoryRow = Database["public"]["Tables"]["solicitation_history"]["Row"];
export type SolicitationCommentRow = Database["public"]["Tables"]["solicitation_comments"]["Row"];
export type QuotationRow = Database["public"]["Tables"]["quotations"]["Row"];
export type QuotationItemRow = Database["public"]["Tables"]["quotation_items"]["Row"];
export type SolicitationAttachmentRow = Database["public"]["Tables"]["solicitation_attachments"]["Row"];

export const STATUS_LABEL: Record<SolicitationStatus, string> = {
  rascunho: "Rascunho",
  aguardando_gerente: "Aguardando Gerente",
  aguardando_compras: "Aguardando Compras",
  aguardando_gerente_compras: "Aguardando Gerente de Compras",
  aguardando_comprovante: "Aguardando Comprovante",
  aguardando_pagamento: "Aguardando Pagamento",
  concluido: "Concluído",
  rejeitado: "Rejeitado",
  cancelado: "Cancelado",
};

export const STATUS_TONE: Record<SolicitationStatus, string> = {
  rascunho: "bg-muted text-muted-foreground",
  aguardando_gerente: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  aguardando_compras: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  aguardando_gerente_compras: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  aguardando_comprovante: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
  aguardando_pagamento: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  concluido: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejeitado: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  cancelado: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300",
};

export const PRIORITY_LABEL: Record<SolicitationPriority, string> = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente",
};

export const PRIORITY_TONE: Record<SolicitationPriority, string> = {
  baixa: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  normal: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  alta: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  urgente: "bg-red-500/15 text-red-700 dark:text-red-300",
};

/** Role required to advance from a given status. */
export function roleToAdvance(status: SolicitationStatus): AppRole | null {
  switch (status) {
    case "aguardando_gerente":
      return "gerente";
    case "aguardando_compras":
      return "compras";
    case "aguardando_gerente_compras":
      return "gerente_compras";
    case "aguardando_comprovante":
      return "compras";
    case "aguardando_pagamento":
      return "financeiro";
    default:
      return null;
  }
}

export function canAdvance(status: SolicitationStatus, roles: AppRole[]): boolean {
  const required = roleToAdvance(status);
  if (!required) return false;
  return roles.includes("admin") || roles.includes(required);
}

export function canReject(status: SolicitationStatus, roles: AppRole[]): boolean {
  const closed: SolicitationStatus[] = ["rascunho", "concluido", "rejeitado", "cancelado"];
  if (closed.includes(status)) return false;
  return roles.some((r) =>
    ["admin", "gerente", "compras", "gerente_compras", "financeiro"].includes(r),
  );
}

export function nextActionLabel(status: SolicitationStatus): string {
  switch (status) {
    case "aguardando_gerente":
      return "Aprovar (Gerente)";
    case "aguardando_compras":
      return "Enviar para Gerente de Compras";
    case "aguardando_gerente_compras":
      return "Aprovar compra";
    case "aguardando_comprovante":
      return "Anexar comprovante e enviar";
    case "aguardando_pagamento":
      return "Registrar pagamento";
    default:
      return "Avançar";
  }
}

export function formatBRL(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("pt-BR");
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR");
}