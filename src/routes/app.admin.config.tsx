import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/app/admin/config")({
  head: () => ({ meta: [{ title: "Configurações — Solicita" }] }),
  component: ConfigPage,
});

function ConfigPage() {
  const auth = useAuth();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["app_settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("*").maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [companyName, setCompanyName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [currency, setCurrency] = useState("BRL");
  const [days, setDays] = useState(5);
  const [footer, setFooter] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (q.data) {
      setCompanyName(q.data.company_name ?? "");
      setLogoUrl(q.data.logo_url ?? "");
      setCurrency(q.data.currency ?? "BRL");
      setDays(q.data.approval_deadline_days ?? 5);
      setFooter(q.data.print_footer ?? "");
    }
  }, [q.data]);

  async function save() {
    setSaving(true);
    const payload = {
      company_name: companyName,
      logo_url: logoUrl || null,
      currency,
      approval_deadline_days: days,
      print_footer: footer || null,
      updated_by: auth.user?.id ?? null,
    };
    const { error } = await supabase.from("app_settings").update(payload).eq("id", true);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Configurações salvas");
    qc.invalidateQueries({ queryKey: ["app_settings"] });
  }

  if (!auth.hasRole("admin")) {
    return (
      <Card className="p-10 text-center text-sm text-muted-foreground">
        Somente administradores podem acessar as configurações.
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Configurações</h1>
        <p className="text-sm text-muted-foreground">Ajustes globais do sistema.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Empresa</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Nome da empresa</Label>
              <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>URL do logotipo</Label>
              <Input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." />
            </div>
            <div className="space-y-2">
              <Label>Moeda padrão</Label>
              <Input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={3} />
            </div>
            <div className="space-y-2">
              <Label>Prazo padrão de aprovação (dias)</Label>
              <Input
                type="number"
                min={1}
                max={90}
                value={days}
                onChange={(e) => setDays(Number(e.target.value) || 1)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Texto do rodapé (impressão)</Label>
            <Textarea rows={3} value={footer} onChange={(e) => setFooter(e.target.value)} />
          </div>
          <div className="flex justify-end">
            <Button onClick={save} disabled={saving || q.isLoading}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Salvar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
