import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
type BadgeProps = HTMLAttributes<HTMLSpanElement> & { variant?: "default" | "success" | "warning" | "danger" | "muted" };
export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return <span data-slot="badge" className={cn(
    "inline-flex items-center rounded-md px-2 py-1 text-[11px] font-medium",
    variant === "default" && "bg-[#e6efe9] text-[#35614a]",
    variant === "success" && "bg-[#e3f4e9] text-[#257246]",
    variant === "warning" && "bg-[#fff2d8] text-[#9b671c]",
    variant === "danger" && "bg-[#ffebeb] text-[#a64343]",
    variant === "muted" && "bg-[#f0f2f2] text-[#718078]",
    className,
  )} {...props} />;
}
