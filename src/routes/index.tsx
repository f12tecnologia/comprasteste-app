import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, ClipboardList, LineChart, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (isAuthenticated) return <Navigate to="/app" />;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <ClipboardList className="h-4 w-4" />
            </div>
            <span className="font-heading text-lg font-semibold">Solicita</span>
          </div>
          <Link to="/auth">
            <Button size="sm">Entrar</Button>
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-6 py-20 md:py-28">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Gestão de compras corporativas
            </span>
            <h1 className="mt-6 font-heading text-5xl font-bold tracking-tight md:text-6xl">
              Aprovações de compras <span className="text-primary">rápidas</span>,{" "}
              <span className="text-primary">rastreáveis</span> e sob controle.
            </h1>
            <p className="mt-6 text-lg text-muted-foreground">
              Solicitações, cotações com múltiplos fornecedores, comprovantes e liberação
              de pagamento em um fluxo único. Auditoria completa, permissões por perfil
              e relatórios prontos para o financeiro.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/auth">
                <Button size="lg" className="gap-2">
                  Começar agora <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="border-t border-border bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-6 py-16 md:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border border-border bg-background p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-heading text-lg font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-heading text-3xl font-bold">Como funciona</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-6">
            {STEPS.map((s, i) => (
              <div key={s} className="rounded-lg border border-border bg-card p-4">
                <div className="text-xs font-medium text-muted-foreground">Etapa {i + 1}</div>
                <div className="mt-2 text-sm font-medium">{s}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Solicita — Sistema de Controle de Solicitações
      </footer>
    </div>
  );
}

const FEATURES = [
  {
    icon: CheckCircle2,
    title: "Aprovações em cadeia",
    desc: "Fluxo sequencial em múltiplos níveis com regras por categoria e valor.",
  },
  {
    icon: Users,
    title: "Perfis e permissões",
    desc: "Cada usuário pode acumular várias funções; permissões são consolidadas.",
  },
  {
    icon: LineChart,
    title: "Cotações e comparativo",
    desc: "Múltiplos fornecedores, escolha do melhor preço e ordem de compra.",
  },
  {
    icon: ShieldCheck,
    title: "Comprovante e liberação",
    desc: "Anexo do comprovante, liberação financeira e conclusão auditada.",
  },
  {
    icon: ClipboardList,
    title: "Estoque e ferramentas",
    desc: "Inventário interno com empréstimo e devolução de ferramentas.",
  },
  {
    icon: LineChart,
    title: "Dashboards e relatórios",
    desc: "Indicadores por perfil, exportação em Excel e PDF.",
  },
];

const STEPS = [
  "Solicitante cria",
  "Gerente aprova",
  "Compras cota",
  "Gerente de Compras valida",
  "Comprovante anexado",
  "Financeiro libera",
];
