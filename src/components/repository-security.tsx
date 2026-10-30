"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, GitCommitHorizontal, LoaderCircle, PackageSearch, RefreshCw, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { NpmAuditResult } from "@/types/npm-audit";
import { BuildStatusBadge } from "@/components/build-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RepositoryInsight, SecurityAlert } from "@/types/github";

type SeverityTab = "all" | "critical" | "high" | "medium" | "low" | "unknown" | "malware";
const severityOrder: Record<SecurityAlert["severity"], number> = {
  critical: 0, high: 1, medium: 2, low: 3, unknown: 4,
};
const severityColors: Record<SecurityAlert["severity"], string> = {
  critical: "bg-[#ff2b3a]/10 text-[#c91829] dark:bg-[#ff2b3a]/15 dark:text-[#ff2b3a]",
  high: "bg-[#ff682c]/10 text-[#b9440c] dark:bg-[#ff682c]/15 dark:text-[#ff682c]",
  medium: "bg-[#ffb829]/15 text-[#845600] dark:bg-[#ffb829]/15 dark:text-[#ffb829]",
  low: "bg-[#beff50]/20 text-[#426c00] dark:bg-[#beff50]/15 dark:text-[#beff50]",
  unknown: "bg-(--sc-soft) text-(--sc-muted)",
};

const tabColors: Record<SeverityTab, string> = {
  all: "bg-(--sc-surface) text-(--sc-text) data-[state=active]:border-(--sc-border)",
  critical: "bg-[#ff2b3a]/10 text-[#c91829] dark:text-[#ff2b3a] data-[state=active]:bg-[#ff2b3a]/20 data-[state=active]:text-[#c91829] dark:data-[state=active]:text-[#ff2b3a] data-[state=active]:border-[#ff2b3a]/50",
  high: "bg-[#ff682c]/10 text-[#b9440c] dark:text-[#ff682c] data-[state=active]:bg-[#ff682c]/20 data-[state=active]:text-[#b9440c] dark:data-[state=active]:text-[#ff682c] data-[state=active]:border-[#ff682c]/50",
  medium: "bg-[#ffb829]/15 text-[#845600] dark:text-[#ffb829] data-[state=active]:bg-[#ffb829]/25 data-[state=active]:text-[#845600] dark:data-[state=active]:text-[#ffb829] data-[state=active]:border-[#ffb829]/60",
  low: "bg-[#beff50]/20 text-[#426c00] dark:text-[#beff50] data-[state=active]:bg-[#beff50]/30 data-[state=active]:text-[#426c00] dark:data-[state=active]:text-[#beff50] data-[state=active]:border-[#beff50]/60",
  unknown: "bg-(--sc-soft) text-(--sc-muted) data-[state=active]:border-(--sc-border)",
  malware: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 data-[state=active]:border-rose-500/50 data-[state=active]:bg-rose-200 dark:data-[state=active]:bg-rose-900",
};

function formattedDate(value?: string | null) {
  if (!value) return "Não disponível";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Não disponível"
    : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function SummaryCard({
  label, value, hint, emphasis,
}: {
  label: string;
  value: number | string;
  hint: string;
  emphasis?: string;
}) {
  return (
    <Card className="min-w-0 rounded-xl shadow-none">
      <CardContent className="pt-4">
        <p className="text-[11px] text-(--sc-muted)">{label}</p>
        <strong className={`mt-2 block text-2xl font-semibold tabular-nums ${emphasis ?? ""}`}>{value}</strong>
        <p className="mt-1 text-[11px] text-(--sc-muted)">{hint}</p>
      </CardContent>
    </Card>
  );
}

export function RepositorySecurity({
  insight,
  scannedAt,
  refreshing,
  refreshDisabled,
  refreshNow,
  refreshError,
  auditNotice,
  audit,
  auditing,
  auditNow,
  onImportAuditFile,
  importError,
}: {
  insight?: RepositoryInsight;
  scannedAt?: string;
  refreshing: boolean;
  refreshDisabled: boolean;
  refreshNow: () => void;
  refreshError?: string;
  auditNotice?: string;
  audit?: NpmAuditResult;
  auditing: boolean;
  auditNow: () => void;
  onImportAuditFile: (file: File | undefined) => void;
  importError: string;
}) {
  const [tab, setTab] = useState<SeverityTab>("all");
  const [query, setQuery] = useState("");
  const alerts = useMemo(() => insight?.allAlerts ?? [], [insight?.allAlerts]);
  const malwareCount = alerts.filter((alert) => alert.malware).length;
  const unknownCount = alerts.filter((alert) => alert.severity === "unknown").length;
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("pt-BR");
    return alerts
      .filter((alert) => tab === "all" || (tab === "malware" ? alert.malware : alert.severity === tab))
      .filter((alert) => !term || `${alert.packageName} ${alert.summary} ${alert.malware ? "malware" : ""}`.toLocaleLowerCase("pt-BR").includes(term))
      .sort((a, b) =>
        Number(b.malware) - Number(a.malware) ||
        severityOrder[a.severity] - severityOrder[b.severity] ||
        a.packageName.localeCompare(b.packageName, "pt-BR"),
      );
  }, [alerts, query, tab]);

  const options: { value: SeverityTab; label: string; count: number }[] = [
    { value: "all", label: "Todos", count: alerts.length },
    { value: "critical", label: "Críticas", count: insight?.critical ?? 0 },
    { value: "high", label: "Altas", count: insight?.high ?? 0 },
    { value: "medium", label: "Moderadas", count: insight?.medium ?? 0 },
    { value: "low", label: "Baixas", count: insight?.low ?? 0 },
    ...(unknownCount ? [{ value: "unknown" as const, label: "Outras", count: unknownCount }] : []),
    { value: "malware", label: "Malware", count: malwareCount },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="size-4 shrink-0 text-(--sc-muted)" />
                Vulnerabilidades do Dependabot, malware e atividade
              </CardTitle>
              <p className="text-xs text-(--sc-muted)">
                Alertas abertos do GitHub organizados por severidade e atividade recente.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={refreshNow} disabled={refreshDisabled} size="sm" variant="outline">
                <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Atualizando..." : "Atualizar repositório"}
              </Button>
              <Button onClick={auditNow} disabled={auditing || refreshing} size="sm" variant="outline">
                {auditing ? <LoaderCircle className="size-3 animate-spin" /> : <ShieldAlert className="size-3" />}
                {auditing ? "Auditando..." : "Auditar lockfile"}
              </Button>
              <label className={buttonVariants({ variant: "outline", size: "sm", className: "cursor-pointer focus-within:outline-2 focus-within:outline-(--sc-blue)" })}>
                Importar audit local
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(event) => {
                    onImportAuditFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>
        </CardHeader>
        <CardContent className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            <SummaryCard label="Alertas abertos" value={insight?.alerts ?? "N/D"}
              hint={insight?.truncatedAlerts ? "Coleta parcial, total mínimo" : "Dependabot"} />
            <SummaryCard label="Críticas" value={insight?.alerts == null ? "N/D" : insight.critical}
              hint="Alta prioridade" emphasis="text-[#c91829] dark:text-[#ff2b3a]" />
            <SummaryCard label="Altas" value={insight?.alerts == null ? "N/D" : insight.high}
              hint="Requerem atenção" emphasis="text-[#b9440c] dark:text-[#ff682c]" />
            <SummaryCard label="Malware" value={insight?.alerts == null ? "N/D" : malwareCount}
              hint="Classificados pelo GitHub" />
          </div>
          {insight?.truncatedAlerts && (
            <p className="text-xs text-(--sc-warning)">
              Consulta parcial: alguns alertas não foram recuperados. As contagens podem estar incompletas.
            </p>
          )}
          <Tabs value={tab} onValueChange={(value) => setTab(value as SeverityTab)}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <TabsList aria-label="Filtrar alertas por severidade" className="w-auto max-w-full">
                {options.map((option) => (
                  <TabsTrigger key={option.value} value={option.value} className={tabColors[option.value]}>
                    {option.label}
                    <span className="tabular-nums text-[10px] opacity-70">{option.count}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
              <Input
                aria-label="Pesquisar alertas de segurança"
                placeholder="Buscar pacote ou descrição"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-8 w-full max-w-xs text-xs"
              />
            </div>
            <TabsContent value={tab}>
              <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                {filtered.map((alert) => (
                  <a
                    key={alert.number}
                    href={alert.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start gap-3 rounded-xl border border-(--sc-border) bg-(--sc-surface) p-3 transition-colors hover:bg-(--sc-soft)"
                  >
                    <PackageSearch className="mt-0.5 size-4 shrink-0 text-(--sc-muted)" />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <strong className="break-all text-xs text-(--sc-text)">{alert.packageName}</strong>
                        <Badge variant="custom" className={severityColors[alert.severity]}>{alert.severity}</Badge>
                        {alert.malware && <Badge variant="custom" className={severityColors.critical}>Malware</Badge>}
                      </span>
                      <span className="block text-xs leading-relaxed text-(--sc-muted)">{alert.summary}</span>
                    </span>
                    <ArrowUpRight className="mt-1 size-3.5 shrink-0 text-(--sc-muted) group-hover:text-(--sc-text)" />
                  </a>
                ))}
                {filtered.length === 0 && (
                  <div className="rounded-xl border border-dashed border-(--sc-border) p-6 text-center text-xs text-(--sc-muted)">
                    {insight?.alerts == null
                      ? "Alertas indisponíveis. Confira o acesso ao Dependabot."
                      : query.trim()
                        ? "Nenhum alerta corresponde à pesquisa nesta categoria."
                        : "Nenhum alerta encontrado nesta categoria."}
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
          {refreshError && (
            <p role="alert" className="text-xs text-(--sc-danger)">{refreshError}</p>
          )}
          {auditNotice && (
            <p role="status" className="text-xs text-(--sc-muted)">{auditNotice}</p>
          )}
          {importError && (
            <p role="alert" className="text-xs text-(--sc-danger)">{importError}</p>
          )}
          {audit?.status === "ready" && (
            <div className="rounded-xl border border-(--sc-border) bg-(--sc-soft) p-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-(--sc-text)">Resultado da auditoria do lockfile</strong>
                <Badge variant="muted">{audit.source === "local" ? "npm audit local" : "npm Registry"}</Badge>
                <span className="font-semibold tabular-nums">{audit.total} ocorrência(s)</span>
                {audit.partial && <Badge variant="warning">Parcial</Badge>}
              </div>
              <p className="mt-2 text-[11px] text-(--sc-muted)">{audit.note}</p>
              {audit.source === "local" && audit.affectedPackages !== null && (
                <p className="mt-1 text-[11px] text-(--sc-muted)">{audit.affectedPackages} pacote(s) afetado(s)</p>
              )}
              {audit.findings.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer font-medium text-(--sc-text)">
                    Ver {audit.findings.length} aviso(s) da auditoria
                  </summary>
                  <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
                    {audit.findings.map((finding, index) => (
                      <li key={`${finding.packageName}-${index}`} className="text-[11px] text-(--sc-muted)">
                        {finding.url ? (
                          <a className="hover:underline" href={finding.url} target="_blank" rel="noreferrer">
                            {finding.packageName}: {finding.title}
                          </a>
                        ) : (
                          <span>{finding.packageName}: {finding.title}</span>
                        )}
                        <span className="ml-1">({finding.severity})</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
          {audit && audit.status !== "ready" && (
            <p role="status" className="text-xs text-(--sc-warning)">{audit.message}</p>
          )}
          <p className="text-[11px] text-(--sc-muted)">
            A aba Malware inclui apenas avisos explicitamente identificados pelo GitHub. Não é uma varredura antimalware independente.
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitCommitHorizontal className="size-4 text-(--sc-muted)" />
            Atividade do repositório
          </CardTitle>
        </CardHeader>
        <CardContent className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-(--sc-soft) p-3">
              <p className="mb-2 text-[11px] text-(--sc-muted)">Último build</p>
              <BuildStatusBadge state={insight?.workflow.state} />
              {insight?.workflow.url && (
                <a href={insight.workflow.url} target="_blank" rel="noreferrer"
                  className="mt-2 flex items-center gap-1 text-xs text-(--sc-blue) hover:underline">
                  Ver workflow <ArrowUpRight className="size-3" />
                </a>
              )}
            </div>
            <div className="min-w-0 rounded-lg bg-(--sc-soft) p-3">
              <p className="mb-2 text-[11px] text-(--sc-muted)">Último commit</p>
              <p className="text-xs font-medium text-(--sc-text)">{formattedDate(insight?.latestCommitAt)}</p>
              <p className="mt-1 break-words text-[11px] text-(--sc-muted)">
                {insight?.latestCommitMessage ?? "Sem informações do commit"}
              </p>
            </div>
            <div className="rounded-lg bg-(--sc-soft) p-3">
              <p className="mb-2 text-[11px] text-(--sc-muted)">Último SBOM</p>
              <p className="text-xs font-medium">{formattedDate(scannedAt)}</p>
              <p className="mt-1 text-[11px] text-(--sc-muted)">Leitura das dependências</p>
            </div>
          </div>
          {insight?.errors.map((error) => (
            <p key={error} role="status" className="text-xs text-(--sc-warning)">{error}</p>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
