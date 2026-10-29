import * as React from "react";
import { cn } from "@/lib/utils";
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} data-slot="input" className={cn(
    "h-10 w-full rounded-lg border border-[#e0e6e2] bg-white px-3 text-sm text-[#21372e] outline-none placeholder:text-[#a0aaa4] focus:border-[#9ab8a5] focus:ring-2 focus:ring-[#e8f2eb] disabled:opacity-60",
    className,
  )} {...props} />,
);
Input.displayName = "Input";
