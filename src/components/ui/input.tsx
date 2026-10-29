import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      data-slot="input"
      className={cn(
        "h-10 w-full rounded-full border border-(--sc-border) bg-(--sc-surface) px-4 text-sm text-(--sc-text) outline-none placeholder:text-(--sc-subtle) focus:border-(--sc-blue) focus:ring-2 focus:ring-(--sc-blue)/10 disabled:opacity-60",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
