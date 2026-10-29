import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "outline" | "ghost" | "secondary" | "destructive";
  size?: "default" | "sm" | "icon";
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-slot="button"
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--sc-blue) disabled:pointer-events-none disabled:opacity-50",
        variant === "default" && "bg-(--sc-blue-button) text-white hover:brightness-110",
        variant === "outline" && "border border-(--sc-border) bg-(--sc-surface) text-(--sc-text) hover:bg-(--sc-hover)",
        variant === "ghost" && "text-(--sc-muted) hover:bg-(--sc-hover) hover:text-(--sc-text)",
        variant === "secondary" && "bg-(--sc-soft) text-(--sc-text) hover:bg-(--sc-hover)",
        variant === "destructive" && "bg-[#b4232c] text-white hover:bg-[#96212b]",
        size === "default" && "h-10 px-5",
        size === "sm" && "h-8 px-4",
        size === "icon" && "size-9",
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = "Button";
