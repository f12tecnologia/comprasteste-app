import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  X,
  Send,
  MessageSquare,
  History,
  Building2,
  MapPin,
  Calendar,
  User as UserIcon,
  Ban,
  Printer,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  STATUS_LABEL,
  STATUS_TONE,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  formatBRL,
  formatDate,
  formatDateTime,
  canAdvance,
  canReject,
  nextActionLabel,
  type SolicitationRow,
  type SolicitationItemRow,
  type SolicitationHistoryRow,
  type SolicitationCommentRow,
} from "@/lib/solicitations";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { AttachmentsSection } from "@/components/solicitation/attachments-section";
import { QuotationsSection } from "@/components/solicitation/quotations-section";
import { PaymentSection } from "@/components/solicitation/payment-section";

export const Route = createFileRoute("/app/solicitacoes/$id")({
  head: () => ({ meta: [{ title: "Solicitação — Solicita" }] }),
  component: SolicitacaoDetail,
});

function SolicitacaoDetail() {
  const { id } = Route.useParams();
  const auth = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [comment, setComment] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);

  const solQ = useQuery({
    queryKey: ["solicitation", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("solicitations").select("*").eq("id", id).single();
      if (error) throw error;
      return data as SolicitationRow;
    },
  });

  const itemsQ = useQuery({
    queryKey: ["solicitation-items", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitation_items")
        .select("*")
        .eq("solicitation_id", id)
        .order("position", { ascending: true });
      if (error) throw error;
      return (data ?? []) as SolicitationItemRow[];
    },
  });

  const historyQ = useQuery({
    queryKey: ["solicitation-history", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitation_history")
        .select("*")
        .eq("solicitation_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as SolicitationHistoryRow[];
    },
  });

  const commentsQ = useQuery({
    queryKey: ["solicitation-comments", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitation_comments")
        .select("*")
        .eq("solicitation_id", id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as SolicitationCommentRow[];
    },
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["solicitation", id] });
    qc.invalidateQueries({ queryKey: ["solicitation-history", id] });
    qc.invalidateQueries({ queryKey: ["solicitations"] });
  };

  const submit = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("solicitation_submit", { _id: id });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Solicitação enviada"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const advance = useMutation({
    mutationFn: async (c?: string) => {
      const { error } = await supabase.rpc("solicitation_advance", { _id: id, _comment: c });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Avançado"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const reject = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("solicitation_reject", { _id: id, _reason: rejectReason });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Rejeitado"); setRejectOpen(false); setRejectReason(""); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const cancel = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("solicitation_cancel", { _id: id });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Cancelado"); setCancelOpen(false); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const addComment = useMutation({
    mutationFn: async () => {
      if (!auth.user || !comment.trim()) throw new Error("Escreva um comentário");
      const { error } = await supabase
        .from("solicitation_comments")
        .insert({ solicitation_id: id, author_id: auth.user.id, body: comment.trim() });
      if (error) throw error;
    },
    onSuccess: () => { setComment(""); qc.invalidateQueries({ queryKey: ["solicitation-comments", id] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (solQ.isLoading) return <div className="p-10 text-center text-sm text-muted-foreground">Carregando...</div>;
  if (solQ.error || !solQ.data) return <div className="p-10 text-center text-sm text-destructive">Solicitação não encontrada</div>;

  const s = solQ.data;
  const isOwner = auth.user?.id === s.requester_id;
  const showSubmit = isOwner && s.status === "rascunho";
  const showAdvance = canAdvance(s.status, auth.roles);
  const showReject = canReject(s.status, auth.roles);
  const showCancel =
    (isOwner || auth.hasRole("admin")) && !["concluido", "rejeitado", "cancelado"].includes(s.status);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate({ to: "/app/solicitacoes" })}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-semibold">{s.title}</h1>
            <Badge className={cn("border-0", STATUS_TONE[s.status])}>{STATUS_LABEL[s.status]}</Badge>
            <Badge className={cn("border-0", PRIORITY_TONE[s.priority])}>{PRIORITY_LABEL[s.priority]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-mono">{s.number}</span> · criada em {formatDateTime(s.created_at)}
          </p>
        </div>
        <Button variant="outline" size="sm" className="no-print" onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" /> Imprimir
        </Button>
      </div>

      {/* Ações do fluxo */}
      {(showSubmit || showAdvance || showReject || showCancel) && (
        <Card className="flex flex-wrap items-center gap-2 p-4 no-print">
          {showSubmit && (
            <Button onClick={() => submit.mutate()} disabled={submit.isPending}>
              <Send className="mr-2 h-4 w-4" /> Enviar para aprovação
            </Button>
          )}
          {showAdvance && (
            <Button onClick={() => advance.mutate(undefined)} disabled={advance.isPending}>
              <Check className="mr-2 h-4 w-4" /> {nextActionLabel(s.status)}
            </Button>
          )}
          {showReject && (
            <Button variant="destructive" onClick={() => setRejectOpen(true)}>
              <X className="mr-2 h-4 w-4" /> Rejeitar
            </Button>
          )}
          {showCancel && (
            <Button variant="outline" onClick={() => setCancelOpen(true)}>
              <Ban className="mr-2 h-4 w-4" /> Cancelar
            </Button>
          )}
          {s.status === "rascunho" && isOwner && (
            <Button asChild variant="outline">
              <Link to="/app/solicitacoes/$id/editar" params={{ id: s.id }}>
                Editar
              </Link>
            </Button>
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <h2 className="mb-3 font-heading text-lg font-semibold">Informações</h2>
            <div className="grid gap-3 text-sm md:grid-cols-2">
              <InfoRow icon={UserIcon} label="Solicitante ID" value={<span className="font-mono text-xs">{s.requester_id.slice(0, 8)}</span>} />
              <InfoRow icon={Building2} label="Departamento" value={s.department_id ? <span className="font-mono text-xs">{s.department_id.slice(0, 8)}</span> : "—"} />
              <InfoRow icon={Building2} label="Empresa" value={s.company_id ? <span className="font-mono text-xs">{s.company_id.slice(0, 8)}</span> : "—"} />
              <InfoRow icon={MapPin} label="Destino" value={s.destination_id ? <span className="font-mono text-xs">{s.destination_id.slice(0, 8)}</span> : "—"} />
              <InfoRow icon={Calendar} label="Necessário até" value={formatDate(s.needed_by)} />
              <InfoRow icon={Calendar} label="Enviada em" value={formatDateTime(s.submitted_at)} />
            </div>
            {s.justification && (
              <>
                <Separator className="my-4" />
                <div>
                  <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Justificativa</div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{s.justification}</p>
                </div>
              </>
            )}
            {s.rejection_reason && (
              <>
                <Separator className="my-4" />
                <div>
                  <div className="text-xs font-medium uppercase tracking-wider text-destructive">Motivo da rejeição</div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{s.rejection_reason}</p>
                </div>
              </>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-border p-4">
              <h2 className="font-heading text-lg font-semibold">Itens</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Descrição</th>
                    <th className="px-4 py-2 text-right font-medium">Qtd</th>
                    <th className="px-4 py-2 text-left font-medium">Un</th>
                    <th className="px-4 py-2 text-right font-medium">Valor unit.</th>
                    <th className="px-4 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(itemsQ.data ?? []).map((it) => (
                    <tr key={it.id} className="border-t border-border">
                      <td className="px-4 py-2">
                        {it.description}
                        {it.notes && <div className="text-xs text-muted-foreground">{it.notes}</div>}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{Number(it.quantity)}</td>
                      <td className="px-4 py-2">{it.unit}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatBRL(it.estimated_unit_price)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatBRL(it.estimated_total)}</td>
                    </tr>
                  ))}
                  {(itemsQ.data ?? []).length === 0 && (
                    <tr><td colSpan={5} className="p-6 text-center text-sm text-muted-foreground">Sem itens.</td></tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-muted/30">
                    <td colSpan={4} className="px-4 py-3 text-right text-sm font-medium">Total estimado</td>
                    <td className="px-4 py-3 text-right text-lg font-semibold tabular-nums">{formatBRL(s.estimated_total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          {/* Comentários */}
          <Card className="p-6">
            <div className="mb-4 flex items-center gap-2">
              <MessageSquare className="h-4 w-4" />
              <h2 className="font-heading text-lg font-semibold">Comentários</h2>
            </div>
            <div className="space-y-3">
              {(commentsQ.data ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum comentário ainda.</p>
              )}
              {(commentsQ.data ?? []).map((c) => (
                <div key={c.id} className="rounded-md bg-muted/40 p-3">
                  <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-mono">{c.author_id.slice(0, 8)}</span>
                    <span>{formatDateTime(c.created_at)}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{c.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Escreva um comentário..." rows={3} />
              <div className="flex justify-end">
                <Button onClick={() => addComment.mutate()} disabled={addComment.isPending || !comment.trim()}>
                  Enviar comentário
                </Button>
              </div>
            </div>
          </Card>

          <QuotationsSection solicitationId={s.id} items={itemsQ.data ?? []} />
          <PaymentSection solicitation={s} />
          <AttachmentsSection solicitationId={s.id} />
        </div>

        {/* Timeline */}
        <div>
          <Card className="p-6">
            <div className="mb-4 flex items-center gap-2">
              <History className="h-4 w-4" />
              <h2 className="font-heading text-lg font-semibold">Linha do tempo</h2>
            </div>
            <ol className="relative space-y-4 border-l border-border pl-4">
              {(historyQ.data ?? []).map((h) => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-primary" />
                  <div className="text-xs text-muted-foreground">{formatDateTime(h.created_at)}</div>
                  <div className="text-sm font-medium capitalize">{h.action}</div>
                  {h.from_status && h.to_status && (
                    <div className="text-xs text-muted-foreground">
                      {STATUS_LABEL[h.from_status]} → {STATUS_LABEL[h.to_status]}
                    </div>
                  )}
                  {h.comment && <p className="mt-1 text-sm">{h.comment}</p>}
                </li>
              ))}
              {(historyQ.data ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Sem eventos.</p>
              )}
            </ol>
          </Card>
        </div>
      </div>

      <AlertDialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rejeitar solicitação</AlertDialogTitle>
            <AlertDialogDescription>Informe o motivo da rejeição. Isso será visível na linha do tempo.</AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Motivo..." rows={4} />
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => reject.mutate()}
              disabled={!rejectReason.trim() || reject.isPending}
            >
              Rejeitar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar solicitação?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => cancel.mutate()} disabled={cancel.isPending}>
              Cancelar solicitação
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-sm">{value}</div>
      </div>
    </div>
  );
}