import { CircleCheck, CircleHelp, CircleMinus, CircleX, LoaderCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { WorkflowState } from "@/types/github";

type Status = {
  label: string;
  icon: typeof CircleCheck;
  className: string;
  animated?: boolean;
};

const states: Record<WorkflowState | "waiting", Status> = {
  success: { label: "Done", icon: CircleCheck, className: "text-emerald-600 dark:text-emerald-400" },
  pending: { label: "In Process", icon: LoaderCircle, className: "text-(--sc-muted)", animated: true },
  failure: { label: "Failed", icon: CircleX, className: "text-red-600 dark:text-red-400" },
  neutral: { label: "Finished", icon: CircleMinus, className: "text-(--sc-muted)" },
  none: { label: "No builds", icon: CircleMinus, className: "text-(--sc-muted)" },
  unknown: { label: "Unknown", icon: CircleHelp, className: "text-(--sc-muted)" },
  waiting: { label: "Waiting", icon: LoaderCircle, className: "text-(--sc-muted)", animated: true },
};

export function BuildStatusBadge({ state }: { state?: WorkflowState }) {
  const status = states[state ?? "waiting"];
  const Icon = status.icon;
  return (
    <Badge
      variant="custom"
      title={state === "success" ? "Último workflow concluído com sucesso" : "Estado do último workflow"}
      className="gap-1.5 rounded-full border-(--sc-border) bg-(--sc-surface) px-2.5 py-1 text-[11px] font-normal text-(--sc-text) shadow-sm"
    >
      <Icon
        aria-hidden="true"
        className={`size-3.5 ${status.className} ${status.animated ? "animate-spin" : ""}`}
      />
      {status.label}
    </Badge>
  );
}
