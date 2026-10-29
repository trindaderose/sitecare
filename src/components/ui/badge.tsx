import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & { variant?: "default" | "success" | "warning" | "danger" | "muted" };

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return <span data-slot="badge" className={cn(
    "inline-flex items-center rounded-full px-2 py-1 text-[11px] font-medium",
    variant === "default" && "bg-(--sc-soft) text-(--sc-text)",
    variant === "success" && "sc-score-healthy",
    variant === "warning" && "sc-score-warning",
    variant === "danger" && "sc-score-critical",
    variant === "muted" && "bg-(--sc-soft) text-(--sc-muted)",
    className,
  )} {...props} />;
}
