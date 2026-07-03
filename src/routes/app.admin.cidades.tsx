import { createFileRoute } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CrudPage, StatusBadge } from "@/components/crud/crud-page";
import { useCrudList, useCrudMutations } from "@/lib/api/crud";
import { useCrudForm } from "@/hooks/use-crud-form";

export const Route = createFileRoute("/app/admin/cidades")({
  head: () => ({ meta: [{ title: "Cidades — Solicita" }] }),
  component: CitiesPage,
});

interface City { id: string; name: string; state: string | null; is_active: boolean; created_at: string; }

function CitiesPage() {
  const { data, isLoading } = useCrudList<City>("cities", { orderBy: "name", ascending: true });
  const { create, update, remove } = useCrudMutations("cities");
  const form = useCrudForm({ name: "", state: "", is_active: true });

  const submit = () => {
    const payload = { name: form.values.name.trim(), state: form.values.state || null, is_active: form.values.is_active };
    if (!payload.name) return;
    if (form.editingId) update.mutate({ id: form.editingId, values: payload }, { onSuccess: () => form.setOpen(false) });
    else create.mutate(payload, { onSuccess: () => form.setOpen(false) });
  };

  return (
    <CrudPage
      title="Cidades"
      description="Cidades usadas em endereços e destinos de entrega."
      icon={MapPin}
      data={data}
      isLoading={isLoading}
      searchFields={["name", "state"]}
      columns={[
        { key: "name", label: "Nome", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "state", label: "UF", render: (r) => r.state || "—" },
        { key: "is_active", label: "Status", render: (r) => <StatusBadge active={r.is_active} /> },
      ]}
      onCreate={form.openCreate}
      onEdit={form.openEdit}
      onDelete={(r) => remove.mutateAsync(r.id)}
      formOpen={form.open}
      setFormOpen={form.setOpen}
      formTitle={form.editingId ? "Editar cidade" : "Nova cidade"}
      formSubmit={submit}
      formSubmitting={create.isPending || update.isPending}
    >
      <div className="space-y-2">
        <Label htmlFor="name">Nome</Label>
        <Input id="name" required value={form.values.name} onChange={(e) => form.set("name", e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="state">UF</Label>
        <Input id="state" maxLength={2} value={form.values.state} onChange={(e) => form.set("state", e.target.value.toUpperCase())} />
      </div>
      <div className="flex items-center gap-3">
        <Switch id="active" checked={form.values.is_active} onCheckedChange={(v) => form.set("is_active", v)} />
        <Label htmlFor="active">Ativa</Label>
      </div>
    </CrudPage>
  );
}