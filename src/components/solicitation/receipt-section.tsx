import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PackageCheck, Plus, Boxes } from "lucide-react";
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
import { formatDateTime, type SolicitationItemRow } from "@/lib/solicitations";

type ReceiptRow = {
  id: string;
  solicitation_id: string;
  received_by: string;
  received_at: string;
  invoice_number: string | null;
  notes: string | null;
};
type ReceiptItemRow = {
  id: string;
  receipt_id: string;
  solicitation_item_id: string;
  stock_item_id: string | null;
  quantity: number;
  notes: string | null;
};

export function ReceiptSection({
  solicitationId,
  items,
}: {
  solicitationId: string;
  items: SolicitationItemRow[];
}) {
  const auth = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const canManage = auth.hasAnyRole(["admin", "estoque"]);

  const receiptsQ = useQuery({
    queryKey: ["receipts", solicitationId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("receipts")
        .select("*")
        .eq("solicitation_id", solicitationId)
        .order("received_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ReceiptRow[];
    },
  });

  const receiptItemsQ = useQuery({
    queryKey: ["receipt-items", solicitationId],
    queryFn: async () => {
      const ids = (receiptsQ.data ?? []).map((r) => r.id);
      if (ids.length === 0) return [] as ReceiptItemRow[];
      const { data, error } = await (supabase as any)
        .from("receipt_items")
        .select("*")
        .in("receipt_id", ids);
      if (error) throw error;
      return (data ?? []) as ReceiptItemRow[];
    },
    enabled: (receiptsQ.data?.length ?? 0) > 0,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["receipts", solicitationId] });
    qc.invalidateQueries({ queryKey: ["receipt-items", solicitationId] });
    qc.invalidateQueries({ queryKey: ["solicitation-history", solicitationId] });
  };

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-4 w-4" />
          <h2 className="font-heading text-lg font-semibold">Recebimento</h2>
          {(receiptsQ.data ?? []).length > 0 && (
            <Badge variant="outline">{(receiptsQ.data ?? []).length}</Badge>
          )}
        </div>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Plus className="mr-2 h-4 w-4" /> Registrar recebimento
              </Button>
            </DialogTrigger>
            <NewReceiptDialog
              solicitationId={solicitationId}
              items={items}
              onClose={() => { setOpen(false); invalidate(); }}
            />
          </Dialog>
        )}
      </div>

      {receiptsQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : (receiptsQ.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum recebimento registrado.</p>
      ) : (
        <div className="space-y-3">
          {(receiptsQ.data ?? []).map((r) => {
            const rItems = (receiptItemsQ.data ?? []).filter((ri) => ri.receipt_id === r.id);
            return (
              <div key={r.id} className="rounded-lg border border-border p-4">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">NF {r.invoice_number ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">Recebido em {formatDateTime(r.received_at)}</div>
                  </div>
                </div>
                {rItems.length > 0 && (
                  <div className="mt-2 overflow-x-auto rounded-md border border-border/50">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-2 py-1 text-left font-medium">Item</th>
                          <th className="px-2 py-1 text-right font-medium">Qtd</th>
                          <th className="px-2 py-1 text-left font-medium">Estoque</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rItems.map((ri) => {
                          const si = items.find((i) => i.id === ri.solicitation_item_id);
                          return (
                            <tr key={ri.id} className="border-t border-border/50">
                              <td className="px-2 py-1">{si?.description ?? ri.solicitation_item_id.slice(0, 8)}</td>
                              <td className="px-2 py-1 text-right tabular-nums">{Number(ri.quantity)}</td>
                              <td className="px-2 py-1">
                                {ri.stock_item_id ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                    <Boxes className="h-3 w-3" /> Entrada
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {r.notes && <p className="mt-2 text-xs text-muted-foreground">{r.notes}</p>}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function NewReceiptDialog({
  solicitationId,
  items,
  onClose,
}: {
  solicitationId: string;
  items: SolicitationItemRow[];
  onClose: () => void;
}) {
  const [invoice, setInvoice] = useState("");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<Record<string, { qty: string; stock: string; enabled: boolean }>>(() =>
    Object.fromEntries(items.map((i) => [i.id, { qty: String(i.quantity), stock: "", enabled: true }])),
  );

  const stockQ = useQuery({
    queryKey: ["stock-items", "lite"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_items")
        .select("id,name,unit")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const payload = items
        .filter((i) => rows[i.id]?.enabled && Number(rows[i.id]?.qty) > 0)
        .map((i) => ({
          solicitation_item_id: i.id,
          stock_item_id: rows[i.id].stock || null,
          quantity: Number(rows[i.id].qty),
          notes: null,
        }));
      if (payload.length === 0) throw new Error("Selecione pelo menos um item");
      const { error } = await (supabase as any).rpc("create_receipt", {
        _solicitation_id: solicitationId,
        _invoice_number: invoice,
        _notes: notes,
        _items: payload,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Recebimento registrado"); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Registrar recebimento</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label>Nota fiscal</Label>
          <Input value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="Ex: NF-1234" />
        </div>
        <div className="md:col-span-2">
          <Label>Observações</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </div>
      </div>

      {items.length > 0 && (
        <div>
          <Label>Itens recebidos</Label>
          <div className="mt-1 max-h-72 overflow-y-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="w-8 px-2 py-1"></th>
                  <th className="px-2 py-1 text-left font-medium">Item</th>
                  <th className="px-2 py-1 text-right font-medium">Qtd</th>
                  <th className="px-2 py-1 text-left font-medium">Dar entrada em estoque</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const row = rows[i.id];
                  return (
                    <tr key={i.id} className="border-t border-border">
                      <td className="px-2 py-1">
                        <input
                          type="checkbox"
                          checked={row?.enabled ?? true}
                          onChange={(e) => setRows((p) => ({ ...p, [i.id]: { ...p[i.id], enabled: e.target.checked } }))}
                        />
                      </td>
                      <td className="px-2 py-1">{i.description}</td>
                      <td className="px-2 py-1 text-right">
                        <Input
                          type="number"
                          step="0.001"
                          value={row?.qty ?? ""}
                          onChange={(e) => setRows((p) => ({ ...p, [i.id]: { ...p[i.id], qty: e.target.value } }))}
                          className="h-8 w-24 text-right"
                        />
                      </td>
                      <td className="px-2 py-1">
                        <Select
                          value={row?.stock ?? ""}
                          onValueChange={(v) => setRows((p) => ({ ...p, [i.id]: { ...p[i.id], stock: v === "__none__" ? "" : v } }))}
                        >
                          <SelectTrigger className="h-8"><SelectValue placeholder="Não vincular" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">Não vincular</SelectItem>
                            {(stockQ.data ?? []).map((s) => (
                              <SelectItem key={s.id} value={s.id}>{s.name} ({s.unit})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Itens vinculados a um item de estoque geram uma entrada automática.
          </p>
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>Salvar</Button>
      </DialogFooter>
    </DialogContent>
  );
}