import { createFileRoute } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CrudPage, StatusBadge } from "@/components/crud/crud-page";
import { useCrudList, useCrudMutations } from "@/lib/api/crud";
import { useCrudForm } from "@/hooks/use-crud-form";

export const Route = createFileRoute("/app/admin/empresas")({
  head: () => ({ meta: [{ title: "Empresas — Solicita" }] }),
  component: CompaniesPage,
});

interface Company { id: string; name: string; document: string | null; address: string | null; is_active: boolean; created_at: string; }

function CompaniesPage() {
  const { data, isLoading } = useCrudList<Company>("companies", { orderBy: "name", ascending: true });
  const { create, update, remove } = useCrudMutations("companies");
  const form = useCrudForm({ name: "", document: "", address: "", is_active: true });

  const submit = () => {
    const payload = {
      name: form.values.name.trim(),
      document: form.values.document || null,
      address: form.values.address || null,
      is_active: form.values.is_active,
    };
    if (!payload.name) return;
    if (form.editingId) update.mutate({ id: form.editingId, values: payload }, { onSuccess: () => form.setOpen(false) });
    else create.mutate(payload, { onSuccess: () => form.setOpen(false) });
  };

  return (
    <CrudPage
      title="Empresas"
      description="Empresas do grupo envolvidas nas compras."
      icon={Building2}
      data={data}
      isLoading={isLoading}
      searchFields={["name", "document"]}
      columns={[
        { key: "name", label: "Nome", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "document", label: "CNPJ", render: (r) => r.document || "—" },
        { key: "address", label: "Endereço", render: (r) => r.address || "—" },
        { key: "is_active", label: "Status", render: (r) => <StatusBadge active={r.is_active} /> },
      ]}
      onCreate={form.openCreate}
      onEdit={form.openEdit}
      onDelete={(r) => remove.mutateAsync(r.id)}
      formOpen={form.open}
      setFormOpen={form.setOpen}
      formTitle={form.editingId ? "Editar empresa" : "Nova empresa"}
      formSubmit={submit}
      formSubmitting={create.isPending || update.isPending}
    >
      <div className="space-y-2">
        <Label htmlFor="name">Razão social / Nome</Label>
        <Input id="name" required value={form.values.name} onChange={(e) => form.set("name", e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="doc">CNPJ</Label>
        <Input id="doc" value={form.values.document} onChange={(e) => form.set("document", e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="addr">Endereço</Label>
        <Input id="addr" value={form.values.address} onChange={(e) => form.set("address", e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Switch id="active" checked={form.values.is_active} onCheckedChange={(v) => form.set("is_active", v)} />
        <Label htmlFor="active">Ativa</Label>
      </div>
    </CrudPage>
  );
}