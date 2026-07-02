import { createFileRoute } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CrudPage, StatusBadge } from "@/components/crud/crud-page";
import { useCrudList, useCrudMutations } from "@/lib/api/crud";
import { useCrudForm } from "@/hooks/use-crud-form";

export const Route = createFileRoute("/app/admin/itens")({
  head: () => ({ meta: [{ title: "Itens — Solicita" }] }),
  component: ItemsPage,
});

interface Item {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  unit: string;
  category_id: string | null;
  is_active: boolean;
  created_at: string;
}
interface Category { id: string; name: string; is_active: boolean; }

const UNITS = ["UN", "PC", "CX", "KG", "L", "M", "M²", "M³", "PAR", "PCT", "SC"];

function ItemsPage() {
  const { data, isLoading } = useCrudList<Item>("items", { orderBy: "name", ascending: true });
  const { data: categories } = useCrudList<Category>("categories", { orderBy: "name", ascending: true });
  const { create, update, remove } = useCrudMutations("items");
  const form = useCrudForm({
    code: "",
    name: "",
    description: "",
    unit: "UN",
    category_id: "",
    is_active: true,
  });

  const submit = () => {
    const payload = {
      code: form.values.code || null,
      name: form.values.name.trim(),
      description: form.values.description || null,
      unit: form.values.unit,
      category_id: form.values.category_id || null,
      is_active: form.values.is_active,
    };
    if (!payload.name) return;
    if (form.editingId) update.mutate({ id: form.editingId, values: payload }, { onSuccess: () => form.setOpen(false) });
    else create.mutate(payload, { onSuccess: () => form.setOpen(false) });
  };

  const categoryName = (id: string | null) =>
    id ? (categories ?? []).find((c) => c.id === id)?.name || "—" : "—";

  return (
    <CrudPage
      title="Itens"
      description="Catálogo de itens disponíveis para solicitação."
      icon={Package}
      data={data}
      isLoading={isLoading}
      searchFields={["name", "code"]}
      columns={[
        { key: "code", label: "Código", render: (r) => r.code || "—" },
        { key: "name", label: "Nome", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "unit", label: "Unid.", className: "w-20" },
        { key: "category_id", label: "Categoria", render: (r) => categoryName(r.category_id) },
        { key: "is_active", label: "Status", render: (r) => <StatusBadge active={r.is_active} /> },
      ]}
      onCreate={form.openCreate}
      onEdit={form.openEdit}
      onDelete={(r) => remove.mutateAsync(r.id)}
      formOpen={form.open}
      setFormOpen={form.setOpen}
      formTitle={form.editingId ? "Editar item" : "Novo item"}
      formSubmit={submit}
      formSubmitting={create.isPending || update.isPending}
    >
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-1 space-y-2">
          <Label htmlFor="code">Código</Label>
          <Input id="code" value={form.values.code} onChange={(e) => form.set("code", e.target.value)} />
        </div>
        <div className="col-span-2 space-y-2">
          <Label htmlFor="name">Nome</Label>
          <Input id="name" required value={form.values.name} onChange={(e) => form.set("name", e.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Unidade</Label>
          <Select value={form.values.unit} onValueChange={(v) => form.set("unit", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Categoria</Label>
          <Select
            value={form.values.category_id || "__none"}
            onValueChange={(v) => form.set("category_id", v === "__none" ? "" : v)}
          >
            <SelectTrigger><SelectValue placeholder="Sem categoria" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">Sem categoria</SelectItem>
              {(categories ?? []).filter((c) => c.is_active).map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="desc">Descrição</Label>
        <Textarea id="desc" value={form.values.description} onChange={(e) => form.set("description", e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Switch id="active" checked={form.values.is_active} onCheckedChange={(v) => form.set("is_active", v)} />
        <Label htmlFor="active">Ativo</Label>
      </div>
    </CrudPage>
  );
}