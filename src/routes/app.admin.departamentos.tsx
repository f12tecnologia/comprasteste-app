import { createFileRoute } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { CrudPage, StatusBadge } from "@/components/crud/crud-page";
import { useCrudList, useCrudMutations } from "@/lib/api/crud";
import { useCrudForm } from "@/hooks/use-crud-form";

export const Route = createFileRoute("/app/admin/departamentos")({
  head: () => ({ meta: [{ title: "Departamentos — Solicita" }] }),
  component: DepartmentsPage,
});

interface Department {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

function DepartmentsPage() {
  const { data, isLoading } = useCrudList<Department>("departments", { orderBy: "name", ascending: true });
  const { create, update, remove } = useCrudMutations("departments");
  const form = useCrudForm({ name: "", description: "", is_active: true });

  const submit = () => {
    const payload = {
      name: form.values.name.trim(),
      description: form.values.description || null,
      is_active: form.values.is_active,
    };
    if (!payload.name) return;
    if (form.editingId) update.mutate({ id: form.editingId, values: payload }, { onSuccess: () => form.setOpen(false) });
    else create.mutate(payload, { onSuccess: () => form.setOpen(false) });
  };

  return (
    <CrudPage
      title="Departamentos"
      description="Setores da empresa que originam as solicitações."
      icon={Building2}
      data={data}
      isLoading={isLoading}
      searchFields={["name"]}
      columns={[
        { key: "name", label: "Nome", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "description", label: "Descrição", render: (r) => r.description || "—" },
        { key: "is_active", label: "Status", render: (r) => <StatusBadge active={r.is_active} /> },
      ]}
      onCreate={form.openCreate}
      onEdit={form.openEdit}
      onDelete={(r) => remove.mutateAsync(r.id)}
      formOpen={form.open}
      setFormOpen={form.setOpen}
      formTitle={form.editingId ? "Editar departamento" : "Novo departamento"}
      formSubmit={submit}
      formSubmitting={create.isPending || update.isPending}
    >
      <div className="space-y-2">
        <Label htmlFor="name">Nome</Label>
        <Input id="name" required value={form.values.name} onChange={(e) => form.set("name", e.target.value)} />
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