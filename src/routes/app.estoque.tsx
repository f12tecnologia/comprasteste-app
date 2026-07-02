import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Boxes, Plus, ArrowDown, ArrowUp, Wrench, RotateCcw, Search, Loader2, AlertTriangle } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/app/estoque")({
  head: () => ({ meta: [{ title: "Estoque & Ferramentas — Solicita" }] }),
  component: EstoquePage,
});

interface StockItem {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  quantity: number;
  min_quantity: number;
  location: string | null;
  is_tool: boolean;
  is_active: boolean;
  notes: string | null;
  category_id: string | null;
  created_at: string;
}
interface Category { id: string; name: string; is_active: boolean; }
interface Profile { id: string; full_name: string | null; email: string; is_active: boolean; }
interface Movement {
  id: string;
  stock_item_id: string;
  type: "entrada" | "saida" | "ajuste" | "emprestimo" | "devolucao";
  quantity: number;
  notes: string | null;
  created_at: string;
  actor_id: string | null;
}
interface ToolLoan {
  id: string;
  stock_item_id: string;
  borrower_id: string;
  quantity: number;
  borrowed_at: string;
  due_at: string | null;
  returned_at: string | null;
  status: "ativo" | "devolvido" | "atrasado";
  notes: string | null;
}

const MOV_LABEL: Record<Movement["type"], string> = {
  entrada: "Entrada", saida: "Saída", ajuste: "Ajuste", emprestimo: "Empréstimo", devolucao: "Devolução",
};
const MOV_TONE: Record<Movement["type"], string> = {
  entrada: "bg-success/15 text-success",
  saida: "bg-destructive/15 text-destructive",
  ajuste: "bg-warning/15 text-warning",
  emprestimo: "bg-primary/15 text-primary",
  devolucao: "bg-muted text-foreground",
};

function fmt(n: number) { return Number(n).toLocaleString("pt-BR"); }
function fmtDate(d: string | null) { return d ? new Date(d).toLocaleString("pt-BR") : "—"; }

function EstoquePage() {
  const auth = useAuth();
  const canManage = auth.hasRole("admin") || auth.hasRole("estoque");

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Boxes className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-heading text-2xl font-bold">Estoque & Ferramentas</h1>
          <p className="text-sm text-muted-foreground">
            Inventário interno, movimentações e controle de empréstimos.
          </p>
        </div>
      </div>

      <Tabs defaultValue="itens">
        <TabsList>
          <TabsTrigger value="itens">Itens</TabsTrigger>
          <TabsTrigger value="movimentacoes">Movimentações</TabsTrigger>
          <TabsTrigger value="emprestimos">Empréstimos</TabsTrigger>
        </TabsList>

        <TabsContent value="itens" className="mt-4">
          <ItemsTab canManage={canManage} />
        </TabsContent>
        <TabsContent value="movimentacoes" className="mt-4">
          <MovementsTab />
        </TabsContent>
        <TabsContent value="emprestimos" className="mt-4">
          <LoansTab canManage={canManage} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ============ ITEMS TAB ============
function ItemsTab({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StockItem | null>(null);
  const [movDialog, setMovDialog] = useState<{ item: StockItem; type: Movement["type"] } | null>(null);
  const [loanDialog, setLoanDialog] = useState<StockItem | null>(null);

  const { data: items, isLoading } = useQuery({
    queryKey: ["stock_items"],
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_items").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as StockItem[];
    },
  });
  const { data: categories } = useQuery({
    queryKey: ["categories", "active"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id,name,is_active").order("name");
      if (error) throw error;
      return (data ?? []) as Category[];
    },
  });

  const rows = (items ?? []).filter((r) =>
    !search || r.name.toLowerCase().includes(search.toLowerCase()) || (r.sku ?? "").toLowerCase().includes(search.toLowerCase()),
  );

  const invalidate = () => qc.invalidateQueries({ queryKey: ["stock_items"] });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar por nome ou SKU..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        {canManage && (
          <Button className="gap-2" onClick={() => { setEditing(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4" /> Novo item
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Local</TableHead>
              <TableHead className="text-right">Qtd</TableHead>
              <TableHead className="text-right">Mínimo</TableHead>
              <TableHead>Tipo</TableHead>
              {canManage && <TableHead className="text-right">Ações</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={7} className="h-24 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></TableCell></TableRow>
            ) : rows.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">Nenhum item cadastrado.</TableCell></TableRow>
            ) : rows.map((r) => {
              const low = r.quantity <= r.min_quantity;
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell>{r.sku || "—"}</TableCell>
                  <TableCell>{r.location || "—"}</TableCell>
                  <TableCell className="text-right font-mono">
                    <span className="inline-flex items-center gap-1">
                      {low && <AlertTriangle className="h-3.5 w-3.5 text-warning" />}
                      {fmt(r.quantity)} {r.unit}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.min_quantity)}</TableCell>
                  <TableCell>
                    {r.is_tool ? <Badge variant="secondary" className="gap-1"><Wrench className="h-3 w-3" /> Ferramenta</Badge> : <Badge variant="outline">Consumível</Badge>}
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" title="Entrada" onClick={() => setMovDialog({ item: r, type: "entrada" })}>
                          <ArrowDown className="h-4 w-4 text-success" />
                        </Button>
                        <Button size="sm" variant="ghost" title="Saída" onClick={() => setMovDialog({ item: r, type: "saida" })}>
                          <ArrowUp className="h-4 w-4 text-destructive" />
                        </Button>
                        {r.is_tool && (
                          <Button size="sm" variant="ghost" title="Emprestar" onClick={() => setLoanDialog(r)}>
                            <Wrench className="h-4 w-4 text-primary" />
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => { setEditing(r); setFormOpen(true); }}>Editar</Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <ItemFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        item={editing}
        categories={categories ?? []}
        onSaved={invalidate}
      />
      <MovementDialog
        payload={movDialog}
        onClose={() => setMovDialog(null)}
        onDone={invalidate}
      />
      <LoanDialog
        item={loanDialog}
        onClose={() => setLoanDialog(null)}
        onDone={() => { invalidate(); qc.invalidateQueries({ queryKey: ["tool_loans"] }); }}
      />
    </div>
  );
}

function ItemFormDialog({
  open, onOpenChange, item, categories, onSaved,
}: {
  open: boolean; onOpenChange: (o: boolean) => void; item: StockItem | null;
  categories: Category[]; onSaved: () => void;
}) {
  const [values, setValues] = useState({
    name: "", sku: "", unit: "un", quantity: 0, min_quantity: 0,
    location: "", is_tool: false, is_active: true, category_id: "", notes: "",
  });

  useMemo(() => {
    setValues({
      name: item?.name ?? "",
      sku: item?.sku ?? "",
      unit: item?.unit ?? "un",
      quantity: item?.quantity ?? 0,
      min_quantity: item?.min_quantity ?? 0,
      location: item?.location ?? "",
      is_tool: item?.is_tool ?? false,
      is_active: item?.is_active ?? true,
      category_id: item?.category_id ?? "",
      notes: item?.notes ?? "",
    });
  }, [item]);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: values.name.trim(),
        sku: values.sku || null,
        unit: values.unit,
        quantity: Number(values.quantity),
        min_quantity: Number(values.min_quantity),
        location: values.location || null,
        is_tool: values.is_tool,
        is_active: values.is_active,
        category_id: values.category_id || null,
        notes: values.notes || null,
      };
      if (!payload.name) throw new Error("Nome obrigatório");
      if (item) {
        const { error } = await supabase.from("stock_items").update(payload).eq("id", item.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("stock_items").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(item ? "Item atualizado" : "Item criado");
      onOpenChange(false);
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? "Editar item" : "Novo item de estoque"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label>Nome</Label>
              <Input required value={values.name} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>SKU</Label>
              <Input value={values.sku} onChange={(e) => setValues((v) => ({ ...v, sku: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Unidade</Label>
              <Input value={values.unit} onChange={(e) => setValues((v) => ({ ...v, unit: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Quantidade</Label>
              <Input type="number" step="0.001" disabled={!!item} value={values.quantity} onChange={(e) => setValues((v) => ({ ...v, quantity: Number(e.target.value) }))} />
              {item && <p className="text-[10px] text-muted-foreground">Use movimentações para alterar</p>}
            </div>
            <div className="space-y-2">
              <Label>Estoque mínimo</Label>
              <Input type="number" step="0.001" value={values.min_quantity} onChange={(e) => setValues((v) => ({ ...v, min_quantity: Number(e.target.value) }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Localização</Label>
              <Input value={values.location} onChange={(e) => setValues((v) => ({ ...v, location: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={values.category_id || "__none"} onValueChange={(v) => setValues((s) => ({ ...s, category_id: v === "__none" ? "" : v }))}>
                <SelectTrigger><SelectValue placeholder="Sem categoria" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Sem categoria</SelectItem>
                  {categories.filter((c) => c.is_active).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Observações</Label>
            <Textarea value={values.notes} onChange={(e) => setValues((v) => ({ ...v, notes: e.target.value }))} />
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Switch checked={values.is_tool} onCheckedChange={(v) => setValues((s) => ({ ...s, is_tool: v }))} />
              <Label>Ferramenta (empréstimo)</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={values.is_active} onCheckedChange={(v) => setValues((s) => ({ ...s, is_active: v }))} />
              <Label>Ativo</Label>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MovementDialog({
  payload, onClose, onDone,
}: { payload: { item: StockItem; type: Movement["type"] } | null; onClose: () => void; onDone: () => void; }) {
  const [qty, setQty] = useState<number>(1);
  const [notes, setNotes] = useState("");

  useMemo(() => { setQty(1); setNotes(""); }, [payload]);

  const mut = useMutation({
    mutationFn: async () => {
      if (!payload) return;
      const { error } = await supabase.rpc("create_stock_movement", {
        _stock_item_id: payload.item.id,
        _type: payload.type,
        _quantity: qty,
        _notes: notes || undefined,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Movimentação registrada"); onClose(); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!payload) return null;
  const { item, type } = payload;
  return (
    <Dialog open={!!payload} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{MOV_LABEL[type]} — {item.name}</DialogTitle>
          <DialogDescription>Estoque atual: {fmt(item.quantity)} {item.unit}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mut.mutate(); }} className="space-y-3">
          <div className="space-y-2">
            <Label>{type === "ajuste" ? "Delta (use negativo para reduzir)" : "Quantidade"}</Label>
            <Input type="number" step="0.001" value={qty} onChange={(e) => setQty(Number(e.target.value))} />
          </div>
          <div className="space-y-2">
            <Label>Observações</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={mut.isPending}>
              {mut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Registrar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LoanDialog({ item, onClose, onDone }: { item: StockItem | null; onClose: () => void; onDone: () => void; }) {
  const [borrowerId, setBorrowerId] = useState("");
  const [qty, setQty] = useState<number>(1);
  const [due, setDue] = useState("");
  const [notes, setNotes] = useState("");

  const { data: profiles } = useQuery({
    queryKey: ["profiles", "active"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id,full_name,email,is_active").eq("is_active", true).order("full_name");
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });

  useMemo(() => { setBorrowerId(""); setQty(1); setDue(""); setNotes(""); }, [item]);

  const mut = useMutation({
    mutationFn: async () => {
      if (!item) return;
      if (!borrowerId) throw new Error("Selecione o colaborador");
      if (!due) throw new Error("Informe a data de devolução prevista");
      const { error } = await supabase.rpc("create_tool_loan", {
        _stock_item_id: item.id,
        _borrower_id: borrowerId,
        _quantity: qty,
        _due_at: new Date(due).toISOString(),
        _notes: notes || undefined,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Empréstimo registrado"); onClose(); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!item) return null;
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Emprestar — {item.name}</DialogTitle>
          <DialogDescription>Disponível: {fmt(item.quantity)} {item.unit}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mut.mutate(); }} className="space-y-3">
          <div className="space-y-2">
            <Label>Colaborador</Label>
            <Select value={borrowerId} onValueChange={setBorrowerId}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {(profiles ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Quantidade</Label>
              <Input type="number" step="0.001" min={0.001} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
            </div>
            <div className="space-y-2">
              <Label>Devolver até *</Label>
              <Input type="datetime-local" required value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Observações</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={mut.isPending}>
              {mut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Registrar empréstimo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============ MOVEMENTS TAB ============
function MovementsTab() {
  const { data: movements, isLoading } = useQuery({
    queryKey: ["stock_movements"],
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_movements").select("*").order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as Movement[];
    },
  });
  const { data: items } = useQuery({
    queryKey: ["stock_items", "map"],
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_items").select("id,name,unit");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; unit: string }[];
    },
  });
  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);

  return (
    <Card>
      <CardHeader><CardTitle>Últimas movimentações</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Item</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="text-right">Qtd</TableHead>
              <TableHead>Observações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="h-20 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></TableCell></TableRow>
            ) : (movements ?? []).length === 0 ? (
              <TableRow><TableCell colSpan={5} className="h-20 text-center text-sm text-muted-foreground">Nenhuma movimentação.</TableCell></TableRow>
            ) : (movements ?? []).map((m) => {
              const it = itemMap.get(m.stock_item_id);
              return (
                <TableRow key={m.id}>
                  <TableCell className="text-sm text-muted-foreground">{fmtDate(m.created_at)}</TableCell>
                  <TableCell className="font-medium">{it?.name ?? "—"}</TableCell>
                  <TableCell><Badge className={MOV_TONE[m.type] + " border-transparent"}>{MOV_LABEL[m.type]}</Badge></TableCell>
                  <TableCell className="text-right font-mono">{fmt(m.quantity)} {it?.unit ?? ""}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{m.notes || "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// ============ LOANS TAB ============
function LoansTab({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"ativos" | "todos">("ativos");

  const { data: loans, isLoading } = useQuery({
    queryKey: ["tool_loans", filter],
    queryFn: async () => {
      let q = supabase.from("tool_loans").select("*").order("created_at", { ascending: false });
      if (filter === "ativos") q = q.neq("status", "devolvido");
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as ToolLoan[];
    },
  });
  const { data: items } = useQuery({
    queryKey: ["stock_items", "map"],
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_items").select("id,name,unit");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; unit: string }[];
    },
  });
  const { data: profiles } = useQuery({
    queryKey: ["profiles", "map"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id,full_name,email");
      if (error) throw error;
      return (data ?? []) as { id: string; full_name: string | null; email: string }[];
    },
  });
  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const profileMap = useMemo(() => new Map((profiles ?? []).map((p) => [p.id, p])), [profiles]);

  const returnLoan = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("return_tool_loan", { _loan_id: id, _notes: undefined });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Devolução registrada");
      qc.invalidateQueries({ queryKey: ["tool_loans"] });
      qc.invalidateQueries({ queryKey: ["stock_items"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>Empréstimos</CardTitle>
        <Select value={filter} onValueChange={(v: "ativos" | "todos") => setFilter(v)}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="todos">Todos</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ferramenta</TableHead>
              <TableHead>Colaborador</TableHead>
              <TableHead className="text-right">Qtd</TableHead>
              <TableHead>Emprestado</TableHead>
              <TableHead>Prazo</TableHead>
              <TableHead>Status</TableHead>
              {canManage && <TableHead className="text-right">Ações</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={7} className="h-20 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></TableCell></TableRow>
            ) : (loans ?? []).length === 0 ? (
              <TableRow><TableCell colSpan={7} className="h-20 text-center text-sm text-muted-foreground">Nenhum empréstimo.</TableCell></TableRow>
            ) : (loans ?? []).map((l) => {
              const it = itemMap.get(l.stock_item_id);
              const p = profileMap.get(l.borrower_id);
              const overdue = l.status !== "devolvido" && l.due_at && new Date(l.due_at) < new Date();
              return (
                <TableRow key={l.id}>
                  <TableCell className="font-medium">{it?.name ?? "—"}</TableCell>
                  <TableCell>{p?.full_name || p?.email || "—"}</TableCell>
                  <TableCell className="text-right font-mono">{fmt(l.quantity)} {it?.unit ?? ""}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{fmtDate(l.borrowed_at)}</TableCell>
                  <TableCell className={"text-sm " + (overdue ? "text-destructive font-medium" : "text-muted-foreground")}>{fmtDate(l.due_at)}</TableCell>
                  <TableCell>
                    {l.status === "devolvido" ? (
                      <Badge variant="secondary">Devolvido</Badge>
                    ) : overdue ? (
                      <Badge className="bg-destructive/15 text-destructive border-transparent">Atrasado</Badge>
                    ) : (
                      <Badge className="bg-primary/15 text-primary border-transparent">Ativo</Badge>
                    )}
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      {l.status !== "devolvido" && (
                        <Button size="sm" variant="outline" className="gap-1" disabled={returnLoan.isPending} onClick={() => returnLoan.mutate(l.id)}>
                          <RotateCcw className="h-3.5 w-3.5" /> Devolver
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}