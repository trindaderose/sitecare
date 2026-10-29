import * as React from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "ghost"
  | "link";

export type ButtonSize =
  | "default"
  | "xs"
  | "sm"
  | "lg"
  | "icon"
  | "icon-xs"
  | "icon-sm"
  | "icon-lg";

type ButtonVariantOptions = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
};

const variantClasses: Record<ButtonVariant, string> = {
  default: "sc-btn--default",
  secondary: "sc-btn--secondary",
  destructive: "sc-btn--destructive",
  outline: "sc-btn--outline",
  ghost: "sc-btn--ghost",
  link: "sc-btn--link",
};

const sizeClasses: Record<ButtonSize, string> = {
  default: "h-9 px-4 py-2",
  xs: "h-7 gap-1 rounded-lg px-2.5 text-[11px]",
  sm: "h-8 gap-1.5 px-3 text-xs",
  lg: "h-10 px-6 text-sm",
  icon: "size-9",
  "icon-xs": "size-7",
  "icon-sm": "size-8",
  "icon-lg": "size-10",
};

/**
 * Shadcn-compatible variant helper.
 * Use with a regular link to keep anchor semantics:
 * <a className={buttonVariants({ variant: "link" })} href="/...">...</a>
 */
export function buttonVariants({
  variant = "default",
  size = "default",
  className,
}: ButtonVariantOptions = {}): string {
  return cn(
    "sc-btn inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    variantClasses[variant],
    sizeClasses[size],
    className,
  );
}

export type ButtonProps = React.ComponentProps<"button"> & ButtonVariantOptions;

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  ),
);

Button.displayName = "Button";
