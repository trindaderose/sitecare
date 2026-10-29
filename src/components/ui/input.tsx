import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      data-slot="input"
      className={cn(
        "h-10 w-full rounded-full border border-[var(--sc-border)] bg-[var(--sc-surface)] px-4 text-sm text-[var(--sc-text)] outline-none placeholder:text-[var(--sc-subtle)] focus:border-[var(--sc-blue)] focus:ring-2 focus:ring-[var(--sc-blue)]/10 disabled:opacity-60",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
