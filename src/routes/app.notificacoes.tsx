import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, Check, CheckCheck, Trash2, Filter } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/solicitations";

export const Route = createFileRoute("/app/notificacoes")({
  head: () => ({ meta: [{ title: "Notificações — Solicita" }] }),
  component: NotificacoesPage,
});

interface Notification {
  id: string;
  title: string;
  message: string | null;
  link: string | null;
  type: string | null;
  read_at: string | null;
  created_at: string;
}

const TYPE_LABEL: Record<string, string> = {
  status: "Status",
  pendencia: "Pendência",
  comentario: "Comentário",
  recebimento: "Recebimento",
};

function NotificacoesPage() {
  const auth = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"todas" | "nao_lidas" | "lidas">("todas");
  const [type, setType] = useState<string>("__all__");

  const { data, isLoading } = useQuery({
    queryKey: ["notifications-all", auth.user?.id],
    enabled: !!auth.user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Notification[];
    },
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["notifications-all", auth.user?.id] });
    qc.invalidateQueries({ queryKey: ["notifications", auth.user?.id] });
  };

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
  const markAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Todas marcadas como lidas"); invalidate(); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const items = data ?? [];
  const types = useMemo(
    () => Array.from(new Set(items.map((n) => n.type).filter(Boolean))) as string[],
    [items],
  );
  const filtered = items.filter((n) => {
    if (tab === "nao_lidas" && n.read_at) return false;
    if (tab === "lidas" && !n.read_at) return false;
    if (type !== "__all__" && n.type !== type) return false;
    return true;
  });
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            <h1 className="font-heading text-2xl font-semibold">Notificações</h1>
            {unread > 0 && <Badge variant="destructive">{unread}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Alertas de fluxo, comentários, recebimentos e pendências que exigem sua ação.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={unread === 0 || markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          <CheckCheck className="mr-2 h-4 w-4" /> Marcar todas como lidas
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              <TabsTrigger value="todas">Todas</TabsTrigger>
              <TabsTrigger value="nao_lidas">Não lidas</TabsTrigger>
              <TabsTrigger value="lidas">Lidas</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="ml-auto flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="h-9 w-48">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos os tipos</SelectItem>
                {types.map((t) => (
                  <SelectItem key={t} value={t}>{TYPE_LABEL[t] ?? t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Carregando...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Nada por aqui.</div>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((n) => (
              <li
                key={n.id}
                className={cn(
                  "flex items-start gap-3 px-4 py-3 text-sm",
                  !n.read_at && "bg-primary/5",
                )}
              >
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {n.link ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.read_at) markRead.mutate(n.id);
                          navigate({ to: n.link as never });
                        }}
                        className="text-left font-medium hover:underline"
                      >
                        {n.title}
                      </button>
                    ) : (
                      <span className="font-medium">{n.title}</span>
                    )}
                    {n.type && (
                      <Badge variant="outline" className="text-[10px]">
                        {TYPE_LABEL[n.type] ?? n.type}
                      </Badge>
                    )}
                    {!n.read_at && (
                      <span className="h-2 w-2 rounded-full bg-primary" aria-label="não lida" />
                    )}
                  </div>
                  {n.message && <p className="text-xs text-muted-foreground">{n.message}</p>}
                  <div className="text-[11px] text-muted-foreground">{formatDateTime(n.created_at)}</div>
                </div>
                <div className="flex gap-1">
                  {!n.read_at && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title="Marcar como lida"
                      onClick={() => markRead.mutate(n.id)}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    title="Remover"
                    onClick={() => remove.mutate(n.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}