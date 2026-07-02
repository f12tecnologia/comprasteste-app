import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Loader2, Save, KeyRound, Bell, UserCog, Trash2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, ROLE_LABELS, type AppRole } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/solicitations";

export const Route = createFileRoute("/app/perfil")({
  head: () => ({ meta: [{ title: "Perfil — Solicita" }] }),
  component: PerfilPage,
});

function PerfilPage() {
  const auth = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const profileQuery = useQuery({
    queryKey: ["profile", auth.user?.id],
    enabled: !!auth.user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", auth.user!.id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [signedAvatar, setSignedAvatar] = useState<string | null>(null);

  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    if (profileQuery.data) {
      setFullName(profileQuery.data.full_name ?? "");
      setAvatarUrl(profileQuery.data.avatar_url ?? null);
      setNotifEnabled(profileQuery.data.notifications_enabled ?? true);
    }
  }, [profileQuery.data]);

  useEffect(() => {
    let cancelled = false;
    async function sign() {
      if (!avatarUrl) {
        setSignedAvatar(null);
        return;
      }
      const { data } = await supabase.storage
        .from("avatars")
        .createSignedUrl(avatarUrl, 3600);
      if (!cancelled) setSignedAvatar(data?.signedUrl ?? null);
    }
    sign();
    return () => {
      cancelled = true;
    };
  }, [avatarUrl]);

  async function save() {
    if (!auth.user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, notifications_enabled: notifEnabled })
      .eq("id", auth.user.id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Perfil atualizado");
    qc.invalidateQueries({ queryKey: ["profile"] });
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !auth.user) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Imagem maior que 2MB");
      return;
    }
    setUploading(true);
    const ext = file.name.split(".").pop() ?? "png";
    const path = `${auth.user.id}/avatar-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      setUploading(false);
      toast.error(upErr.message);
      return;
    }
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: path })
      .eq("id", auth.user.id);
    setUploading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setAvatarUrl(path);
    toast.success("Foto atualizada");
    qc.invalidateQueries({ queryKey: ["profile"] });
  }

  async function changePassword() {
    if (password.length < 6) {
      toast.error("Senha precisa ter ao menos 6 caracteres");
      return;
    }
    if (password !== password2) {
      toast.error("Senhas não coincidem");
      return;
    }
    setChangingPwd(true);
    const { error } = await supabase.auth.updateUser({ password });
    setChangingPwd(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPassword("");
    setPassword2("");
    toast.success("Senha alterada");
  }

  const initials = (fullName || auth.user?.email || "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Meu perfil</h1>
        <p className="text-sm text-muted-foreground">Atualize seus dados pessoais e preferências.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dados pessoais</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar className="h-20 w-20">
              {signedAvatar ? <AvatarImage src={signedAvatar} alt={fullName} /> : null}
              <AvatarFallback className="bg-primary text-primary-foreground text-lg">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUpload}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="mr-2 h-4 w-4" />
                )}
                Trocar foto
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">PNG ou JPG, até 2MB.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Nome completo</Label>
              <Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" value={auth.user?.email ?? ""} disabled />
            </div>
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="flex items-start gap-3">
              <Bell className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Notificações no sistema</p>
                <p className="text-xs text-muted-foreground">
                  Receba alertas de mudanças de status, pendências e comentários.
                </p>
              </div>
            </div>
            <Switch checked={notifEnabled} onCheckedChange={setNotifEnabled} />
          </div>

          <div className="flex justify-end">
            <Button onClick={save} disabled={saving}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Salvar alterações
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Alterar senha</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pwd">Nova senha</Label>
              <Input
                id="pwd"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pwd2">Confirmar senha</Label>
              <Input
                id="pwd2"
                type="password"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={changePassword} disabled={changingPwd || !password}>
              {changingPwd ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="mr-2 h-4 w-4" />
              )}
              Atualizar senha
            </Button>
          </div>
        </CardContent>
      </Card>

      <DelegationsSection />
    </div>
  );
}

const DELEGABLE_ROLES: AppRole[] = [
  "gerente",
  "compras",
  "gerente_compras",
  "financeiro",
  "estoque",
];

interface DelegationRow {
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

interface ProfileLite {
  id: string;
  full_name: string | null;
  email: string | null;
}

function DelegationsSection() {
  const auth = useAuth();
  const qc = useQueryClient();
  const myRoles = auth.roles.filter((r) => DELEGABLE_ROLES.includes(r));

  const [delegateId, setDelegateId] = useState<string>("");
  const [role, setRole] = useState<AppRole | "">("");
  const [startsAt, setStartsAt] = useState<string>(() => new Date().toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 16);
  });
  const [note, setNote] = useState("");

  const listQ = useQuery({
    queryKey: ["delegations", auth.user?.id],
    enabled: !!auth.user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("approval_delegations")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as DelegationRow[];
    },
  });

  const peopleQ = useQuery({
    queryKey: ["profiles-lite"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .order("full_name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ProfileLite[];
    },
  });

  const nameOf = (id: string) => {
    const p = peopleQ.data?.find((x) => x.id === id);
    return p?.full_name || p?.email || id.slice(0, 8);
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!auth.user) throw new Error("Sem usuário");
      if (!delegateId) throw new Error("Selecione o delegado");
      if (!role) throw new Error("Selecione o papel");
      if (delegateId === auth.user.id) throw new Error("Delegado deve ser outra pessoa");
      const { error } = await supabase.from("approval_delegations").insert({
        delegator_id: auth.user.id,
        delegate_id: delegateId,
        role: role as AppRole,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(endsAt).toISOString(),
        note: note.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Delegação criada");
      setDelegateId("");
      setRole("");
      setNote("");
      qc.invalidateQueries({ queryKey: ["delegations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleActive = useMutation({
    mutationFn: async (d: DelegationRow) => {
      const { error } = await supabase
        .from("approval_delegations")
        .update({ active: !d.active })
        .eq("id", d.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["delegations"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("approval_delegations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Delegação removida");
      qc.invalidateQueries({ queryKey: ["delegations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const now = new Date();
  const isCurrent = (d: DelegationRow) =>
    d.active && new Date(d.starts_at) <= now && new Date(d.ends_at) >= now;

  const mine = (listQ.data ?? []).filter((d) => d.delegator_id === auth.user?.id);
  const received = (listQ.data ?? []).filter((d) => d.delegate_id === auth.user?.id);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCog className="h-4 w-4" /> Delegação de aprovações
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm text-muted-foreground">
          Delegue temporariamente um dos seus papéis de aprovação a outro usuário — útil para
          férias ou ausências. Durante o período, o delegado passa a poder aprovar em seu lugar.
        </p>

        {myRoles.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
            Você não possui papéis delegáveis (gerente, compras, gerente de compras, financeiro,
            estoque).
          </div>
        ) : (
          <div className="space-y-3 rounded-md border border-border p-4">
            <div className="text-sm font-medium">Nova delegação</div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Delegado</Label>
                <Select value={delegateId} onValueChange={setDelegateId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione uma pessoa" />
                  </SelectTrigger>
                  <SelectContent>
                    {(peopleQ.data ?? [])
                      .filter((p) => p.id !== auth.user?.id)
                      .map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.full_name || p.email || p.id.slice(0, 8)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Papel a delegar</Label>
                <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um papel" />
                  </SelectTrigger>
                  <SelectContent>
                    {myRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Início</Label>
                <Input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Fim</Label>
                <Input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label>Observação (opcional)</Label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ex.: férias 10-17/07"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => create.mutate()} disabled={create.isPending}>
                <Plus className="mr-2 h-4 w-4" /> Criar delegação
              </Button>
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 text-sm font-medium">Minhas delegações</div>
          {mine.length === 0 ? (
            <p className="text-sm text-muted-foreground">Você ainda não delegou nenhum papel.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {mine.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                  <Badge variant="secondary">{ROLE_LABELS[d.role]}</Badge>
                  <span>→ {nameOf(d.delegate_id)}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(d.starts_at)} — {formatDateTime(d.ends_at)}
                  </span>
                  {isCurrent(d) ? (
                    <Badge className="border-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Vigente
                    </Badge>
                  ) : d.active ? (
                    <Badge variant="outline">Programada / expirada</Badge>
                  ) : (
                    <Badge variant="outline">Inativa</Badge>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    <Switch
                      checked={d.active}
                      onCheckedChange={() => toggleActive.mutate(d)}
                      aria-label="Ativa"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => remove.mutate(d.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 text-sm font-medium">Recebidas por você</div>
          {received.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma delegação recebida.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {received.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                  <Badge variant="secondary">{ROLE_LABELS[d.role]}</Badge>
                  <span>de {nameOf(d.delegator_id)}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(d.starts_at)} — {formatDateTime(d.ends_at)}
                  </span>
                  {isCurrent(d) ? (
                    <Badge className="border-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Vigente
                    </Badge>
                  ) : (
                    <Badge variant="outline">Fora do período</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}