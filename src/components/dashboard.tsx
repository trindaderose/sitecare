"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	Activity,
	ArrowUpRight,
	ChevronDown,
	GitBranch,
	Github,
	LayoutDashboard,
	LoaderCircle,
	LogOut,
	Menu,
	PanelLeftClose,
	PanelLeftOpen,
	Package,
	RefreshCw,
	Search,
	Settings2,
	ShieldAlert,
	ShieldCheck,
	X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/theme-toggle";
import { securityScore as score, compareRepositoryRisk } from "@/lib/security-score";
import type {
	OverviewResponse,
	RepositoriesResponse,
	Repository,
	RepositoryInsight,
} from "@/types/github";
import type { SbomResponse, SbomSummary } from "@/types/sbom";
import type { NpmAuditResult } from "@/types/npm-audit";

type Scan = {
	status: "idle" | "pending" | "ready" | "error";
	reportId?: string;
	summary?: SbomSummary;
	message?: string;
	scannedAt?: string;
};
type Section = "overview" | "repositories" | "settings";
type Filter = "all" | "attention" | "healthy" | "unknown";
const KEY = "sitecare:selected-repositories:v1";
const LIMIT = 100;
const SIDEBAR_STORAGE = "sitecare:sidebar-collapsed";
const variants = {
  critical: "bg-[#ff2b3a]/10 text-[#c91829] dark:bg-[#ff2b3a]/15 dark:text-[#ff2b3a]",
  high: "bg-[#ff682c]/10 text-[#b9440c] dark:bg-[#ff682c]/15 dark:text-[#ff682c]",
  medium: "bg-[#ffb829]/15 text-[#845600] dark:bg-[#ffb829]/15 dark:text-[#ffb829]",
  low: "bg-[#beff50]/20 text-[#426c00] dark:bg-[#beff50]/15 dark:text-[#beff50]",
  unknown: "bg-[var(--sc-soft)] text-[var(--sc-muted)]",
} as const;

async function read<T>(url: string, init?: RequestInit): Promise<T> {
	const response = await fetch(url, { cache: "no-store", ...init });
	const body: unknown = await response.json();
	if (!response.ok) {
		const message =
			typeof body === "object" &&
			body !== null &&
			"error" in body &&
			typeof body.error === "string"
				? body.error
				: "Falha ao consultar a API.";
		throw new Error(message);
	}
	return body as T;
}
function post(body: object): RequestInit {
	return {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	};
}
function humanDate(value: string | null | undefined): string {
	if (!value) return "Não disponível";
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return "Não disponível";
	return parsed.toLocaleString("pt-BR", {
		dateStyle: "short",
		timeStyle: "short",
	});
}
function security(
	insight?: RepositoryInsight,
): "attention" | "healthy" | "unknown" {
	if (!insight || insight.alerts === null || insight.truncatedAlerts)
		return "unknown";
	return insight.alerts > 0 ? "attention" : "healthy";
}
function Pill({ value, label, type }: { value: number; label: string; type: keyof typeof variants }) {
  return <Badge variant="custom" className={variants[type]}>{label} <strong>{value}</strong></Badge>;
}
function Metric({
	title,
	value,
	hint,
	icon: Icon,
}: {
	title: string;
	value: string;
	hint: string;
	icon: typeof Package;
}) {
	return (
		<div className="sc-panel rounded-[20px] border p-4">
			<div className="flex items-start justify-between gap-2">
				<span className="text-xs text-(--sc-muted)">{title}</span>
				<Icon className="size-4 text-(--sc-muted)" />
			</div>
			<div className="mt-3 text-2xl font-semibold tracking-tight text-(--sc-text)">
				{value}
			</div>
			<p className="mt-1 text-[11px] text-(--sc-muted)">{hint}</p>
		</div>
	);
}
function DependencyGraph({ sbom }: { sbom: SbomSummary }) {
	const nodes = sbom.packages.slice(0, 20).map((pkg, index, all) => {
		const angle = (index * 2 * Math.PI) / all.length;
		return {
			...pkg,
			x: 175 + Math.cos(angle) * 115,
			y: 145 + Math.sin(angle) * 100,
		};
	});
	const positions = new Map(nodes.map((node) => [node.id, node]));
	return (
		<div className="mt-3 rounded-xl border border-(--sc-border) bg-(--sc-surface) p-3">
			<div className="mb-1 flex items-center justify-between text-xs">
				<strong>Dependency graph</strong>
				<span className="text-(--sc-muted)">SPDX</span>
			</div>
			{nodes.length ? (
				<svg
					viewBox="0 0 350 290"
					role="img"
					aria-label="Grafo das dependências documentadas no SPDX"
					className="mx-auto w-full max-w-[440px]"
				>
					{sbom.edges
						.filter(
							(edge) =>
								positions.has(edge.from) &&
								positions.has(edge.to),
						)
						.map((edge, index) => {
							const from = positions.get(edge.from);
							const to = positions.get(edge.to);
							return from && to ? (
								<line
									key={index}
									x1={from.x}
									y1={from.y}
									x2={to.x}
									y2={to.y}
									stroke="var(--sc-graph-edge)"
									strokeWidth="1"
								/>
							) : null;
						})}
					{nodes.map((node) => (
						<g key={node.id}>
							<circle
								cx={node.x}
								cy={node.y}
								r="5"
								fill="var(--sc-graph-node)"
							/>
							<text
								x={node.x}
								y={node.y - 10}
								fill="#d4d4d4"
								fontSize="8"
								textAnchor="middle"
							>
								{node.name.slice(0, 16)}
							</text>
						</g>
					))}
				</svg>
			) : (
				<p className="py-4 text-xs text-(--sc-muted)">
					Nenhuma relação encontrada.
				</p>
			)}
			<p className="text-[11px] text-(--sc-muted)">
				{nodes.length} de {sbom.total} dependências visualizadas. As
				arestas dependem das relações disponibilizadas pelo GitHub.
			</p>
		</div>
	);
}

export function Dashboard() {
	const [section, setSection] = useState<Section>("overview");
	const [mobileMenu, setMobileMenu] = useState(false);
	const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
	const [repos, setRepos] = useState<Repository[]>([]);
	const [viewer, setViewer] = useState("");
	const [selected, setSelected] = useState<string[]>([]);
	const [insights, setInsights] = useState<RepositoryInsight[]>([]);
	const [scans, setScans] = useState<Record<string, Scan>>({});
	const [audits, setAudits] = useState<Record<string, NpmAuditResult>>({});
	const [auditing, setAuditing] = useState<string | null>(null);
	const scanRef = useRef<Record<string, Scan>>({});
	const activeScan = useRef(new Set<string>());
	const [expanded, setExpanded] = useState<string | null>(null);
	const [filter, setFilter] = useState<Filter>("all");
	const [query, setQuery] = useState("");
	const [loading, setLoading] = useState(true);
	const [checking, setChecking] = useState(false);
	const [error, setError] = useState("");

	const syncMonitored = useCallback(async (names: string[]) => {
		try {
			const response = await fetch("/api/github/monitored", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ repositories: names }),
			});
			if (!response.ok) console.warn("SiteCare: failed to sync monitored repos", response.status);
		} catch (error) {
			console.warn("SiteCare: monitoring selection not synchronized", error);
		}
	}, []);

	const refresh = useCallback(
		async (available: Repository[], names: string[]) => {
			if (!names.length) {
				setInsights([]);
				return;
			}
			setChecking(true);
			try {
				const response = await read<OverviewResponse>(
					"/api/github/overview",
					post({
						repositories: available
							.filter((repo) => names.includes(repo.fullName))
							.slice(0, LIMIT)
							.map((repo) => ({
								fullName: repo.fullName,
								defaultBranch: repo.defaultBranch,
							})),
					}),
				);
				setInsights(response.inspections);
				setError("");
			} catch (cause) {
				setError(
					cause instanceof Error
						? cause.message
						: "Erro de consulta.",
				);
			} finally {
				setChecking(false);
			}
		},
		[],
	);

	const scanOne = useCallback(async (name: string) => {
		if (activeScan.current.has(name)) return;
		activeScan.current.add(name);
		const current = scanRef.current[name];
		const reportId =
			current?.status === "pending" ? current.reportId : undefined;
		const update = (next: Scan) => {
			scanRef.current = { ...scanRef.current, [name]: next };
			setScans(scanRef.current);
		};
		update({ status: "pending", reportId });
		try {
			const result = await read<SbomResponse>(
				"/api/github/sbom",
				post({ fullName: name, ...(reportId ? { reportId } : {}) }),
			);
			if (result.status === "ready")
				update({
					status: "ready",
					summary: result.summary,
					scannedAt: new Date().toISOString(),
				});
			else if (result.status === "pending")
				update({ status: "pending", reportId: result.reportId });
			else update({ status: "error", message: result.message });
		} catch (cause) {
			update({
				status: "error",
				message:
					cause instanceof Error
						? cause.message
						: "Falha no relatório.",
			});
		} finally {
			activeScan.current.delete(name);
		}
	}, []);

	useEffect(() => {
		let mounted = true;
		void (async () => {
			try {
				const result = await read<RepositoriesResponse>(
					"/api/github/repositories",
				);
				if (!mounted) return;
				setRepos(result.repositories);
				setViewer(result.viewer);
				let stored: unknown = null;
				try {
					stored = JSON.parse(
						localStorage.getItem(KEY) ?? "null",
					) as unknown;
				} catch {
					stored = null;
				}
				const available = new Set(
					result.repositories.map((repo) => repo.fullName),
				);
				const names = Array.isArray(stored)
					? stored
							.filter(
								(v): v is string =>
									typeof v === "string" && available.has(v),
							)
							.slice(0, LIMIT)
					: [];
				const initial = names.length
					? names
					: result.repositories
							.slice(0, 5)
							.map((repo) => repo.fullName);
				setSelected(initial);
				void refresh(result.repositories, initial);
			} catch (cause) {
				if (mounted)
					setError(
						cause instanceof Error
							? cause.message
							: "Falha ao carregar repositórios.",
					);
			} finally {
				if (mounted) setLoading(false);
			}
		})();
		return () => {
			mounted = false;
		};
	}, [refresh, syncMonitored]);

	const auditOne = useCallback(async (repo: Repository) => {
		setAuditing(repo.fullName);
		try {
			const result = await read<NpmAuditResult>(
				"/api/github/npm-audit",
				post({
					fullName: repo.fullName,
					defaultBranch: repo.defaultBranch,
				}),
			);
			setAudits((old) => ({ ...old, [repo.fullName]: result }));
		} catch (cause) {
			setAudits((old) => ({
				...old,
				[repo.fullName]: {
					status: "error",
					message:
						cause instanceof Error
							? cause.message
							: "Falha na auditoria.",
				},
			}));
		} finally {
			setAuditing(null);
		}
	}, []);

	const insightMap = useMemo(
		() => new Map(insights.map((item) => [item.fullName, item])),
		[insights],
	);
	const monitored = repos.filter((repo) => selected.includes(repo.fullName));
	const displayed = repos
		.filter(
			(repo) =>
				(section === "repositories" || selected.includes(repo.fullName)) &&
				(repo.fullName.toLowerCase().includes(query.toLowerCase()) ||
					(repo.description ?? "")
						.toLowerCase()
						.includes(query.toLowerCase())) &&
				(filter === "all" ||
					security(insightMap.get(repo.fullName)) === filter),
		)
		.sort((a, b) => compareRepositoryRisk(a, b, insightMap));
	const vulnerabilities = monitored.reduce(
		(sum, repo) => sum + (insightMap.get(repo.fullName)?.alerts ?? 0),
		0,
	);
	const incomplete = monitored.some(
		(repo) => security(insightMap.get(repo.fullName)) === "unknown",
	);
	const withFailures = monitored.filter(
		(repo) => insightMap.get(repo.fullName)?.workflow.state === "failure",
	).length;
	const completeScans = monitored.filter(
		(repo) => scans[repo.fullName]?.status === "ready",
	).length;
	const dependencyCount = monitored.reduce(
		(total, repo) => total + (scans[repo.fullName]?.summary?.total ?? 0),
		0,
	);

	function toggle(name: string) {
		const next = selected.includes(name)
			? selected.filter((item) => item !== name)
			: selected.length < LIMIT
				? [...selected, name]
				: selected;
		setSelected(next);
		localStorage.setItem(KEY, JSON.stringify(next));
		void syncMonitored(next);
		void refresh(repos, next);
	}


	useEffect(() => {
		try {
			setSidebarCollapsed(localStorage.getItem(SIDEBAR_STORAGE) === "true");
		} catch { /* Local storage may be disabled. */ }
	}, []);

	function toggleSidebar() {
		setSidebarCollapsed((previous) => {
			const next = !previous;
			try { localStorage.setItem(SIDEBAR_STORAGE, String(next)); } catch { /* ignore */ }
			return next;
		});
	}

	async function logout() {
		await fetch("/api/auth/logout", { method: "POST" });
		window.location.assign("/login");
	}

	return (
		<div className="sitecare-apple min-h-screen text-(--sc-text) lg:flex">
			{mobileMenu && (
				<button
					aria-label="Fechar menu"
					onClick={() => setMobileMenu(false)}
					className="fixed inset-0 z-30 bg-black/60 lg:hidden"
				/>
			)}
			<aside
				className={
					"sc-sidebar fixed inset-y-0 left-0 z-40 w-60 flex flex-col border-r border-(--sc-border) bg-(--sc-sidebar) p-4 transition-[width,transform] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 " +
					(sidebarCollapsed ? "lg:w-[72px] " : "lg:w-60 ") +
					(mobileMenu ? "translate-x-0" : "-translate-x-full")
				}
			>
				<div className="mb-9 flex items-center gap-3 px-2 py-1">
					<div className="flex size-9 items-center justify-center rounded-xl border border-(--sc-border) bg-(--sc-soft)">
						<ShieldCheck className="size-5" />
					</div>
					<div className={sidebarCollapsed ? "lg:hidden" : ""}>
						<strong className="text-sm tracking-tight">
							sitecare.
						</strong>
						<p className="text-[11px] text-(--sc-muted)">
							Security workspace
						</p>
					</div>
					<button
						onClick={() => setMobileMenu(false)}
						className="ml-auto lg:hidden"
					>
						<X className="size-4" />
					</button>
				</div>
				<p className={"mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-(--sc-muted) " + (sidebarCollapsed ? "lg:hidden" : "")}>
					Workspace
				</p>
				<nav className="space-y-1">
					{(
						[
							{
								key: "overview",
								text: "Dashboard",
								icon: LayoutDashboard,
							},
							{
								key: "repositories",
								text: "Repositories",
								icon: GitBranch,
							},
							{
								key: "settings",
								text: "Settings",
								icon: Settings2,
							},
						] as const
					).map(({ key, text, icon: Icon }) => (
						<button
							key={key}
							title={sidebarCollapsed ? text : undefined}
							aria-label={text}
							className={
								"flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-xs " + (sidebarCollapsed ? "lg:justify-center lg:px-2 " : "") +
								(section === key
									? "bg-(--sc-soft) font-semibold text-(--sc-text)"
									: "text-(--sc-muted) hover:bg-(--sc-soft) hover:text-(--sc-text)")
							}
							onClick={() => {
								setSection(key);
								setMobileMenu(false);
								setQuery("");
								setFilter("all");
							}}
						>
							<Icon className="size-4 shrink-0" />
							<span className={sidebarCollapsed ? "lg:hidden" : ""}>{text}</span>
						</button>
					))}
				</nav>
				<div className="mt-auto border-t border-(--sc-border) pt-4">
					<p className={"truncate px-3 text-xs font-semibold " + (sidebarCollapsed ? "lg:hidden" : "")}>
						{viewer || "GitHub"}
					</p>
					<p className={"mt-1 px-3 text-[11px] text-(--sc-muted) " + (sidebarCollapsed ? "lg:hidden" : "")}>
						Workspace privado
					</p>
					<button
						onClick={() => void logout()}
						className={"mt-4 flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs text-(--sc-muted) hover:bg-(--sc-soft) " + (sidebarCollapsed ? "lg:justify-center lg:px-2" : "")}
					>
						<LogOut className="size-4 shrink-0" /> <span className={sidebarCollapsed ? "lg:hidden" : ""}>Sair</span>
					</button>
				</div>
			</aside>
			<div className="min-w-0 flex-1">
				<header className="sc-border flex h-14 items-center justify-between border-b px-5 lg:px-7">
					<div className="flex items-center gap-3 text-xs">
            <button type="button" onClick={toggleSidebar} aria-label={sidebarCollapsed ? "Expandir barra lateral" : "Recolher barra lateral"} title={sidebarCollapsed ? "Expandir barra lateral" : "Recolher barra lateral"} className="hidden size-8 items-center justify-center rounded-lg hover:bg-(--sc-soft) lg:inline-flex">
              {sidebarCollapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
						<button
							onClick={() => setMobileMenu(true)}
							className="lg:hidden"
							aria-label="Abrir menu"
						>
							<Menu className="size-4" />
						</button>
						<span className="text-(--sc-muted)">
							Workspace
						</span>
						<span className="text-(--sc-muted)">/</span>
						<span>
							{section === "overview"
								? "Dashboard"
								: section === "repositories"
									? "Repositories"
									: "Settings"}
						</span>
					</div>
					<div className="flex items-center gap-3 text-xs text-(--sc-muted)">
						<ThemeToggle />
						<span className="hidden sm:inline">GitHub API</span>
						<Github className="size-4" />
					</div>
				</header>
				<main className="mx-auto max-w-[1500px] space-y-6 p-5 lg:p-7">
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div>
							<h1 className="text-xl font-semibold">
								{section === "overview"
									? "Dashboard"
									: section === "repositories"
										? "Repositories"
										: "Settings"}
							</h1>
							<p className="mt-1 text-xs text-(--sc-muted)">
								Segurança, dependências, builds e atividade dos
								repositórios.
							</p>
						</div>
						<Button
							onClick={() => void refresh(repos, selected)}
							disabled={checking || loading}
							variant="outline"
							size="sm"
							
						>
							{checking ? (
								<LoaderCircle className="size-3 animate-spin" />
							) : (
								<RefreshCw className="size-3" />
							)}
							Atualizar
						</Button>
					</div>
					{error && (
						<div
							role="alert"
							className="sc-error rounded-xl px-4 py-3 text-xs"
						>
							{error}
						</div>
					)}
					{section === "overview" && (
						<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
							<Metric
								title="Projetos monitorados"
								value={String(monitored.length)}
								hint={repos.length + " disponíveis"}
								icon={GitBranch}
							/>
							<Metric
								title="Alertas abertos"
								value={
									vulnerabilities + (incomplete ? "+" : "")
								}
								hint={
									incomplete
										? "Total parcial, faltam verificações"
										: "Dependabot"
								}
								icon={ShieldAlert}
							/>
							<Metric
								title="Builds com falha"
								value={String(withFailures)}
								hint="Última execução do GitHub Actions"
								icon={Activity}
							/>
							<Metric
								title="Dependências lidas"
								value={
									completeScans
										? String(dependencyCount)
										: "—"
								}
								hint={
									completeScans +
									" de " +
									monitored.length +
									" SBOMs carregados"
								}
								icon={Package}
							/>
						</div>
					)}
					{section === "settings" ? (
						<div className="max-w-2xl space-y-3 rounded-[20px] border border-(--sc-border) bg-(--sc-surface) p-5 text-xs leading-6 text-(--sc-muted)">
							<p>
								Conta:{" "}
								<strong className="text-(--sc-text)">
									{viewer}
								</strong>
							</p>
							<p>Token GitHub mantido somente no servidor.</p>
							<p>
								O Score é uma estimativa baseada em alertas, não
								uma avaliação oficial. O total de dependências e
								os pacotes desatualizados são verificados
								individualmente; nenhum número é inventado.
							</p>
							<p>
								Limite: {LIMIT} repositórios monitorados.
								Cloudflare D1 e automações ainda não foram
								configurados.
							</p>
						</div>
					) : (
						<>
							<div className="flex flex-wrap items-center gap-3">
								<div className="relative w-full max-w-xs">
									<Search className="absolute left-3 top-2.5 size-4 text-(--sc-muted)" />
									<Input
										placeholder="Pesquisar repositórios..."
										value={query}
										onChange={(event) =>
											setQuery(event.target.value)
										}
										className="h-9 border-(--sc-border) bg-(--sc-surface) pl-9 text-xs text-(--sc-text) placeholder:text-(--sc-muted)"
									/>
								</div>
								<select
									value={filter}
									onChange={(event) =>
										setFilter(event.target.value as Filter)
									}
									aria-label="Filtrar por segurança"
									className="h-9 rounded-xl border border-(--sc-border) bg-(--sc-surface) text-xs px-2"
								>
									<option value="all">Todos os status</option>
									<option value="attention">
										Com alertas
									</option>
									<option value="healthy">Sem alertas</option>
									<option value="unknown">
										Não verificados
									</option>
								</select>
								<span className="ml-auto text-xs text-(--sc-muted)">
									{selected.length} / {LIMIT} monitorados
								</span>
							</div>
							<div className="sc-panel overflow-hidden rounded-[20px] border">
								<div className="overflow-x-auto">
									<table className="w-full min-w-[830px] text-left text-xs">
										<thead className="sc-soft text-[11px] text-(--sc-muted)">
											<tr>
												<th className="w-10 px-4 py-3">
													{" "}
												</th>
												<th className="px-4 py-3 font-medium">
													Repositório
												</th>
												<th className="px-3 py-3 font-medium">
													Severidades
												</th>
												<th className="px-3 py-3 font-medium">
													Deps
												</th>
												<th className="px-3 py-3 font-medium">
													Outdated
												</th>
												<th className="px-3 py-3 font-medium">
													Score
												</th>
												<th className="px-3 py-3 font-medium">
													Build
												</th>
												<th className="px-3 py-3 font-medium">
													Último commit
												</th>
												<th className="w-10 px-3 py-3" />
											</tr>
										</thead>
										<tbody>
											{displayed.map((repo) => {
												const insight = insightMap.get(
													repo.fullName,
												);
												const scan =
													scans[repo.fullName];
												const sbom = scan?.summary;
												const sc = score(insight);
												const open =
													expanded === repo.fullName;
												return (
													<Row
														key={repo.fullName}
														repo={repo}
														insight={insight}
														scan={scan}
														sbom={sbom}
														sc={sc}
														open={open}
														selected={selected.includes(
															repo.fullName,
														)}
														select={() =>
															toggle(
																repo.fullName,
															)
														}
														toggle={() =>
															setExpanded(
																open
																	? null
																	: repo.fullName,
															)
														}
														scanNow={() =>
															void scanOne(
																repo.fullName,
															)
														}
														audit={
															audits[
																repo.fullName
															]
														}
														auditing={
															auditing ===
															repo.fullName
														}
														auditNow={() =>
															void auditOne(repo)
														}
														onImportAudit={(
															value,
														) =>
															setAudits(
																(old) => ({
																	...old,
																	[repo.fullName]:
																		value,
																}),
															)
														}
													/>
												);
											})}
										</tbody>
									</table>
								</div>
								{loading && (
									<p className="flex items-center gap-2 px-5 py-8 text-xs text-(--sc-muted)">
										<LoaderCircle className="size-4 animate-spin" />{" "}
										Carregando...
									</p>
								)}
								{!loading && !displayed.length && (
									<p className="px-5 py-8 text-xs text-(--sc-muted)">
										Nenhum repositório encontrado.
									</p>
								)}
							</div>
							<p className="text-[11px] text-(--sc-muted)">
								Outdated compara as versões npm disponíveis, com
								cobertura informada em cada linha. Um SBOM pode
								levar algum tempo para ficar pronto no GitHub.
								Dados ainda não verificados não são tratados
								como zero.
							</p>
						</>
					)}
				</main>
			</div>
		</div>
	);
}

function Row({
	repo,
	insight,
	scan,
	sbom,
	sc,
	open,
	selected,
	select,
	toggle,
	scanNow,
	audit,
	auditing,
	auditNow,
	onImportAudit,
}: {
	repo: Repository;
	insight?: RepositoryInsight;
	scan?: Scan;
	sbom?: SbomSummary;
	sc: number;
	open: boolean;
	selected: boolean;
	select: () => void;
	toggle: () => void;
	scanNow: () => void;
	audit?: NpmAuditResult;
	auditing: boolean;
	auditNow: () => void;
	onImportAudit: (value: NpmAuditResult) => void;
}) {
	const [graph, setGraph] = useState(false);
	const [alertQuery, setAlertQuery] = useState("");
	const [importError, setImportError] = useState("");
	async function importLocal(file: File | undefined) {
		if (!file) return;
		setImportError("");
		if (file.size > 5_000_000) {
			setImportError("Arquivo acima de 5 MB.");
			return;
		}
		try {
			const payload: unknown = JSON.parse(await file.text()) as unknown;
			if (
				typeof payload !== "object" ||
				payload === null ||
				Array.isArray(payload)
			)
				throw new Error("Formato npm audit --json inválido.");
			const root = payload as Record<string, unknown>;
			const metadata = root.metadata;
			const vulnerabilities = root.vulnerabilities;
			if (
				typeof metadata !== "object" ||
				metadata === null ||
				typeof vulnerabilities !== "object" ||
				vulnerabilities === null ||
				Array.isArray(vulnerabilities)
			) {
				throw new Error(
					"É necessário o relatório completo do npm audit --json.",
				);
			}
			const meta = metadata as Record<string, unknown>;
			const counts = meta.vulnerabilities;
			if (typeof counts !== "object" || counts === null)
				throw new Error("Resumo de vulnerabilidades ausente.");
			const values = counts as Record<string, unknown>;
			const get = (key: string) =>
				typeof values[key] === "number" ? (values[key] as number) : 0;
			const critical = get("critical"),
				high = get("high"),
				moderate = get("moderate"),
				low = get("low"),
				info = get("info");
			const entries = vulnerabilities as Record<string, unknown>;
			const affected = Object.keys(entries);
			const roots = new Set<string>();
			for (const [name, item] of Object.entries(entries)) {
				if (
					typeof item !== "object" ||
					item === null ||
					Array.isArray(item)
				)
					continue;
				const infoValue = item as Record<string, unknown>;
				if (!Array.isArray(infoValue.via)) continue;
				if (
					infoValue.via.some(
						(value) =>
							typeof value === "object" &&
							value !== null &&
							!Array.isArray(value) &&
							"source" in value,
					)
				) {
					roots.add(name);
				}
			}
			const findings: import("@/types/npm-audit").NpmFinding[] = [];
			for (const [packageName, detail] of Object.entries(entries)) {
				if (
					typeof detail !== "object" ||
					detail === null ||
					Array.isArray(detail)
				)
					continue;
				const entry = detail as Record<string, unknown>;
				if (!Array.isArray(entry.via)) continue;
				for (const advisory of entry.via) {
					if (
						typeof advisory !== "object" ||
						advisory === null ||
						Array.isArray(advisory)
					)
						continue;
					const item = advisory as Record<string, unknown>;
					const severity = item.severity;
					if (
						severity !== "critical" &&
						severity !== "high" &&
						severity !== "moderate" &&
						severity !== "low" &&
						severity !== "info"
					)
						continue;
					const title =
						typeof item.title === "string"
							? item.title
							: "Advisory npm";
					const url =
						typeof item.url === "string" &&
						item.url.startsWith("https://github.com/advisories/")
							? item.url
							: null;
					findings.push({
						packageName,
						severity,
						title,
						url,
						via: typeof item.range === "string" ? item.range : "",
					});
				}
			}
			onImportAudit({
				status: "ready",
				source: "local",
				critical,
				high,
				moderate,
				low,
				info,
				total: critical + high + moderate + low + info,
				affectedPackages: affected.length,
				sourcePackages: [...roots].sort(),
				advisoryCount: findings.length,
				findings,
				scannedPackages: null,
				totalInstalled: null,
				revision: null,
				partial: false,
				note: "Relatório completo importado no navegador, sem upload ao servidor.",
			});
		} catch (cause) {
			setImportError(
				cause instanceof Error
					? cause.message
					: "Erro ao importar arquivo.",
			);
		}
	}
	return (
		<>
			<tr className="sc-table-row sc-border border-t">
				<td className="px-4 py-3">
					<input
						type="checkbox"
						aria-label={"Monitorar " + repo.fullName}
						checked={selected}
						onChange={select}
						className="size-3.5 accent-[#0071e3]"
					/>
				</td>
				<td className="px-4 py-3">
					<a
						href={repo.url}
						target="_blank"
						rel="noreferrer"
						className="inline-flex max-w-[230px] items-center gap-1 font-semibold text-(--sc-text) hover:underline"
					>
						<span className="truncate">{repo.name}</span>
						<ArrowUpRight className="size-3 text-(--sc-muted)" />
					</a>
					<p className="mt-1 truncate text-[11px] text-(--sc-muted)">
						{repo.owner} · {repo.private ? "Private" : "Public"}
					</p>
				</td>
				<td className="px-3 py-3">
					<div className="flex min-w-[175px] flex-wrap gap-1">
						{insight?.alerts !== null && insight ? (
							<>
								<Pill
									type="critical"
									label="C"
									value={insight.critical}
								/>
								<Pill
									type="high"
									label="H"
									value={insight.high}
								/>
								<Pill
									type="medium"
									label="M"
									value={insight.medium}
								/>
								<Pill
									type="low"
									label="L"
									value={insight.low}
								/>
							</>
						) : (
							<span className="text-(--sc-muted)">
								Indisponível
							</span>
						)}
					</div>
				</td>
				<td className="px-3 py-3 font-medium">{sbom?.total ?? "—"}</td>
				<td className="px-3 py-3">
					{sbom?.outdated ? (
						<span
							title={
								sbom.outdated.checked +
								" pacotes npm comparados"
							}
						>
							{sbom.outdated.count}
							{sbom.outdated.checked < sbom.outdated.eligible
								? "+"
								: ""}{" "}
							<span className="text-(--sc-muted)">
								/ {sbom.outdated.checked}
							</span>
						</span>
					) : (
						"N/D"
					)}
				</td>
				<td className="px-3 py-3">
					<Badge
						variant="custom"
						title={insight?.alerts === null || !insight ? "Score provisório (0): alertas indisponíveis" : insight.truncatedAlerts ? "Score estimado com dados parciais" : "Score estimado de 0 a 100, baseado nas severidades do Dependabot"}
						className={
							"min-w-9 justify-center font-semibold " +
							(sc < 50
									? variants.critical
									: sc < 80
										? variants.high
										: variants.low)
						}
					>
						{sc === 100 ? "100*" : sc}
					</Badge>
				</td>
				<td className="px-3 py-3 text-[11px] text-(--sc-muted)">
					{insight
						? insight.workflow.state === "none"
							? "Sem workflows"
							: insight.workflow.state === "success"
								? "Sucesso"
								: insight.workflow.state === "failure"
									? "Falhou"
									: insight.workflow.state === "unknown"
										? "Indisponível"
										: insight.workflow.state
						: "Aguardando"}
				</td>
				<td className="whitespace-nowrap px-3 py-3 text-[11px] text-(--sc-muted)">
					{humanDate(insight?.latestCommitAt)}
				</td>
				<td className="px-3 py-3">
					<button
						aria-label={"Detalhes de " + repo.fullName}
						aria-expanded={open}
						className="sc-btn sc-btn--ghost cursor-pointer rounded-lg p-1"
						onClick={toggle}
					>
						<ChevronDown
							className={
								"size-4 transition-transform " +
								(open ? "rotate-180" : "")
							}
						/>
					</button>
				</td>
			</tr>
			{open && (
				<tr className="sc-border border-t bg-(--sc-soft)">
					<td colSpan={9} className="p-4">
						<div className="flex flex-col gap-6">
							<section className="space-y-3 rounded-xl border border-(--sc-border) bg-(--sc-surface) p-4">
								<h3 className="mb-3 text-xs font-semibold">
									Vulnerabilidades do Dependabot, malware e atividade
								</h3>
								<div className="space-y-2">
									<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
										<p className="text-xs text-(--sc-muted)">
											Todos os alertas abertos:{" "}
											{insight?.alerts ?? "N/D"}
											{insight?.truncatedAlerts
												? " (parcial após 20 páginas)"
												: ""}
										</p>
										{(insight?.allAlerts ?? []).some((alert) => alert.malware) && (
											<Badge variant="custom" className={variants.critical}>
												Malware: {insight?.allAlerts.filter((alert) => alert.malware).length}
											</Badge>
										)}
										<Input
											aria-label="Filtrar vulnerabilidades"
											placeholder="Filtrar por pacote ou descrição"
											className="h-8 w-full max-w-xs text-xs"
											value={alertQuery}
											onChange={(event) =>
												setAlertQuery(
													event.target.value,
												)
											}
										/>
									</div>
									<div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
										{insight?.allAlerts
											?.filter((alert) =>
												(
													alert.packageName +
													" " +
													alert.summary +
													(alert.malware ? " malware" : "")
												)
													.toLowerCase()
													.includes(
														alertQuery.toLowerCase(),
													),
											)
											.map((alert) => (
												<a
													key={alert.number}
													href={alert.url}
													target="_blank"
													rel="noreferrer"
													className="sc-panel flex items-start gap-2 rounded-xl border p-3 text-xs hover:opacity-80"
												>
													<Badge variant="custom" className={alert.malware ? variants.critical : variants[alert.severity]}>{alert.malware ? "Malware" : alert.severity}</Badge>
													<span className="min-w-0 flex-1">
														<strong className="block text-(--sc-text)">
															{alert.packageName}
														</strong>
														<span className="text-(--sc-muted)">
															{alert.summary}
														</span>
													</span>
													<ArrowUpRight className="size-3 shrink-0" />
												</a>
											))}
										{insight?.allAlerts?.length === 0 && (
											<p className="text-xs text-(--sc-muted)">
												Nenhum alerta aberto nesta
												consulta.
											</p>
										)}
									</div>
									{insight?.errors.map((message) => (
										<p
											className="sc-warning text-xs"
											key={message}
										>
											{message}
										</p>
									))}
									<div className="border-t border-(--sc-border) pt-3 text-xs text-(--sc-muted)">
										<p>
											Último commit:{" "}
											{insight?.latestCommitMessage ??
												"Não disponível"}
										</p>
										<p className="mt-1">
											Última leitura do SBOM:{" "}
											{humanDate(scan?.scannedAt)}
										</p>
										{insight?.workflow.url && (
											<a
												href={insight.workflow.url}
												target="_blank"
												rel="noreferrer"
												className="mt-2 inline-flex items-center gap-1 underline"
											>
												Ver workflow{" "}
												<ArrowUpRight className="size-3" />
											</a>
										)}
									</div>
								</div>
							</section>
							<section className="space-y-3">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<h3 className="text-xs font-semibold">
										Dependências e versões
									</h3>
									<Button
										size="sm"
										variant="outline"
										
										disabled={!selected}
										onClick={scanNow}
									>
										{scan?.status === "pending" ? (
											<RefreshCw className="size-3" />
										) : (
											<Activity className="size-3" />
										)}
										{scan?.status === "pending"
											? "Check scan"
											: "Scan Now"}
									</Button>
								</div>
								{scan?.status === "pending" && (
									<p className="sc-info text-xs">
										Relatório em processamento. Clique em
										Check scan novamente.
									</p>
								)}
								{scan?.status === "error" && (
									<p className="sc-danger text-xs">
										{scan.message}
									</p>
								)}
								{sbom ? (
									<>
										<div className="grid grid-cols-3 gap-2">
											{[
												{
													label: "Total",
													val: sbom.total,
												},
												{
													label: "Diretas",
													val: sbom.direct ?? "N/D",
												},
												{
													label: "Desatualizadas*",
													val:
														sbom.outdated?.count ??
														"N/D",
												},
											].map((item) => (
												<div
													className="rounded-xl border border-(--sc-border) p-3"
													key={item.label}
												>
													<p className="text-[11px] text-(--sc-muted)">
														{item.label}
													</p>
													<strong className="mt-1 block text-lg">
														{item.val}
													</strong>
												</div>
											))}
										</div>
										<p className="text-[11px] text-(--sc-muted)">
											* npm: {sbom.outdated?.checked ?? 0}{" "}
											versões comparadas,{" "}
											{sbom.outdated?.eligible ?? 0}{" "}
											elegíveis na amostra. Outros
											ecossistemas não avaliados.
										</p>
										<div className="flex flex-wrap gap-1">
											{sbom.ecosystems
												.slice(0, 5)
												.map((item) => (
													<span
														key={item.name}
														className="rounded bg-(--sc-soft) px-2 py-1 text-[11px]"
													>
														{item.name} ·{" "}
														{item.count}
													</span>
												))}
										</div>
										{sbom.outdated?.packages.map((item) => (
											<p
												key={item.name}
												className="text-[11px] text-(--sc-muted)"
											>
												{item.name}: {item.current} →{" "}
												<span className="sc-warning">
													{item.latest}
												</span>
											</p>
										))}
										<button
											onClick={() => setGraph(!graph)}
											className="sc-btn sc-btn--link text-xs"
										>
											{graph
												? "Ocultar dependency graph"
												: "Ver dependency graph"}
										</button>
										{graph && (
											<DependencyGraph sbom={sbom} />
										)}
									</>
								) : (
									<p className="text-xs text-(--sc-muted)">
										Execute Scan Now para obter o Dependency
										Graph e comparar pacotes npm.
									</p>
								)}
							</section>
							<section>
								<div className="mb-4 rounded-xl border border-(--sc-border) p-3">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<h3 className="text-xs font-semibold">
											Auditoria npm
										</h3>
										<div className="flex gap-2">
											<Button
												onClick={auditNow}
												disabled={auditing}
												size="sm"
												variant="outline"
												
											>
												{auditing ? (
													<LoaderCircle className="size-3 animate-spin" />
												) : (
													<ShieldAlert className="size-3" />
												)}{" "}
												Auditar lockfile
											</Button>
											<label className="cursor-pointer rounded-md border border-(--sc-border) bg-(--sc-soft) px-2 py-2 text-[11px] hover:bg-[#e6e6e8]">
												Importar audit local
												<input
													type="file"
													accept=".json,application/json"
													className="sr-only"
													onChange={(event) =>
														void importLocal(
															event.target
																.files?.[0],
														)
													}
												/>
											</label>
										</div>
									</div>
									{audit?.status === "ready" ? (
										<div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto">
											<p className="text-xs text-(--sc-text)">
												{audit.source === "local"
													? "npm audit local"
													: "npm Registry, lockfile GitHub"}
												: <strong>{audit.total}</strong>{" "}
												ocorrência(s)
											</p>
											<div className="flex flex-wrap gap-1">
												<Pill
													type="critical"
													label="Críticas"
													value={audit.critical}
												/>
												<Pill
													type="high"
													label="Altas"
													value={audit.high}
												/>
												<Pill
													type="medium"
													label="Moderadas"
													value={audit.moderate}
												/>
												<Pill
													type="low"
													label="Baixas"
													value={audit.low}
												/>
											</div>
											<div className="grid grid-cols-3 gap-2">
												<div className="rounded-[20px] border border-(--sc-border) p-3">
													<span className="block text-[11px] text-(--sc-muted)">
														Alertas GHSA
													</span>
													<strong className="text-xl">
														{insight?.alerts ??
															"N/D"}
													</strong>
													<small className="block text-[10px] text-(--sc-muted)">
														Dependabot
													</small>
												</div>
												<div className="rounded-[20px] border border-(--sc-border) p-3">
													<span className="block text-[11px] text-(--sc-muted)">
														Pacotes afetados
													</span>
													<strong className="text-xl">
														{audit.source ===
														"local"
															? (audit.affectedPackages ??
																"N/D")
															: "N/D"}
													</strong>
													<small className="block text-[10px] text-(--sc-muted)">
														npm audit local
													</small>
												</div>
												<div className="rounded-[20px] border border-(--sc-border) p-3">
													<span className="block text-[11px] text-(--sc-muted)">
														Pacotes de origem
													</span>
													<strong className="text-xl">
														{audit.source ===
														"local"
															? (audit
																	.sourcePackages
																	?.length ??
																"N/D")
															: "N/D"}
													</strong>
													<small className="block text-[10px] text-(--sc-muted)">
														Falhas diretas
													</small>
												</div>
											</div>
											{audit.source === "local" &&
											audit.sourcePackages?.length ? (
												<p className="text-xs text-(--sc-muted)">
													Origem:{" "}
													{audit.sourcePackages.join(
														", ",
													)}
												</p>
											) : null}
											<p className="text-[11px] leading-5 text-(--sc-muted)">
												{audit.note}
											</p>
											{audit.findings.map(
												(finding, index) => (
													<p
														className="text-[11px] text-(--sc-muted)"
														key={
															finding.packageName +
															index
														}
													>
														{finding.url ? (
															<a
																href={
																	finding.url
																}
																target="_blank"
																rel="noreferrer"
																className="sc-link underline"
															>
																{
																	finding.packageName
																}
																:{" "}
																{finding.title}
															</a>
														) : (
															<span>
																{
																	finding.packageName
																}
																:{" "}
																{finding.title}
															</span>
														)}
													</p>
												),
											)}
										</div>
									) : (
										audit && (
											<p className="mt-2 text-xs text-(--sc-warning)">
												{audit.message}
											</p>
										)
									)}
									{importError && (
										<p
											role="alert"
											className="mt-2 text-xs text-(--sc-danger)"
										>
											{importError}
										</p>
									)}
									<p className="mt-2 text-[11px] text-(--sc-muted)">
										Gere localmente: npm audit --json &gt;
										audit.json. Os resultados podem diferir
										do Dependabot.
									</p>
								</div>
								
							</section>
						</div>
					</td>
				</tr>
			)}
		</>
	);
}
