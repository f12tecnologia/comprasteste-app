import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { PRIORITY_LABEL, formatBRL, type SolicitationPriority } from "@/lib/solicitations";

export const Route = createFileRoute("/app/solicitacoes/nova")({
  head: () => ({ meta: [{ title: "Nova Solicitação — Solicita" }] }),
  component: NovaSolicitacaoPage,
});

type DraftItem = {
  description: string;
  quantity: string;
  unit: string;
  estimated_unit_price: string;
  category_id: string | null;
  notes: string;
};

function emptyItem(): DraftItem {
  return { description: "", quantity: "1", unit: "un", estimated_unit_price: "0", category_id: null, notes: "" };
}

function NovaSolicitacaoPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [justification, setJustification] = useState("");
  const [priority, setPriority] = useState<SolicitationPriority>("normal");
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [neededBy, setNeededBy] = useState("");
  const [items, setItems] = useState<DraftItem[]>([emptyItem()]);

  const departments = useQuery({
    queryKey: ["departments", "list-lite"],
    queryFn: async () => (await supabase.from("departments").select("id,name").order("name")).data ?? [],
  });
  const companies = useQuery({
    queryKey: ["companies", "list-lite"],
    queryFn: async () => (await supabase.from("companies").select("id,name").order("name")).data ?? [],
  });
  const destinations = useQuery({
    queryKey: ["destinations", "list-lite"],
    queryFn: async () => (await supabase.from("destinations").select("id,name").order("name")).data ?? [],
  });
  const categories = useQuery({
    queryKey: ["categories", "list-lite"],
    queryFn: async () => (await supabase.from("categories").select("id,name").order("name")).data ?? [],
  });

  const total = items.reduce(
    (acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.estimated_unit_price) || 0),
    0,
  );

  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      if (!auth.user) throw new Error("Não autenticado");
      if (!title.trim()) throw new Error("Informe um título");
      if (items.length === 0 || items.every((i) => !i.description.trim()))
        throw new Error("Adicione ao menos um item");

      const { data: sol, error } = await supabase
        .from("solicitations")
        .insert({
          title: title.trim(),
          justification: justification.trim() || null,
          priority,
          requester_id: auth.user.id,
          department_id: departmentId,
          company_id: companyId,
          destination_id: destinationId,
          needed_by: neededBy || null,
        })
        .select()
        .single();
      if (error) throw error;

      const validItems = items.filter((i) => i.description.trim());
      if (validItems.length > 0) {
        const { error: itemsErr } = await supabase.from("solicitation_items").insert(
          validItems.map((it, idx) => ({
            solicitation_id: sol.id,
            description: it.description.trim(),
            quantity: Number(it.quantity) || 1,
            unit: it.unit || "un",
            estimated_unit_price: Number(it.estimated_unit_price) || 0,
            category_id: it.category_id,
            notes: it.notes.trim() || null,
            position: idx,
          })),
        );
        if (itemsErr) throw itemsErr;
      }

      if (submit) {
        const { error: subErr } = await supabase.rpc("solicitation_submit", { _id: sol.id });
        if (subErr) throw subErr;
      }
      return sol;
    },
    onSuccess: (sol) => {
      toast.success("Solicitação salva");
      navigate({ to: "/app/solicitacoes/$id", params: { id: sol.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function updateItem(idx: number, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate({ to: "/app/solicitacoes" })}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="font-heading text-2xl font-semibold">Nova solicitação</h1>
          <p className="text-sm text-muted-foreground">
            Preencha os dados e envie para aprovação do gerente.
          </p>
        </div>
      </div>

      <Card className="space-y-4 p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Label>Título *</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Compra de material de escritório" />
          </div>
          <div>
            <Label>Prioridade</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as SolicitationPriority)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIORITY_LABEL) as SolicitationPriority[]).map((p) => (
                  <SelectItem key={p} value={p}>{PRIORITY_LABEL[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Necessário até</Label>
            <Input type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
          </div>
          <div>
            <Label>Departamento</Label>
            <Select value={departmentId ?? "__none"} onValueChange={(v) => setDepartmentId(v === "__none" ? null : v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">—</SelectItem>
                {(departments.data ?? []).map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Empresa</Label>
            <Select value={companyId ?? "__none"} onValueChange={(v) => setCompanyId(v === "__none" ? null : v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">—</SelectItem>
                {(companies.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Destino</Label>
            <Select value={destinationId ?? "__none"} onValueChange={(v) => setDestinationId(v === "__none" ? null : v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">—</SelectItem>
                {(destinations.data ?? []).map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>Justificativa</Label>
            <Textarea
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Explique o motivo desta solicitação..."
              rows={3}
            />
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-lg font-semibold">Itens</h2>
            <p className="text-sm text-muted-foreground">Adicione os itens desta solicitação.</p>
          </div>
          <Button variant="outline" onClick={() => setItems((p) => [...p, emptyItem()])}>
            <Plus className="mr-2 h-4 w-4" /> Adicionar item
          </Button>
        </div>
        <div className="space-y-4">
          {items.map((it, idx) => (
            <div key={idx} className="rounded-lg border border-border p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-medium">Item {idx + 1}</span>
                {items.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-6">
                <div className="md:col-span-3">
                  <Label>Descrição *</Label>
                  <Input value={it.description} onChange={(e) => updateItem(idx, { description: e.target.value })} />
                </div>
                <div>
                  <Label>Quantidade</Label>
                  <Input type="number" step="0.001" value={it.quantity} onChange={(e) => updateItem(idx, { quantity: e.target.value })} />
                </div>
                <div>
                  <Label>Unidade</Label>
                  <Input value={it.unit} onChange={(e) => updateItem(idx, { unit: e.target.value })} />
                </div>
                <div>
                  <Label>Valor unit. (estim.)</Label>
                  <Input type="number" step="0.01" value={it.estimated_unit_price} onChange={(e) => updateItem(idx, { estimated_unit_price: e.target.value })} />
                </div>
                <div className="md:col-span-3">
                  <Label>Categoria</Label>
                  <Select
                    value={it.category_id ?? "__none"}
                    onValueChange={(v) => updateItem(idx, { category_id: v === "__none" ? null : v })}
                  >
                    <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">—</SelectItem>
                      {(categories.data ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="md:col-span-3">
                  <Label>Observações</Label>
                  <Input value={it.notes} onChange={(e) => updateItem(idx, { notes: e.target.value })} />
                </div>
              </div>
              <div className="mt-2 text-right text-sm text-muted-foreground">
                Subtotal:{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatBRL((Number(it.quantity) || 0) * (Number(it.estimated_unit_price) || 0))}
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">Total estimado</span>
          <span className="font-heading text-xl font-semibold tabular-nums">{formatBRL(total)}</span>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline" onClick={() => navigate({ to: "/app/solicitacoes" })} disabled={save.isPending}>
          Cancelar
        </Button>
        <Button variant="secondary" onClick={() => save.mutate(false)} disabled={save.isPending}>
          Salvar como rascunho
        </Button>
        <Button onClick={() => save.mutate(true)} disabled={save.isPending}>
          Salvar e enviar para aprovação
        </Button>
      </div>
    </div>
  );
}