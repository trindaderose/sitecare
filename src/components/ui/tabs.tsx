"use client";

import { createContext, useContext, useId, type ComponentProps, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

type TabsContextValue = {
  value: string;
  onValueChange: (value: string) => void;
  id: string;
};
const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs() {
  const context = useContext(TabsContext);
  if (!context) throw new Error("Tabs components must be inside Tabs.");
  return context;
}

type TabsProps = ComponentProps<"div"> & {
  value: string;
  onValueChange: (value: string) => void;
};

export function Tabs({ value, onValueChange, className, children, ...props }: TabsProps) {
  const id = useId();
  return (
    <TabsContext.Provider value={{ value, onValueChange, id }}>
      <div data-slot="tabs" className={cn("flex flex-col gap-3", className)} {...props}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabsList({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="tabs-list"
      role="tablist"
      className={cn("flex w-full flex-wrap items-center gap-1 rounded-lg bg-(--sc-soft) p-1", className)}
      {...props}
    />
  );
}

type TabsTriggerProps = ComponentProps<"button"> & { value: string };
export function TabsTrigger({ value, className, onKeyDown, onClick, children, ...props }: TabsTriggerProps) {
  const tabs = useTabs();
  const active = tabs.value === value;
  const key = value.replace(/[^a-zA-Z0-9-]/g, "-");

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const candidates = Array.from(
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])') ?? [],
    );
    const position = candidates.indexOf(event.currentTarget);
    if (position < 0) return;
    event.preventDefault();
    const target =
      event.key === "Home" ? candidates[0]
        : event.key === "End" ? candidates.at(-1)
          : candidates[(position + (event.key === "ArrowRight" ? 1 : -1) + candidates.length) % candidates.length];
    target?.focus();
    target?.click();
  }

  return (
    <button
      type="button"
      role="tab"
      id={`${tabs.id}-tab-${key}`}
      aria-selected={active}
      aria-controls={`${tabs.id}-panel-${key}`}
      tabIndex={active ? 0 : -1}
      data-slot="tabs-trigger"
      data-state={active ? "active" : "inactive"}
      className={cn(
        "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-(--sc-muted) transition-colors",
        "hover:text-(--sc-text) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--sc-blue)",
        active && "border border-(--sc-border) bg-(--sc-surface) text-(--sc-text) shadow-sm",
        className,
      )}
      onClick={(event) => { onClick?.(event); if (!event.defaultPrevented) tabs.onValueChange(value); }}
      onKeyDown={handleKeyDown}
      {...props}
    >{children}</button>
  );
}

type TabsContentProps = ComponentProps<"div"> & { value: string };
export function TabsContent({ value, children, className, ...props }: TabsContentProps) {
  const tabs = useTabs();
  if (tabs.value !== value) return null;
  const key = value.replace(/[^a-zA-Z0-9-]/g, "-");
  return (
    <div
      role="tabpanel"
      id={`${tabs.id}-panel-${key}`}
      aria-labelledby={`${tabs.id}-tab-${key}`}
      tabIndex={0}
      data-slot="tabs-content"
      className={cn("min-w-0 outline-none", className)}
      {...props}
    >{children}</div>
  );
}
