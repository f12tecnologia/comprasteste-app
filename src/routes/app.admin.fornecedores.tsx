import { createFileRoute } from "@tanstack/react-router";
import { Truck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { CrudPage, StatusBadge } from "@/components/crud/crud-page";
import { useCrudList, useCrudMutations } from "@/lib/api/crud";
import { useCrudForm } from "@/hooks/use-crud-form";

export const Route = createFileRoute("/app/admin/fornecedores")({
  head: () => ({ meta: [{ title: "Fornecedores — Solicita" }] }),
  component: SuppliersPage,
});

interface Supplier {
  id: string;
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

function SuppliersPage() {
  const { data, isLoading } = useCrudList<Supplier>("suppliers", { orderBy: "name", ascending: true });
  const { create, update, remove } = useCrudMutations("suppliers");
  const form = useCrudForm({
    name: "",
    document: "",
    email: "",
    phone: "",
    address: "",
    notes: "",
    is_active: true,
  });

  const submit = () => {
    const payload = {
      name: form.values.name.trim(),
      document: form.values.document || null,
      email: form.values.email || null,
      phone: form.values.phone || null,
      address: form.values.address || null,
      notes: form.values.notes || null,
      is_active: form.values.is_active,
    };
    if (!payload.name) return;
    if (form.editingId) update.mutate({ id: form.editingId, values: payload }, { onSuccess: () => form.setOpen(false) });
    else create.mutate(payload, { onSuccess: () => form.setOpen(false) });
  };

  return (
    <CrudPage
      title="Fornecedores"
      description="Cadastro dos fornecedores usados nas cotações."
      icon={Truck}
      data={data}
      isLoading={isLoading}
      searchFields={["name", "document", "email"]}
      columns={[
        { key: "name", label: "Nome", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "document", label: "CNPJ", render: (r) => r.document || "—" },
        { key: "email", label: "E-mail", render: (r) => r.email || "—" },
        { key: "phone", label: "Telefone", render: (r) => r.phone || "—" },
        { key: "is_active", label: "Status", render: (r) => <StatusBadge active={r.is_active} /> },
      ]}
      onCreate={form.openCreate}
      onEdit={form.openEdit}
      onDelete={(r) => remove.mutateAsync(r.id)}
      formOpen={form.open}
      setFormOpen={form.setOpen}
      formTitle={form.editingId ? "Editar fornecedor" : "Novo fornecedor"}
      formSubmit={submit}
      formSubmitting={create.isPending || update.isPending}
    >
      <div className="space-y-2">
        <Label htmlFor="name">Razão social / Nome</Label>
        <Input id="name" required value={form.values.name} onChange={(e) => form.set("name", e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="doc">CNPJ</Label>
          <Input id="doc" value={form.values.document} onChange={(e) => form.set("document", e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Telefone</Label>
          <Input id="phone" value={form.values.phone} onChange={(e) => form.set("phone", e.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" value={form.values.email} onChange={(e) => form.set("email", e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="addr">Endereço</Label>
        <Input id="addr" value={form.values.address} onChange={(e) => form.set("address", e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Observações</Label>
        <Textarea id="notes" value={form.values.notes} onChange={(e) => form.set("notes", e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Switch id="active" checked={form.values.is_active} onCheckedChange={(v) => form.set("is_active", v)} />
        <Label htmlFor="active">Ativo</Label>
      </div>
    </CrudPage>
  );
}