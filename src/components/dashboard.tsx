"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, ArrowUpRight, Check, ChevronDown, CircleHelp,
  GitBranch, Github, LoaderCircle, LogOut, RefreshCw, Search, ShieldCheck, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Repository, RepositoryInsight, RepositoriesResponse, OverviewResponse } from "@/types/github";
import type { SbomResponse, SbomSummary } from "@/types/sbom";

type ScanState = { status: "idle" | "pending" | "ready" | "error"; reportId?: string; summary?: SbomSummary; message?: string; scannedAt?: string };
type Filter = "all" | "attention" | "healthy" | "unavailable";
const STORAGE = "sitecare:selected-repositories:v1";
const LIMIT = 12;

async function readJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const result: unknown = await response.json();
  if (!response.ok) {
    const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
      ? result.error : "Erro ao consultar a API.";
    throw new Error(error);
  }
  return result as T;
}
function posted(body: object): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
function date(value: string | undefined | null): string {
  if (!value) return "Nunca";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Indisponível" : parsed.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
function securityStatus(insight: RepositoryInsight | undefined): "attention" | "healthy" | "unavailable" {
  if (!insight || insight.alerts === null || insight.truncatedAlerts) return "unavailable";
  return insight.alerts > 0 ? "attention" : "healthy";
}
function score(insight: RepositoryInsight | undefined): number | null {
  if (!insight || insight.alerts === null || insight.truncatedAlerts) return null;
  return Math.max(0, 100 - insight.critical * 25 - insight.high * 10 - insight.medium * 3 - insight.low);
}

function Graph({ summary }: { summary: SbomSummary }) {
  const packages = summary.packages.slice(0, 18);
  const byId = new Map(packages.map((pkg) => [pkg.id, pkg]));
  const nodes = packages.map((pkg, index) => {
    const angle = (index / Math.max(1, packages.length)) * Math.PI * 2;
    const radius = packages.length < 8 ? 105 : 133;
    return { ...pkg, x: 185 + Math.cos(angle) * radius, y: 160 + Math.sin(angle) * radius };
  });
  const indexed = new Map(nodes.map((node) => [node.id, node]));
  const edges = summary.edges.filter((edge) => indexed.has(edge.from) && indexed.has(edge.to));
  return (
    <div className="rounded-xl border border-white/10 bg-[#101426] p-3">
      <p className="mb-2 text-xs font-semibold text-slate-200">Grafo de relações SPDX</p>
      {packages.length === 0 ? <p className="py-8 text-sm text-slate-400">Nenhuma dependência listada no SBOM.</p> : (
        <svg viewBox="0 0 370 320" role="img" aria-label={"Grafo de " + packages.length + " dependências"} className="mx-auto h-auto w-full max-w-md">
          {edges.map((edge, index) => {
            const from = indexed.get(edge.from);
            const to = indexed.get(edge.to);
            return from && to ? <line key={index} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#525f91" strokeWidth="1.5" /> : null;
          })}
          {nodes.map((node) => <g key={node.id}>
            <circle cx={node.x} cy={node.y} r="7" fill="#898aff" stroke="#c1c2ff" strokeWidth="1" />
            <text x={node.x} y={node.y - 12} fill="#d6ddfa" fontSize="9" textAnchor="middle">{node.name.length > 19 ? node.name.slice(0, 16) + "…" : node.name}</text>
          </g>)}
        </svg>
      )}
      <p className="text-[11px] leading-5 text-slate-400">
        {packages.length} de {summary.total} pacotes exibidos. As conexões aparecem somente quando declaradas no SPDX.
        {summary.graphTruncated ? " A visualização e o resumo das relações foram limitados." : ""}
      </p>
    </div>
  );
}

function RepositoryCard({
  repo, insight, scan, selected, onSelect, onScan,
}: {
  repo: Repository;
  insight?: RepositoryInsight;
  scan?: ScanState;
  selected: boolean;
  onSelect: (name: string) => void;
  onScan: (name: string) => void;
}) {
  const [showGraph, setShowGraph] = useState(false);
  const scoreValue = score(insight);
  const state = securityStatus(insight);
  const pending = scan?.status === "pending";
  const sbom = scan?.summary;
  return (
    <article className="flex min-h-[400px] flex-col rounded-[20px] border border-[#313650] bg-[#191b31] p-5 shadow-[0_14px_40px_rgba(0,0,0,.1)] sm:p-6">
      <div className="flex min-w-0 items-start justify-between gap-4">
        <div className="min-w-0">
          <a className="inline-flex max-w-full items-center gap-2 text-xl font-bold tracking-tight text-white hover:text-[#aaaaff]" href={repo.url} target="_blank" rel="noreferrer">
            <span className="truncate">{repo.name}</span><ArrowUpRight className="size-4 shrink-0 text-[#afb3cb]" />
          </a>
          <p className="mt-1 truncate text-sm text-[#a3aac5]">{repo.fullName}</p>
          <span className="mt-2 inline-block text-[11px] text-[#838ca9]">{repo.private ? "Privado" : "Público"}</span>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <label className="cursor-pointer text-xs text-[#aab2ce]"><input type="checkbox" checked={selected} onChange={() => onSelect(repo.fullName)} className="mr-1.5 accent-[#8186fb]" aria-label={"Monitorar " + repo.fullName} />Monitorar</label>
          <div title={scoreValue === null ? "Score indisponível sem alertas completos" : "Score estimado com base nas vulnerabilidades abertas"} className={"flex size-12 items-center justify-center rounded-full text-lg font-bold " + (scoreValue === null ? "bg-slate-700 text-slate-300" : scoreValue < 50 ? "bg-rose-100 text-red-700" : scoreValue < 80 ? "bg-yellow-100 text-yellow-700" : "bg-emerald-100 text-emerald-700")}>{scoreValue ?? "?"}</div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 text-xs">
        {insight?.alerts !== null && insight ? <>
          <span className="rounded-full bg-[#ff666d] px-3 py-1 font-medium text-[#231b29]">Critical: {insight.critical}</span>
          <span className="rounded-full bg-[#ffc83e] px-3 py-1 font-medium text-[#302718]">High: {insight.high}</span>
          <span className="rounded-full bg-[#44475e] px-3 py-1 text-[#e7e8f4]">Medium: {insight.medium}</span>
          <span className="rounded-full bg-[#34374e] px-3 py-1 text-[#bdc2d7]">Low: {insight.low}</span>
          {insight.truncatedAlerts && <span className="text-yellow-200">100+ alertas, contagem parcial</span>}
        </> : <span className="rounded-full bg-[#36344d] px-3 py-1 text-yellow-200">Alertas não disponíveis</span>}
      </div>
      <div className="mt-5 grid grid-cols-2 rounded-2xl border border-[#41455f] bg-[#24263d]">
        <div className="border-r border-[#41455f] px-4 py-3">
          <p className="text-xs text-[#a7adc6]">Dependencies</p>
          <p className="mt-1 text-2xl font-bold text-white">{sbom?.total ?? "—"}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-[#a7adc6]">Outdated</p>
          <p className="mt-1 text-2xl font-bold text-[#e5c477]">N/D</p>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[#888eaa]">Outdated requer comparação com versões publicadas. Não estimado pelo SBOM.</p>
      {sbom && <div className="mt-3 flex flex-wrap items-center gap-2">
        {sbom.ecosystems.slice(0, 3).map((ecosystem) => <span key={ecosystem.name} className="rounded-lg bg-[#2d3152] px-2 py-1 text-[11px] text-[#c4cafa]">{ecosystem.name}: {ecosystem.count}</span>)}
        <span className="text-[11px] text-[#a5abc4]">Diretas: {sbom.direct ?? "N/D"}</span>
        <button onClick={() => setShowGraph(!showGraph)} className="ml-auto cursor-pointer text-xs font-semibold text-[#a0a6ff]">{showGraph ? "Ocultar grafo" : "Ver dependency graph"} <ChevronDown className={"inline size-3 transition-transform " + (showGraph ? "rotate-180" : "")} /></button>
      </div>}
      {showGraph && sbom && <div className="mt-3"><Graph summary={sbom} /></div>}
      <div className="mt-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-white"><AlertTriangle className="size-4" /> Top Vulnerabilities</p>
        <div className="mt-3 space-y-2">
          {insight?.topAlerts?.length ? insight.topAlerts.slice(0, 3).map((alert) => <a key={alert.number} href={alert.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-[#3c415c] bg-[#282a43] px-3 py-2.5 transition hover:border-[#8186fb]">
            <span className={"rounded-full px-2 py-0.5 text-[11px] font-semibold " + (alert.severity === "critical" ? "bg-red-400 text-[#291321]" : alert.severity === "high" ? "bg-yellow-400 text-[#2f250e]" : "bg-[#575c83] text-white")}>{alert.severity}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-white">{alert.packageName}</p><p className="truncate text-[11px] text-[#9ea6c7]">{alert.summary}</p></div>
            <ArrowUpRight className="size-4 shrink-0 text-[#b6bde1]" />
          </a>) : <div className="rounded-xl border border-[#333852] bg-[#22253c] px-3 py-4 text-xs text-[#acb4d0]">{state === "healthy" ? "Nenhum alerta aberto encontrado." : "Vulnerabilidades ainda não verificadas."}</div>}
        </div>
      </div>
      {insight?.errors.length ? <p className="mt-3 text-[11px] leading-5 text-amber-200">{insight.errors[0]}</p> : null}
      {scan?.status === "error" && <p role="alert" className="mt-3 text-xs leading-5 text-red-300">{scan.message}</p>}
      {pending && <p className="mt-3 flex items-center gap-2 text-xs text-[#c6c8ff]"><LoaderCircle className="size-3 animate-spin" /> Relatório em processamento. Clique novamente se a consulta demorar.</p>}
      <div className="mt-auto flex items-end justify-between gap-3 pt-6">
        <p className="text-xs leading-5 text-[#a7aec7]">Last scan: {date(scan?.scannedAt)}<span className="block">Commit: {date(insight?.latestCommitAt)}</span></p>
        <Button onClick={() => onScan(repo.fullName)} size="sm" className="h-10 bg-[#8285ff] px-4 text-[#12142e] hover:bg-[#9b9eff]" disabled={!selected}>
          {pending ? <><RefreshCw className="size-3" /> Check scan</> : <><Activity className="size-3" /> Scan Now</>}
        </Button>
      </div>
    </article>
  );
}

export function Dashboard() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [insights, setInsights] = useState<RepositoryInsight[]>([]);
  const [scans, setScans] = useState<Record<string, ScanState>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [viewer, setViewer] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(new Set<string>());
  const scanRef = useRef<Record<string, ScanState>>({});

  const refresh = useCallback(async (repos: Repository[], names: string[]) => {
    if (names.length === 0) { setInsights([]); return; }
    setChecking(true);
    try {
      const chosen = repos.filter((repo) => names.includes(repo.fullName)).slice(0, LIMIT);
      const response = await readJson<OverviewResponse>("/api/github/overview", posted({
        repositories: chosen.map((repo) => ({ fullName: repo.fullName, defaultBranch: repo.defaultBranch })),
      }));
      setInsights(response.inspections);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Falha na consulta."); }
    finally { setChecking(false); }
  }, []);

  const scanOne = useCallback(async (name: string) => {
    if (inFlight.current.has(name)) return;
    inFlight.current.add(name);
    const previous = scanRef.current[name];
    const reportId = previous?.status === "pending" ? previous.reportId : undefined;
    const update = (value: ScanState) => {
      scanRef.current = { ...scanRef.current, [name]: value };
      setScans(scanRef.current);
    };
    update({ status: "pending", reportId });
    try {
      const response = await readJson<SbomResponse>("/api/github/sbom", posted({ fullName: name, ...(reportId ? { reportId } : {}) }));
      if (response.status === "ready") update({ status: "ready", summary: response.summary, scannedAt: new Date().toISOString() });
      else if (response.status === "pending") update({ status: "pending", reportId: response.reportId });
      else update({ status: "error", message: response.message });
    } catch (e) { update({ status: "error", message: e instanceof Error ? e.message : "Falha na consulta do SBOM." }); }
    finally { inFlight.current.delete(name); }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const response = await readJson<RepositoriesResponse>("/api/github/repositories");
        if (!mounted) return;
        setRepositories(response.repositories);
        setViewer(response.viewer);
        let saved: unknown = null;
        try { saved = JSON.parse(localStorage.getItem(STORAGE) ?? "null") as unknown; } catch { saved = null; }
        const names = new Set(response.repositories.map((repo) => repo.fullName));
        const valid = Array.isArray(saved) ? saved.filter((v): v is string => typeof v === "string" && names.has(v)).slice(0, LIMIT) : [];
        const selectedNames = valid.length ? valid : response.repositories.slice(0, 3).map((repo) => repo.fullName);
        setSelected(selectedNames);
        void refresh(response.repositories, selectedNames);
      } catch (e) { if (mounted) setError(e instanceof Error ? e.message : "Falha ao conectar."); }
      finally { if (mounted) setLoading(false); }
    })();
    return () => { mounted = false; };
  }, [refresh]);

  function toggle(name: string) {
    const next = selected.includes(name) ? selected.filter((v) => v !== name) : selected.length < LIMIT ? [...selected, name] : selected;
    setSelected(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));
    void refresh(repositories, next);
  }

  const insightMap = useMemo(() => new Map(insights.map((insight) => [insight.fullName, insight])), [insights]);
  const visible = repositories.filter((repo) => selected.includes(repo.fullName)
    && (repo.fullName.toLowerCase().includes(query.toLowerCase()) || (repo.description ?? "").toLowerCase().includes(query.toLowerCase()))
    && (filter === "all" || securityStatus(insightMap.get(repo.fullName)) === filter));
  const alertCount = insights.reduce((total, value) => total + (value.alerts ?? 0), 0);
  const incomplete = selected.some((name) => !insightMap.get(name) || insightMap.get(name)?.alerts === null || insightMap.get(name)?.truncatedAlerts);
  const scanned = Object.values(scans).filter((scan) => scan.status === "ready").length;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  return (
    <div className="min-h-screen bg-[#101225] px-4 py-7 text-white sm:px-7 lg:px-10">
      <header className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-4 pb-9">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-[#8084ff] text-[#15172d]"><ShieldCheck className="size-6" /></span>
          <div><h1 className="text-2xl font-bold tracking-tight">sitecare<span className="text-[#8589ff]">.</span></h1><p className="text-xs text-[#929ab9]">Dependency intelligence / {viewer || "GitHub"}</p></div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="border-[#454a68] bg-[#1c2038] text-white hover:bg-[#303551]" disabled={checking} onClick={() => void refresh(repositories, selected)}><RefreshCw className={"size-4 " + (checking ? "animate-spin" : "")} /> Refresh alerts</Button>
          <Button variant="outline" className="border-[#454a68] bg-[#1c2038] text-white hover:bg-[#303551]" onClick={() => void logout()}><LogOut className="size-4" /> Sair</Button>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px]">
        <div className="rounded-2xl border border-[#323d62] bg-gradient-to-r from-[#1a2240] to-[#1c2037] p-5 sm:p-6">
          <div className="flex flex-wrap justify-between gap-3">
            <p className="flex items-center gap-3 text-sm text-[#bac3da]"><span className="rounded-full border border-[#4b5b8b] bg-[#242e54] px-3 py-1 font-semibold text-[#a9bcff]">MVP</span><strong className="text-white">{selected.length} / {LIMIT}</strong> repositories selected <span className="text-[#747d9c]">({repositories.length} available)</span></p>
            <span className="inline-flex items-center gap-2 rounded-lg border border-[#304c49] bg-[#233a38] px-3 py-1.5 text-xs text-[#9de0b5]"><Check className="size-3.5" /> Manual scanning enabled</span>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#323752]"><div className="h-full rounded-full bg-[#8589ff]" style={{ width: (100 * selected.length / LIMIT) + "%" }} /></div>
          <div className="mt-4 flex flex-wrap gap-5 text-xs text-[#a8b1cf]"><span>{scanned} relatórios SBOM concluídos</span><span>{alertCount}{incomplete ? "+" : ""} alertas abertos consultados</span><span>{incomplete ? "Algumas verificações indisponíveis" : "Verificações de alertas completas"}</span></div>
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <div className="relative w-full max-w-md"><Search className="absolute left-3 top-3 size-4 text-[#909ab9]" /><Input className="border-[#363b56] bg-[#1a1d33] pl-10 text-white placeholder:text-[#8e96b0]" placeholder="Search repositories..." value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <select aria-label="Filtrar por status" value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="h-10 rounded-lg border border-[#363b56] bg-[#1a1d33] px-4 text-sm text-[#d9def2]">
            <option value="all">All Scores</option><option value="attention">Com alertas</option><option value="healthy">Sem alertas</option><option value="unavailable">Não verificados</option>
          </select>
          <details className="relative">
            <summary className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#363b56] bg-[#1a1d33] px-4 text-sm text-[#d9def2]">Select repos <ChevronDown className="size-4" /></summary>
            <div className="absolute right-0 z-20 mt-2 max-h-80 w-72 overflow-y-auto rounded-xl border border-[#414660] bg-[#22253e] p-3 shadow-2xl">
              {repositories.map((repo) => <label key={repo.fullName} className="flex cursor-pointer items-center gap-2 rounded-lg p-2 text-xs hover:bg-[#323751]"><input type="checkbox" className="accent-[#898cff]" checked={selected.includes(repo.fullName)} disabled={!selected.includes(repo.fullName) && selected.length >= LIMIT} onChange={() => toggle(repo.fullName)} /><span className="truncate">{repo.fullName}</span></label>)}
            </div>
          </details>
        </div>
        {error && <p role="alert" className="mt-5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {loading && <p className="mt-10 flex items-center gap-3 text-sm text-[#afb8d6]"><LoaderCircle className="size-4 animate-spin" /> Carregando repositórios...</p>}
        {!loading && selected.length === 0 && <p className="mt-10 text-sm text-[#afb8d6]">Selecione repositórios em Select repos para começar.</p>}
        {!loading && selected.length > 0 && visible.length === 0 && <p className="mt-10 text-sm text-[#afb8d6]">Nenhum repositório corresponde ao filtro.</p>}
        <div className="mt-8 grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((repo) => <RepositoryCard key={repo.id} repo={repo} insight={insightMap.get(repo.fullName)} scan={scans[repo.fullName]} selected={selected.includes(repo.fullName)} onSelect={toggle} onScan={(name) => void scanOne(name)} />)}
        </div>
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-[#32364e] pt-5 text-xs text-[#949bb7]"><span>SiteCare MVP · SPDX / GitHub Dependency Graph</span><a href="https://github.com" target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[#b7bcff]"><Github className="size-4" /> GitHub <ArrowUpRight className="size-3" /></a></footer>
      </main>
    </div>
  );
}
