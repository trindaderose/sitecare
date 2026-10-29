"use client";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertCircle, ArrowRight, ArrowUpRight,
  CheckCircle2, ChevronDown, CircleHelp, Clock3, ExternalLink,
  GitBranch, Github, LayoutDashboard, LoaderCircle, LockKeyhole,
  LogOut, Menu, RefreshCw, Search, Settings2, Shield, ShieldAlert,
  ShieldCheck, SlidersHorizontal, X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDate, relativeDate } from "@/lib/utils";
import type { OverviewResponse, RepositoriesResponse, Repository, RepositoryInsight, WorkflowState } from "@/types/github";

type Tab = "overview" | "repositories" | "settings";
const STORAGE_KEY = "sitecare:selected-repositories:v1";
const MAX_REPOS = 12;

async function getJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body: unknown = await response.json();
  if (!response.ok) {
    const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error : "Não foi possível concluir a requisição.";
    throw new Error(message);
  }
  return body as T;
}

function workflowLabel(state: WorkflowState): string {
  switch (state) {
    case "success": return "Sucesso";
    case "failure": return "Falhou";
    case "pending": return "Em execução";
    case "neutral": return "Finalizado";
    case "none": return "Sem workflows";
    default: return "Indisponível";
  }
}

function workflowVariant(state: WorkflowState): "success" | "danger" | "warning" | "muted" {
  if (state === "success") return "success";
  if (state === "failure") return "danger";
  if (state === "pending") return "warning";
  return "muted";
}

function Symbol({ children, danger = false }: { children: React.ReactNode; danger?: boolean }) {
  return <span className={"flex size-9 shrink-0 items-center justify-center rounded-xl " + (danger ? "bg-[#fff0eb] text-[#b05a3c]" : "bg-[#edf4ee] text-[#487660]")}>{children}</span>;
}

function RepoAvatar({ name }: { name: string }) {
  return <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#e6ece8] bg-[#f2f6f2] text-xs font-bold uppercase text-[#4b6b5a]">{name.slice(0, 2)}</div>;
}

function StatusCell({ insight }: { insight?: RepositoryInsight }) {
  if (!insight) return <Badge variant="muted">Aguardando</Badge>;
  if (insight.workflow.state === "failure" || (insight.alerts !== null && insight.alerts > 0)) return <Badge variant="danger">Atenção</Badge>;
  if (insight.security.state !== "available" || insight.workflow.state === "unknown") return <Badge variant="warning">Verificar acesso</Badge>;
  if (insight.workflow.state === "pending") return <Badge variant="warning">Em execução</Badge>;
  if (insight.truncatedAlerts) return <Badge variant="warning">Mais alertas</Badge>;
  return <Badge variant="success">Sem alertas</Badge>;
}

export function Dashboard() {
  const [tab, setTab] = useState<Tab>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [viewer, setViewer] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [insights, setInsights] = useState<RepositoryInsight[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [inspectionError, setInspectionError] = useState("");
  const [query, setQuery] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const refresh = useCallback(async (repos: Repository[], names: string[]) => {
    const chosen = repos.filter((repo) => names.includes(repo.fullName)).slice(0, MAX_REPOS);
    if (chosen.length === 0) {
      setInsights([]);
      setCheckedAt(null);
      setInspectionError("");
      return;
    }
    setChecking(true);
    setInspectionError("");
    try {
      const data = await getJson<OverviewResponse>("/api/github/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositories: chosen.map(({ fullName, defaultBranch }) => ({ fullName, defaultBranch })) }),
      });
      setInsights(data.inspections);
      setCheckedAt(data.checkedAt);
    } catch (failure) {
      setInspectionError(failure instanceof Error ? failure.message : "Erro ao atualizar verificações.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await getJson<RepositoriesResponse>("/api/github/repositories");
        if (!active) return;
        setRepositories(data.repositories);
        setViewer(data.viewer);
        let stored: unknown = null;
        try { stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as unknown; } catch { stored = null; }
        const saved = Array.isArray(stored)
          ? stored.filter((value): value is string => typeof value === "string").slice(0, MAX_REPOS)
          : [];
        const available = new Set(data.repositories.map((repo) => repo.fullName));
        const initial = saved.filter((name) => available.has(name));
        const effective = initial.length ? initial : data.repositories.slice(0, 5).map((repo) => repo.fullName);
        setSelected(effective);
        await refresh(data.repositories, effective);
      } catch (failure) {
        if (active) setError(failure instanceof Error ? failure.message : "Erro ao carregar repositórios.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [refresh]);

  function toggleRepository(name: string) {
    const next = selected.includes(name)
      ? selected.filter((value) => value !== name)
      : selected.length < MAX_REPOS ? [...selected, name] : selected;
    if (next === selected) return;
    setSelected(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setInsights([]);
    setCheckedAt(null);
    setInspectionError("");
    void refresh(repositories, next);
  }

  async function logout() {
    try { await fetch("/api/auth/logout", { method: "POST" }); }
    finally { window.location.assign("/login"); }
  }

  const selectedRepos = useMemo(() => repositories.filter((repo) => selected.includes(repo.fullName)), [repositories, selected]);
  const insightMap = useMemo(() => new Map(insights.map((insight) => [insight.fullName, insight])), [insights]);
  const displayed = useMemo(() => (tab === "overview" ? selectedRepos : repositories)
    .filter((repo) => (!onlySelected || selected.includes(repo.fullName)) && (repo.fullName.toLowerCase().includes(query.toLowerCase()) || (repo.description ?? "").toLowerCase().includes(query.toLowerCase()))),
  [tab, selectedRepos, repositories, onlySelected, selected, query]);

  const stats = useMemo(() => {
    let alertCount = 0;
    let alertSources = 0;
    let failures = 0;
    let succeeded = 0;
    let unknown = 0;
    let securityUnavailable = 0;
    let workflowUnavailable = 0;
    let withoutWorkflows = 0;
    for (const repo of selectedRepos) {
      const insight = insightMap.get(repo.fullName);
      if (!insight) { unknown += 1; continue; }
      if (insight.alerts !== null) { alertCount += insight.alerts; alertSources += 1; }
      if (insight.security.state !== "available") securityUnavailable += 1;
      if (insight.workflow.state === "unknown") workflowUnavailable += 1;
      if (insight.workflow.state === "none") withoutWorkflows += 1;
      if (insight.workflow.state === "failure") failures += 1;
      if (insight.workflow.state === "success") succeeded += 1;
      if (insight.alerts === null || insight.workflow.state === "unknown") unknown += 1;
    }
    return { alertCount, alertSources, failures, succeeded, unknown, securityUnavailable, workflowUnavailable, withoutWorkflows };
  }, [selectedRepos, insightMap]);

  const incomplete = selectedRepos.some((repo) => !insightMap.has(repo.fullName));

  return (
    <div className="min-h-screen bg-[#f8faf8] text-[#273a32] lg:flex">
      {menuOpen && <button aria-label="Fechar menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 bg-black/25 lg:hidden" />}
      <aside className={"fixed inset-y-0 left-0 z-40 flex w-[245px] flex-col border-r border-[#e7ece9] bg-white px-4 py-6 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 " + (menuOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="mb-11 flex items-center gap-2 px-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-[#19372e] text-white"><ShieldCheck className="size-5" /></span>
          <span className="text-xl font-bold tracking-[-0.06em] text-[#1b3b2c]">sitecare<span className="text-[#85a797]">.</span></span>
          <button className="ml-auto lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Fechar menu"><X className="size-5" /></button>
        </div>
        <div className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#a3aea6]">Workspace</div>
        <nav className="space-y-1" aria-label="Navegação principal">
          {[
            { key: "overview" as const, label: "Visão geral", icon: LayoutDashboard },
            { key: "repositories" as const, label: "Repositórios", icon: GitBranch },
            { key: "settings" as const, label: "Configurações", icon: Settings2 },
          ].map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => { setTab(key); setMenuOpen(false); setQuery(""); setOnlySelected(false); }}
              className={"flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors " + (tab === key ? "bg-[#edf4ef] font-semibold text-[#2a5540]" : "text-[#718078] hover:bg-[#f4f7f5]")}>
              <Icon className="size-4" /><span>{label}</span>
              {key === "repositories" && <span className="ml-auto text-xs text-[#a2afa7]">{repositories.length}</span>}
            </button>
          ))}
        </nav>
        <div className="mt-10 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#a3aea6]">Status</div>
        <div className="mt-4 flex items-center gap-2 px-3 text-xs text-[#75857b]">
          <span className={"size-2 rounded-full " + (error ? "bg-[#d78f62]" : "bg-[#75b08c]")} />
          {error ? "Conexão indisponível" : "GitHub conectado"}
        </div>
        <div className="mt-auto rounded-xl border border-[#e8eeea] bg-[#f7faf7] p-3">
          <div className="flex items-center gap-3">
            <RepoAvatar name={viewer || "GH"} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#2c4738]">{viewer || "GitHub"}</p>
              <p className="text-[11px] text-[#94a297]">Workspace privado</p>
            </div>
            <ChevronDown className="size-4 text-[#8f9c93]" />
          </div>
          <button onClick={() => void logout()} className="mt-3 flex w-full cursor-pointer items-center gap-2 border-t border-[#e2e9e3] pt-3 text-xs text-[#76897c] hover:text-[#b84343]">
            <LogOut className="size-3.5" /> Sair do painel
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex h-[74px] items-center justify-between border-b border-[#e8eee9] bg-white px-5 sm:px-9">
          <div className="flex items-center gap-3 text-xs text-[#89998e]">
            <button aria-label="Abrir menu" onClick={() => setMenuOpen(true)} className="lg:hidden"><Menu className="size-5" /></button>
            Workspace <span className="text-[#c2ccc4]">/</span>
            <span className="font-medium text-[#364e40]">{tab === "overview" ? "Visão geral" : tab === "repositories" ? "Repositórios" : "Configurações"}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-xs text-[#91a095] sm:inline-flex"><span className="size-1.5 rounded-full bg-[#79b08b]" /> MVP privado</span>
            <a href="https://github.com" target="_blank" rel="noreferrer" aria-label="Abrir GitHub" className="rounded-lg border border-[#e9eeeb] p-2 text-[#627568] hover:bg-[#f6faf7]"><Github className="size-4" /></a>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] space-y-8 px-5 py-9 sm:px-9 lg:py-11">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#85a394]">SiteCare / Monitoramento</p>
              <h1 className="text-[31px] font-semibold tracking-[-0.055em] text-[#203b2d] sm:text-[36px]">
                {tab === "overview" ? "Visão geral" : tab === "repositories" ? "Seus repositórios" : "Configurações"}
              </h1>
              <p className="mt-2 text-sm text-[#8b998e]">
                {tab === "overview" ? "Acompanhe a saúde e a atividade dos seus projetos." : tab === "repositories" ? "Selecione os projetos que deseja monitorar." : "Informações da integração e limites do MVP."}
              </p>
            </div>
            {tab !== "settings" && <Button variant="outline" disabled={checking || loading || selectedRepos.length === 0}
              onClick={() => void refresh(repositories, selected)}>
              {checking ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} {checking ? "Verificando" : "Atualizar"}
            </Button>}
          </div>

          {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#a33d3d]"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div>}
          {inspectionError && <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-[#93651b]"><AlertCircle className="mt-0.5 size-4 shrink-0" />{inspectionError}</div>}

          {tab === "overview" && <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { title: "Projetos monitorados", value: selectedRepos.length.toString(), hint: "de " + repositories.length + " disponíveis", icon: GitBranch, alert: false },
                { title: "Alertas de segurança", value: incomplete || stats.alertSources < selectedRepos.length ? stats.alertCount + "*" : String(stats.alertCount), hint: "em " + stats.alertSources + " projeto(s) verificados", icon: ShieldAlert, alert: stats.alertCount > 0 },
                { title: "Builds com falha", value: stats.workflowUnavailable || incomplete ? stats.failures + "*" : String(stats.failures), hint: "execuções do GitHub Actions", icon: Activity, alert: stats.failures > 0 },
                { title: "Verificações pendentes", value: String(stats.unknown), hint: "dados não acessíveis ou não consultados", icon: CircleHelp, alert: stats.unknown > 0 },
              ].map(({ title, value, hint, icon: Icon, alert }) => (
                <Card key={title}>
                  <CardContent className="pt-5">
                    <div className="flex items-start justify-between"><span className="text-xs font-medium text-[#819087]">{title}</span><Symbol danger={alert}><Icon className="size-4" /></Symbol></div>
                    <div className="mt-4 text-[36px] font-semibold tracking-[-0.06em] text-[#233f31]">{loading ? "…" : value}</div>
                    <p className="mt-1 text-xs text-[#a0aba3]">{hint}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            {selectedRepos.length > 0 && stats.alertSources < selectedRepos.length && <p className="-mt-5 text-xs text-[#9a8261]">* Contagem parcial: confira se Dependabot alerts está habilitado e se seu token tem a permissão de leitura. Ausência de acesso não significa ausência de vulnerabilidades.</p>}
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
              <section className="min-w-0 space-y-4">
                <div className="flex items-center justify-between"><h2 className="text-base font-semibold tracking-tight text-[#2a4235]">Projetos em acompanhamento</h2><button onClick={() => setTab("repositories")} className="flex cursor-pointer items-center gap-1 text-xs font-medium text-[#4c765c] hover:underline">Gerenciar <ArrowRight className="size-3" /></button></div>
                <RepositoryTable repositories={displayed} insights={insightMap} selected={selected} onToggle={toggleRepository} expanded={expanded} onExpand={setExpanded} mode="overview" loading={loading || checking && insights.length === 0} />
              </section>
              <section className="space-y-4">
                <h2 className="text-base font-semibold tracking-tight text-[#2a4235]">Resumo da operação</h2>
                <Card>
                  <CardContent className="space-y-5 pt-5">
                    <div className="flex items-center gap-3"><Symbol><CheckCircle2 className="size-4" /></Symbol><div><p className="text-sm font-medium text-[#3d5446]">{stats.succeeded} build(s) com sucesso</p><p className="mt-1 text-xs text-[#9aa79d]">Última execução consultada</p></div></div>
                    <div className="h-px bg-[#edf1ee]" />
                    <div className="flex items-center gap-3"><Symbol danger={stats.failures > 0}><AlertCircle className="size-4" /></Symbol><div><p className="text-sm font-medium text-[#3d5446]">{stats.failures} build(s) com falha</p><p className="mt-1 text-xs text-[#9aa79d]">Necessitam revisão</p></div></div>
                    <div className="h-px bg-[#edf1ee]" />
                    <div className="flex items-center gap-3"><Symbol><CircleHelp className="size-4" /></Symbol><div><p className="text-sm font-medium text-[#3d5446]">{stats.withoutWorkflows} projeto(s) sem execuções</p><p className="mt-1 text-xs text-[#9aa79d]">GitHub Actions não registra deploys externos automaticamente</p></div></div>
                    <div className="h-px bg-[#edf1ee]" />
                    <div className="flex items-center gap-3"><Symbol><Clock3 className="size-4" /></Symbol><div><p className="text-sm font-medium text-[#3d5446]">Última verificação</p><p className="mt-1 text-xs text-[#9aa79d]">{checkedAt ? formatDate(checkedAt) : "Ainda não realizada"}</p></div></div>
                  </CardContent>
                </Card>
                <div className="rounded-2xl border border-[#dbe9df] bg-[#eff6f0] p-5">
                  <Shield className="mb-3 size-5 text-[#53816a]" />
                  <h3 className="text-sm font-semibold text-[#34533e]">Monitoramento sob demanda</h3>
                  <p className="mt-2 text-xs leading-6 text-[#779180]">Os dados são consultados ao abrir o painel ou clicar em Atualizar. Para verificações automáticas será necessário configurar agendamento e persistência.</p>
                </div>
              </section>
            </div>
          </>}

          {tab === "repositories" && <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6ece8] bg-white p-4">
              <div className="relative w-full max-w-sm"><Search className="absolute left-3 top-3 size-4 text-[#9eaca2]" /><Input className="pl-10" placeholder="Buscar repositórios..." value={query} onChange={(event) => setQuery(event.target.value)} /></div>
              <button onClick={() => setOnlySelected(!onlySelected)} className={"inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs " + (onlySelected ? "border-[#b5ccbc] bg-[#eaf4ed] text-[#416a4c]" : "border-[#e5ebe6] text-[#708177]")}><SlidersHorizontal className="size-3.5" /> {onlySelected ? "Exibindo selecionados" : "Todos os repositórios"}</button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-[#74857a]">{selected.length} de {MAX_REPOS} projetos selecionados</p>
              <p className="text-xs text-[#9aa89f]">A seleção é salva neste navegador</p>
            </div>
            <RepositoryTable repositories={displayed} insights={insightMap} selected={selected} onToggle={toggleRepository} expanded={expanded} onExpand={setExpanded} mode="repositories" loading={loading} />
            <p className="text-xs text-[#9aa89f]">A listagem é limitada aos 100 primeiros repositórios retornados pelo GitHub. O MVP não pagina resultados.</p>
          </>}

          {tab === "settings" && <div className="grid max-w-3xl gap-5">
            <Card><CardHeader><CardTitle>Integração GitHub</CardTitle></CardHeader><CardContent className="mt-4 space-y-4">
              <div className="flex items-center justify-between border-b border-[#edf1ee] pb-4 text-sm"><span className="text-[#87958b]">Conta conectada</span><span className="font-semibold">{viewer || "Não carregada"}</span></div>
              <div className="flex items-center justify-between border-b border-[#edf1ee] pb-4 text-sm"><span className="text-[#87958b]">Autenticação GitHub</span><Badge variant="default">Token no servidor</Badge></div>
              <div className="flex items-center justify-between text-sm"><span className="text-[#87958b]">Repositórios selecionados</span><span className="font-semibold">{selected.length} / {MAX_REPOS}</span></div>
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Privacidade e escopo</CardTitle></CardHeader><CardContent className="mt-3 space-y-3 text-sm leading-6 text-[#758479]">
              <p><LockKeyhole className="mr-2 inline size-4" />A senha do painel e o token GitHub ficam no ambiente do servidor. Nunca coloque estes valores em variáveis NEXT_PUBLIC_.</p>
              <p>Esta versão é para uso individual. Não inclui autenticação por conta GitHub, multiusuários, banco de dados, notificações ou verificações programadas.</p>
              <p>O número de alertas considera no máximo 100 registros por repositório; se houver mais, o painel indica contagem incompleta.</p>
              <p>A configuração do Cloudflare Workers permanece manual e documentada no README.</p>
            </CardContent></Card>
          </div>}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8eee9] pt-6 text-xs text-[#a0aca2]"><span>SiteCare MVP · Dados fornecidos pela API do GitHub</span><span>Verificações manuais · Sem histórico persistente</span></footer>
        </main>
      </div>
    </div>
  );
}

function RepositoryTable({
  repositories, insights, selected, onToggle, expanded, onExpand, mode, loading,
}: {
  repositories: Repository[];
  insights: Map<string, RepositoryInsight>;
  selected: string[];
  onToggle: (name: string) => void;
  expanded: string | null;
  onExpand: (name: string | null) => void;
  mode: "overview" | "repositories";
  loading: boolean;
}) {
  return <Card className="overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[660px] border-collapse text-left">
        <thead className="border-b border-[#eef1ed] bg-[#fbfcfb] text-[11px] text-[#9ba99d]">
          <tr>
            {mode === "repositories" && <th className="w-12 px-5 py-4 font-medium">Selecionar</th>}
            <th className="px-5 py-4 font-medium">Repositório</th>
            <th className="px-3 py-4 font-medium">Último commit</th>
            <th className="px-3 py-4 font-medium">Build</th>
            <th className="px-3 py-4 font-medium">Status</th>
            <th className="w-12 px-4 py-4" aria-label="Expandir" />
          </tr>
        </thead>
        <tbody>
          {repositories.map((repo) => {
            const insight = insights.get(repo.fullName);
            const isExpanded = expanded === repo.fullName;
            return <Fragment key={repo.fullName}>
              <tr className="border-b border-[#f1f3f0] hover:bg-[#fbfdfb]">
                {mode === "repositories" && <td className="px-5 py-4"><input type="checkbox" aria-label={"Monitorar " + repo.fullName} checked={selected.includes(repo.fullName)} disabled={!selected.includes(repo.fullName) && selected.length >= MAX_REPOS} onChange={() => onToggle(repo.fullName)} className="size-4 accent-[#3f7757]" /></td>}
                <td className="px-5 py-4"><div className="flex items-center gap-3"><RepoAvatar name={repo.name} /><div className="min-w-0"><a target="_blank" rel="noreferrer" href={repo.url} className="flex items-center gap-1 text-xs font-semibold text-[#324b3d] hover:underline">{repo.name}<ExternalLink className="size-3 text-[#a4b0a7]" /></a><p className="mt-1 max-w-[170px] truncate text-[11px] text-[#9aa99d]">{repo.owner} · {repo.private ? "Privado" : "Público"}</p></div></div></td>
                <td className="whitespace-nowrap px-3 py-4 text-xs text-[#78887c]">{insight ? relativeDate(insight.latestCommitAt) : "Não verificado"}</td>
                <td className="px-3 py-4"><Badge variant={workflowVariant(insight?.workflow.state ?? "unknown")}>{workflowLabel(insight?.workflow.state ?? "unknown")}</Badge></td>
                <td className="px-3 py-4"><StatusCell insight={insight} /></td>
                <td className="px-4 py-4"><button onClick={() => onExpand(isExpanded ? null : repo.fullName)} aria-label={"Detalhes de " + repo.fullName} aria-expanded={isExpanded} className="cursor-pointer rounded-md p-1 hover:bg-[#eef3ee]"><ChevronDown className={"size-4 text-[#8b9d90] transition-transform " + (isExpanded ? "rotate-180" : "")} /></button></td>
              </tr>
              {isExpanded && <tr className="border-b border-[#edf1ee] bg-[#f8faf8]"><td colSpan={mode === "repositories" ? 6 : 5} className="px-5 py-5"><div className="grid gap-5 md:grid-cols-2">
                <div><p className="text-xs font-semibold text-[#39503f]">Atividade</p><p className="mt-3 text-xs text-[#829083]">Último commit: {insight ? formatDate(insight.latestCommitAt) : "Não verificado"}</p><p className="mt-2 break-words text-xs text-[#596b5d]">{insight?.latestCommitMessage ?? "Mensagem não disponível"}</p><p className="mt-3 text-xs text-[#829083]">Branch: {repo.defaultBranch}</p>{insight?.workflow.url && <a className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#4b785b] hover:underline" href={insight.workflow.url} target="_blank" rel="noreferrer">Abrir workflow <ArrowUpRight className="size-3" /></a>}</div>
                <div><p className="text-xs font-semibold text-[#39503f]">Segurança</p><p className="mt-3 text-xs text-[#829083]">{insight?.alerts === null || !insight ? "Alertas indisponíveis" : (insight.truncatedAlerts ? "Pelo menos " : "") + insight.alerts + " alerta(s) aberto(s)"}</p>{insight?.topAlerts.map((alert) => <a href={alert.url} target="_blank" rel="noreferrer" key={alert.number} className="mt-2 flex items-start gap-2 text-xs text-[#687968] hover:underline"><span className="font-semibold uppercase text-[#a2603e]">{alert.severity}</span><span>{alert.packageName}: {alert.summary}</span></a>)}{insight?.errors.map((message) => <p key={message} className="mt-2 text-xs text-[#af7550]">{message}</p>)}{insight?.security.state === "access_required" && <a href={"https://github.com/" + repo.fullName + "/settings/security_analysis"} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#4b785b] hover:underline">Conferir segurança no GitHub <ExternalLink className="size-3" /></a>}</div>
              </div></td></tr>}
            </Fragment>;
          })}
        </tbody>
      </table>
    </div>
    {loading && <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#859789]"><LoaderCircle className="size-4 animate-spin" /> Consultando o GitHub...</div>}
    {!loading && repositories.length === 0 && <div className="px-6 py-12 text-center text-sm text-[#8b9b90]">Nenhum repositório encontrado nesta visualização.</div>}
  </Card>;
}
