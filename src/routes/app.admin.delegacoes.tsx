import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
import { supabase } from "@/integrations/supabase/client";
import { ROLE_LABELS, type AppRole } from "@/lib/auth-context";
import { formatDateTime } from "@/lib/solicitations";

export const Route = createFileRoute("/app/admin/delegacoes")({
  head: () => ({ meta: [{ title: "Delegações — Solicita" }] }),
  component: DelegationsPage,
});

interface Delegation {
  id: string;
  delegator_id: string;
  delegate_id: string;
  role: AppRole;
  starts_at: string;
  ends_at: string;
  active: boolean;
  note: string | null;
  created_at: string;
}

interface Profile { id: string; full_name: string | null; email: string | null }

const DELEGATABLE_ROLES: AppRole[] = ["gerente", "compras", "gerente_compras", "financeiro"];

function DelegationsPage() {
  const { data, isLoading } = useCrudList<Delegation>("approval_delegations");
  const { create, update, remove } = useCrudMutations("approval_delegations");
  const { data: profiles } = useQuery({
    queryKey: ["profiles-picker"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id,full_name,email").order("full_name");
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });

  const profileName = (id: string) => {
    const p = profiles?.find((x) => x.id === id);
    return p?.full_name || p?.email || id.slice(0, 8);
  };

  const now = new Date();
  const inWeek = new Date(Date.now() + 7 * 86400000);
  const form = useCrudForm({
    delegator_id: "",
    delegate_id: "",
    role: "gerente" as AppRole,
    starts_at: now.toISOString().slice(0, 16),
    ends_at: inWeek.toISOString().slice(0, 16),
    active: true,
    note: "",
  });

  const submit = () => {
    const v = form.values;
    if (!v.delegator_id || !v.delegate_id) return;
    const payload = {
      delegator_id: v.delegator_id,
      delegate_id: v.delegate_id,
      role: v.role,
      starts_at: new Date(v.starts_at).toISOString(),
      ends_at: new Date(v.ends_at).toISOString(),
      active: v.active,
      note: v.note || null,
    };
    if (form.editingId) update.mutate({ id: form.editingId, values: payload }, { onSuccess: () => form.setOpen(false) });
    else create.mutate(payload, { onSuccess: () => form.setOpen(false) });
  };

  return (
    <CrudPage
      title="Delegações de Aprovação"
      description="Permita que outra pessoa aprove no seu lugar em um período determinado."
      icon={Users}
      data={data}
      isLoading={isLoading}
      columns={[
        { key: "delegator_id", label: "De", render: (r) => <span className="font-medium">{profileName(r.delegator_id)}</span> },
        { key: "delegate_id", label: "Para", render: (r) => profileName(r.delegate_id) },
        { key: "role", label: "Papel", render: (r) => ROLE_LABELS[r.role as AppRole] ?? r.role },
        { key: "starts_at", label: "Início", render: (r) => formatDateTime(r.starts_at) },
        { key: "ends_at", label: "Fim", render: (r) => formatDateTime(r.ends_at) },
        { key: "active", label: "Ativa", render: (r) => <StatusBadge active={r.active} /> },
      ]}
      onCreate={form.openCreate}
      onEdit={(r) => {
        form.openEdit({
          ...r,
          starts_at: r.starts_at ? new Date(r.starts_at).toISOString().slice(0, 16) : "",
          ends_at: r.ends_at ? new Date(r.ends_at).toISOString().slice(0, 16) : "",
          note: r.note ?? "",
        });
      }}
      onDelete={(r) => remove.mutateAsync(r.id)}
      formOpen={form.open}
      setFormOpen={form.setOpen}
      formTitle={form.editingId ? "Editar delegação" : "Nova delegação"}
      formSubmit={submit}
      formSubmitting={create.isPending || update.isPending}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Delegador</Label>
          <Select value={form.values.delegator_id} onValueChange={(v) => form.set("delegator_id", v)}>
            <SelectTrigger><SelectValue placeholder="Quem delega" /></SelectTrigger>
            <SelectContent>
              {(profiles ?? []).map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Delegado</Label>
          <Select value={form.values.delegate_id} onValueChange={(v) => form.set("delegate_id", v)}>
            <SelectTrigger><SelectValue placeholder="Recebe a delegação" /></SelectTrigger>
            <SelectContent>
              {(profiles ?? []).map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label>Papel delegado</Label>
        <Select value={form.values.role} onValueChange={(v) => form.set("role", v as AppRole)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {DELEGATABLE_ROLES.map((r) => (
              <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="starts_at">Início</Label>
          <Input id="starts_at" type="datetime-local" value={form.values.starts_at} onChange={(e) => form.set("starts_at", e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ends_at">Fim</Label>
          <Input id="ends_at" type="datetime-local" value={form.values.ends_at} onChange={(e) => form.set("ends_at", e.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="note">Observação</Label>
        <Textarea id="note" value={form.values.note} onChange={(e) => form.set("note", e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Switch id="active" checked={form.values.active} onCheckedChange={(v) => form.set("active", v)} />
        <Label htmlFor="active">Ativa</Label>
      </div>
    </CrudPage>
  );
}