import { useMemo, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import {
  ClipboardList,
  LayoutDashboard,
  FileText,
  CheckSquare,
  ShoppingCart,
  Wallet,
  Boxes,
  Settings,
  Menu,
  LogOut,
  ChevronDown,
  Building2,
  Tag,
  MapPin,
  Truck,
  Package,
  Users as UsersIcon,
  BarChart3,
  User as UserIcon,
  Bell,
  Home,
  FileSpreadsheet,
  PackageCheck,
  ArrowLeftRight,
  Wrench,
  UserCog,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth, ROLE_LABELS, type AppRole } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { NotificationsBell } from "@/components/notifications-bell";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: AppRole[]; // undefined = qualquer usuário logado
}

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Geral",
    items: [
      { to: "/app", label: "Dashboard", icon: LayoutDashboard },
      { to: "/app/notificacoes", label: "Notificações", icon: Bell },
      { to: "/app/perfil", label: "Meu Perfil", icon: UserIcon },
      {
        to: "/app/relatorios",
        label: "Relatórios",
        icon: BarChart3,
        roles: ["admin", "gerente", "gerente_compras", "financeiro"],
      },
    ],
  },
  {
    section: "Solicitações",
    items: [
      { to: "/app/solicitacoes", label: "Minhas Solicitações", icon: FileText },
      {
        to: "/app/aprovacoes",
        label: "Aprovações",
        icon: CheckSquare,
        roles: ["admin", "gerente", "gerente_compras"],
      },
      {
        to: "/app/compras",
        label: "Compras & Cotações",
        icon: ShoppingCart,
        roles: ["admin", "compras", "gerente_compras"],
      },
      {
        to: "/app/cotacoes",
        label: "Cotações",
        icon: FileSpreadsheet,
        roles: ["admin", "compras", "gerente_compras", "gerente", "financeiro"],
      },
      {
        to: "/app/recebimentos",
        label: "Recebimentos",
        icon: PackageCheck,
        roles: ["admin", "compras", "gerente_compras", "estoque", "financeiro"],
      },
      {
        to: "/app/financeiro",
        label: "Financeiro",
        icon: Wallet,
        roles: ["admin", "financeiro"],
      },
    ],
  },
  {
    section: "Estoque",
    items: [
      {
        to: "/app/estoque",
        label: "Estoque & Ferramentas",
        icon: Boxes,
        roles: ["admin", "estoque"],
      },
      {
        to: "/app/movimentacoes",
        label: "Movimentações",
        icon: ArrowLeftRight,
        roles: ["admin", "estoque", "gerente"],
      },
      {
        to: "/app/emprestimos",
        label: "Empréstimos",
        icon: Wrench,
        roles: ["admin", "estoque", "gerente"],
      },
    ],
  },
  {
    section: "Administração",
    items: [
      { to: "/app/admin/usuarios", label: "Usuários", icon: UsersIcon, roles: ["admin"] },
      { to: "/app/admin/departamentos", label: "Departamentos", icon: Building2, roles: ["admin"] },
      { to: "/app/admin/categorias", label: "Categorias", icon: Tag, roles: ["admin"] },
      { to: "/app/admin/fornecedores", label: "Fornecedores", icon: Truck, roles: ["admin"] },
      { to: "/app/admin/itens", label: "Itens", icon: Package, roles: ["admin"] },
      { to: "/app/admin/empresas", label: "Empresas", icon: Building2, roles: ["admin"] },
      { to: "/app/admin/destinos", label: "Destinos", icon: MapPin, roles: ["admin"] },
      { to: "/app/admin/cidades", label: "Cidades", icon: MapPin, roles: ["admin"] },
      { to: "/app/admin/delegacoes", label: "Delegações", icon: UserCog, roles: ["admin"] },
      { to: "/app/admin/config", label: "Configurações", icon: Settings, roles: ["admin"] },
    ],
  },
];

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-[100dvh] bg-background">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <SidebarContent />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setMobileOpen(true)} />
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-64 border-0 bg-sidebar p-0 text-sidebar-foreground">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <main className="flex-1 overflow-x-hidden pb-20 md:pb-0 safe-pb">
          <div
            key={pathname}
            className="mx-auto max-w-7xl px-4 py-4 animate-page-in md:px-8 md:py-6"
          >
            <Outlet />
          </div>
        </main>
        <MobileBottomNav />
      </div>
    </div>
  );
}

function MobileBottomNav() {
  const { pathname } = useLocation();
  const items = [
    { to: "/app", label: "Início", icon: Home, match: (p: string) => p === "/app" },
    { to: "/app/solicitacoes", label: "Solicitações", icon: FileText, match: (p: string) => p.startsWith("/app/solicitacoes") },
    { to: "/app/notificacoes", label: "Alertas", icon: Bell, match: (p: string) => p.startsWith("/app/notificacoes") },
    { to: "/app/perfil", label: "Perfil", icon: UserIcon, match: (p: string) => p.startsWith("/app/perfil") },
  ];
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/85 backdrop-blur-lg safe-pb md:hidden"
      aria-label="Navegação principal"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {items.map((it) => {
          const active = it.match(pathname);
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 px-2 py-2 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <it.icon className={cn("h-5 w-5", active && "drop-shadow-[0_0_6px_var(--primary)]")} />
                <span className="leading-none">{it.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const auth = useAuth();
  const { pathname } = useLocation();

  const sections = useMemo(() => {
    return NAV.map((s) => ({
      ...s,
      items: s.items.filter((it) => !it.roles || auth.hasAnyRole(it.roles)),
    })).filter((s) => s.items.length > 0);
  }, [auth]);

  return (
    <>
      <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
          <ClipboardList className="h-4 w-4" />
        </div>
        <span className="font-heading text-lg font-semibold">Solicita</span>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {sections.map((section) => (
          <div key={section.section} className="mb-4">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
              {section.section}
            </div>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active =
                  item.to === "/app"
                    ? pathname === "/app"
                    : pathname.startsWith(item.to);
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                        active
                          ? "bg-sidebar-primary text-sidebar-primary-foreground"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      )}
                    >
                      <item.icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const initials = (auth.user?.user_metadata?.full_name || auth.user?.email || "?")
    .split(" ")
    .map((s: string) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  async function handleSignOut() {
    await auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/85 px-4 backdrop-blur-lg safe-pt md:static md:h-16 md:bg-card md:px-8 md:backdrop-blur-none">
      <Button variant="ghost" size="icon" onClick={onMenu} className="md:hidden">
        <Menu className="h-5 w-5" />
      </Button>
      <div className="hidden md:block" />
      <div className="flex items-center gap-2">
        <NotificationsBell />
        <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="gap-2 px-2">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="hidden text-left sm:block">
              <div className="text-sm font-medium">
                {auth.user?.user_metadata?.full_name || auth.user?.email}
              </div>
              <div className="text-xs text-muted-foreground">
                {auth.roles.map((r) => ROLE_LABELS[r]).join(", ") || "Sem função"}
              </div>
            </div>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Minha conta</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/app/perfil">
              <UserIcon className="mr-2 h-4 w-4" /> Meu perfil
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleSignOut}>
            <LogOut className="mr-2 h-4 w-4" /> Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}