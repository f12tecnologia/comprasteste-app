import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trophy, Plus, Trash2, ShoppingCart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  formatBRL,
  type QuotationRow,
  type QuotationItemRow,
  type SolicitationItemRow,
} from "@/lib/solicitations";

export function QuotationsSection({
  solicitationId,
  items,
}: {
  solicitationId: string;
  items: SolicitationItemRow[];
}) {
  const auth = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const canManage = auth.hasAnyRole(["admin", "compras", "gerente_compras"]);

  const suppliersQ = useQuery({
    queryKey: ["suppliers", "list-lite"],
    queryFn: async () => (await supabase.from("suppliers").select("id,name").order("name")).data ?? [],
  });

  const quotationsQ = useQuery({
    queryKey: ["quotations", solicitationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotations")
        .select("*")
        .eq("solicitation_id", solicitationId)
        .order("total", { ascending: true });
      if (error) throw error;
      return (data ?? []) as QuotationRow[];
    },
  });

  const quotationItemsQ = useQuery({
    queryKey: ["quotation-items", solicitationId],
    queryFn: async () => {
      const qIds = (quotationsQ.data ?? []).map((q) => q.id);
      if (qIds.length === 0) return [] as QuotationItemRow[];
      const { data, error } = await supabase
        .from("quotation_items")
        .select("*")
        .in("quotation_id", qIds);
      if (error) throw error;
      return (data ?? []) as QuotationItemRow[];
    },
    enabled: (quotationsQ.data?.length ?? 0) > 0,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["quotations", solicitationId] });
    qc.invalidateQueries({ queryKey: ["quotation-items", solicitationId] });
    qc.invalidateQueries({ queryKey: ["solicitation", solicitationId] });
  };

  const setWinner = useMutation({
    mutationFn: async (quotationId: string) => {
      const { error } = await supabase.rpc("set_winning_quotation", { _quotation_id: quotationId });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Cotação escolhida"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeQuot = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("quotations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Cotação removida"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4" />
          <h2 className="font-heading text-lg font-semibold">Cotações</h2>
        </div>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Plus className="mr-2 h-4 w-4" /> Nova cotação
              </Button>
            </DialogTrigger>
            <NewQuotationDialog
              solicitationId={solicitationId}
              items={items}
              suppliers={suppliersQ.data ?? []}
              onClose={() => { setOpen(false); invalidate(); }}
            />
          </Dialog>
        )}
      </div>

      {quotationsQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : (quotationsQ.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma cotação registrada.</p>
      ) : (
        <div className="space-y-3">
          {(quotationsQ.data ?? []).map((q) => {
            const supplier = (suppliersQ.data ?? []).find((s) => s.id === q.supplier_id);
            const qItems = (quotationItemsQ.data ?? []).filter((qi) => qi.quotation_id === q.id);
            return (
              <div
                key={q.id}
                className={`rounded-lg border p-4 ${q.is_winner ? "border-emerald-500 bg-emerald-500/5" : "border-border"}`}
              >
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{supplier?.name ?? q.supplier_id.slice(0, 8)}</span>
                      {q.is_winner && (
                        <Badge className="border-0 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          <Trophy className="mr-1 h-3 w-3" /> Vencedora
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {q.payment_terms ?? "Sem condição"} · Entrega em {q.delivery_days ?? "?"} dias
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-heading text-xl font-semibold tabular-nums">{formatBRL(q.total)}</div>
                    <div className="text-xs text-muted-foreground">
                      Itens {formatBRL(q.items_total)} · Frete {formatBRL(q.shipping_cost)} · Desc {formatBRL(q.discount)}
                    </div>
                  </div>
                </div>
                {qItems.length > 0 && (
                  <div className="mt-2 overflow-x-auto rounded-md border border-border/50">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-2 py-1 text-left font-medium">Item</th>
                          <th className="px-2 py-1 text-right font-medium">Qtd</th>
                          <th className="px-2 py-1 text-right font-medium">Un.</th>
                          <th className="px-2 py-1 text-right font-medium">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qItems.map((qi) => {
                          const si = items.find((i) => i.id === qi.solicitation_item_id);
                          return (
                            <tr key={qi.id} className="border-t border-border/50">
                              <td className="px-2 py-1">{si?.description ?? qi.solicitation_item_id.slice(0, 8)}</td>
                              <td className="px-2 py-1 text-right tabular-nums">{Number(qi.quantity)}</td>
                              <td className="px-2 py-1 text-right tabular-nums">{formatBRL(qi.unit_price)}</td>
                              <td className="px-2 py-1 text-right tabular-nums">{formatBRL(qi.total)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {q.notes && <p className="mt-2 text-xs text-muted-foreground">{q.notes}</p>}
                {canManage && (
                  <div className="mt-3 flex justify-end gap-2">
                    {!q.is_winner && (
                      <Button size="sm" variant="outline" onClick={() => setWinner.mutate(q.id)}>
                        <Trophy className="mr-2 h-3 w-3" /> Marcar vencedora
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => removeQuot.mutate(q.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function NewQuotationDialog({
  solicitationId,
  items,
  suppliers,
  onClose,
}: {
  solicitationId: string;
  items: SolicitationItemRow[];
  suppliers: { id: string; name: string }[];
  onClose: () => void;
}) {
  const auth = useAuth();
  const [supplierId, setSupplierId] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [deliveryDays, setDeliveryDays] = useState("");
  const [shipping, setShipping] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((i) => [i.id, String(i.estimated_unit_price)])),
  );

  const total = items.reduce(
    (acc, i) => acc + (Number(prices[i.id]) || 0) * Number(i.quantity),
    0,
  ) + (Number(shipping) || 0) - (Number(discount) || 0);

  const save = useMutation({
    mutationFn: async () => {
      if (!supplierId) throw new Error("Selecione um fornecedor");
      if (!auth.user) throw new Error("Não autenticado");
      const { data: q, error } = await supabase
        .from("quotations")
        .insert({
          solicitation_id: solicitationId,
          supplier_id: supplierId,
          created_by: auth.user.id,
          payment_terms: paymentTerms || null,
          delivery_days: deliveryDays ? Number(deliveryDays) : null,
          shipping_cost: Number(shipping) || 0,
          discount: Number(discount) || 0,
          notes: notes || null,
        })
        .select()
        .single();
      if (error) throw error;
      if (items.length > 0) {
        const { error: qiErr } = await supabase.from("quotation_items").insert(
          items.map((i) => ({
            quotation_id: q.id,
            solicitation_item_id: i.id,
            unit_price: Number(prices[i.id]) || 0,
            quantity: Number(i.quantity),
          })),
        );
        if (qiErr) throw qiErr;
      }
    },
    onSuccess: () => { toast.success("Cotação criada"); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Nova cotação</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Label>Fornecedor *</Label>
          <Select value={supplierId} onValueChange={setSupplierId}>
            <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              {suppliers.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Condições de pagamento</Label>
          <Input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="Ex: 30/60/90" />
        </div>
        <div>
          <Label>Prazo de entrega (dias)</Label>
          <Input type="number" value={deliveryDays} onChange={(e) => setDeliveryDays(e.target.value)} />
        </div>
        <div>
          <Label>Frete</Label>
          <Input type="number" step="0.01" value={shipping} onChange={(e) => setShipping(e.target.value)} />
        </div>
        <div>
          <Label>Desconto</Label>
          <Input type="number" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <Label>Observações</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </div>
      </div>

      {items.length > 0 && (
        <div className="mt-2">
          <Label>Preços por item</Label>
          <div className="mt-1 max-h-60 overflow-y-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-2 py-1 text-left font-medium">Item</th>
                  <th className="px-2 py-1 text-right font-medium">Qtd</th>
                  <th className="px-2 py-1 text-right font-medium">Valor unit.</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-t border-border">
                    <td className="px-2 py-1">{i.description}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{Number(i.quantity)}</td>
                    <td className="px-2 py-1 text-right">
                      <Input
                        type="number"
                        step="0.01"
                        value={prices[i.id] ?? ""}
                        onChange={(e) => setPrices((p) => ({ ...p, [i.id]: e.target.value }))}
                        className="h-8 w-28 text-right"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
        <span className="text-muted-foreground">Total</span>
        <span className="font-heading text-lg font-semibold tabular-nums">{formatBRL(total)}</span>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button>
        <Button onClick={() => save.mutate()} disabled={save.isPending || !supplierId}>Salvar</Button>
      </DialogFooter>
    </DialogContent>
  );
}