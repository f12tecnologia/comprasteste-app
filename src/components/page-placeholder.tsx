import type { LucideIcon } from "lucide-react";
import { Sparkles } from "lucide-react";

interface Props {
  icon?: LucideIcon;
  title: string;
  description: string;
  eta?: string;
}

export function PagePlaceholder({ icon: Icon = Sparkles, title, description, eta }: Props) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="h-6 w-6" />
      </div>
      <h2 className="mt-4 font-heading text-2xl font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      {eta && (
        <div className="mt-4 inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          Em breve — {eta}
        </div>
      )}
    </div>
  );
}
