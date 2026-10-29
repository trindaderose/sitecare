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
        "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#85aa9d] disabled:pointer-events-none disabled:opacity-50",
        variant === "default" && "bg-[#1a3530] text-white hover:bg-[#2d4a43]",
        variant === "outline" && "border border-[#e1e6e4] bg-white text-[#253a35] hover:bg-[#f3f6f4]",
        variant === "ghost" && "text-[#596b64] hover:bg-[#f0f4f1] hover:text-[#203d33]",
        variant === "secondary" && "bg-[#edf3ef] text-[#29443b] hover:bg-[#e0ebe4]",
        variant === "destructive" && "bg-[#b84343] text-white hover:bg-[#a33535]",
        size === "default" && "h-10 px-4",
        size === "sm" && "h-8 px-3 text-xs",
        size === "icon" && "size-9",
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = "Button";
