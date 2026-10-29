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
        "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] disabled:pointer-events-none disabled:opacity-50",
        variant === "default" && "bg-[#0071e3] text-white hover:bg-[#0066cc]",
        variant === "outline" && "border border-[#d6d6d6] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]",
        variant === "ghost" && "text-[#707070] hover:bg-[#f5f5f7] hover:text-[#1d1d1f]",
        variant === "secondary" && "bg-[#f5f5f7] text-[#1d1d1f] hover:bg-[#e6e6e8]",
        variant === "destructive" && "bg-red-600 text-white hover:bg-red-700",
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
