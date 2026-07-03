import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type NeonTone = "primary" | "accent" | "success" | "warning";

export interface NeonCardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: NeonTone;
  pulse?: boolean;
  as?: "div" | "button" | "a";
}

const toneClass: Record<NeonTone, string> = {
  primary: "",
  accent: "neon-accent",
  success: "neon-success",
  warning: "neon-warning",
};

/** Reusable neon surface. Uses semantic tokens; no hardcoded colors. */
export const NeonCard = forwardRef<HTMLDivElement, NeonCardProps>(function NeonCard(
  { tone = "primary", pulse = false, className, children, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        "neon-card p-5",
        toneClass[tone],
        pulse && "animate-neon-pulse",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
});