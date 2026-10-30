import type {
	OutdatedPackage,
	OutdatedSummary,
	SbomEdge,
	SbomPackage,
	SbomResponse,
	SbomSummary,
} from "@/types/sbom";

const API = "https://api.github.com";
const API_VERSION = "2026-03-10";

function object(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}

function list(value: unknown): unknown[] {
	return Array.isArray(value) ? value : [];
}

function str(value: unknown): string | null {
	return typeof value === "string" && value.length > 0 ? value : null;
}

function ecosystemFromRefs(value: unknown): string | null {
	const reference = list(value)
		.map(object)
		.find((ref) => {
			const locator = str(ref.referenceLocator);
			return locator?.startsWith("pkg:") ?? false;
		});
	const locator = str(reference?.referenceLocator);
	return locator?.match(/^pkg:([^/]+)/)?.[1] ?? null;
}

export function parseSbom(payload: unknown): SbomSummary | null {
	const raw = object(payload);
	const sbom = "sbom" in raw ? object(raw.sbom) : raw;
	if (!Array.isArray(sbom.packages)) return null;

	const all: SbomPackage[] = list(sbom.packages)
		.map((value): SbomPackage | null => {
			const item = object(value);
			const id = str(item.SPDXID);
			const name = str(item.name);
			if (!id || !name) return null;
			return {
				id,
				name,
				version: str(item.versionInfo),
				ecosystem: ecosystemFromRefs(item.externalRefs),
			};
		})
		.filter((entry): entry is SbomPackage => entry !== null);

	const relations = list(sbom.relationships).map(object);
	const rootIDs = new Set<string>();
	for (const relation of relations) {
		if (relation.relationshipType === "DESCRIBES") {
			const id = str(relation.relatedSpdxElement);
			if (id) rootIDs.add(id);
		}
	}
	for (const pkg of all) {
		if (pkg.id === "SPDXRef-Repository" || pkg.ecosystem === "github")
			rootIDs.add(pkg.id);
	}

	const deps = all.filter((pkg) => !rootIDs.has(pkg.id));
	const dependencyIds = new Set(deps.map((pkg) => pkg.id));
	const validIds = new Set(all.map((pkg) => pkg.id));
	const edges: SbomEdge[] = [];
	for (const relationship of relations) {
		const rawFrom = str(relationship.spdxElementId);
		const rawTo = str(relationship.relatedSpdxElement);
		if (!rawFrom || !rawTo) continue;
		let from = rawFrom;
		let to = rawTo;
		if (relationship.relationshipType === "DEPENDENCY_OF") {
			from = rawTo;
			to = rawFrom;
		} else if (relationship.relationshipType !== "DEPENDS_ON") {
			continue;
		}
		if (validIds.has(from) && validIds.has(to) && from !== to)
			edges.push({ from, to });
	}

	const rootId = [...rootIDs].find((id) => validIds.has(id)) ?? null;
	const direct =
		rootId && edges.some((edge) => edge.from === rootId)
			? new Set(
					edges
						.filter(
							(edge) =>
								edge.from === rootId &&
								dependencyIds.has(edge.to),
						)
						.map((edge) => edge.to),
				).size
			: null;

	const counts = new Map<string, number>();
	for (const pkg of deps) {
		const name = pkg.ecosystem ?? "outros";
		counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return {
		total: deps.length,
		direct,
		ecosystems: [...counts]
			.map(([name, count]) => ({ name, count }))
			.sort((a, b) => b.count - a.count),
		packages: deps.slice(0, 80),
		rootId,
		edges: edges.slice(0, 150),
		createdAt: str(object(sbom.creationInfo).created),
		graphTruncated: deps.length > 80 || edges.length > 150,
		outdated: null,
	};
}

function isSafeDownload(value: string): boolean {
	try {
		const url = new URL(value);
		if (
			url.protocol !== "https:" ||
			url.port ||
			url.username ||
			url.password
		)
			return false;
		const host = url.hostname.toLowerCase();
		return (
			host === "github.com" ||
			host.endsWith(".githubusercontent.com") ||
			host === "githubusercontent.com" ||
			host.endsWith(".blob.core.windows.net")
		);
	} catch {
		return false;
	}
}

async function downloadReport(urlValue: string): Promise<unknown> {
	let url = urlValue;
	for (let redirect = 0; redirect < 4; redirect += 1) {
		if (!isSafeDownload(url))
			throw new Error(
				"Domínio do relatório não autorizado: " + new URL(url).hostname,
			);
		// Nunca enviar o GITHUB_TOKEN para o destino do redirect.
		const response = await fetch(url, {
			cache: "no-store",
			redirect: "manual",
			signal: AbortSignal.timeout(15000),
			headers: { Accept: "application/json" },
		});
		if ([301, 302, 303, 307, 308].includes(response.status)) {
			const location = response.headers.get("location");
			if (!location) throw new Error("Redirecionamento sem localização.");
			url = new URL(location, url).href;
			continue;
		}
		if (!response.ok)
			throw new Error(
				"Download do relatório falhou (HTTP " + response.status + ").",
			);
		const length = Number(response.headers.get("content-length") ?? 0);
		if (length > 5_000_000)
			throw new Error("O SBOM excede o limite de 5 MB.");
		const raw = await response.text();
		if (raw.length > 5_000_000)
			throw new Error("O SBOM excede o limite de 5 MB.");
		return JSON.parse(raw) as unknown;
	}
	throw new Error("Muitos redirecionamentos no relatório.");
}

function isOutdated(current: string, latest: string): boolean {
	const parse = (v: string) => /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(v);
	const a = parse(current);
	const b = parse(latest);
	if (!a || !b) return false;
	for (let index = 1; index < 4; index += 1) {
		const left = Number(a[index]);
		const right = Number(b[index]);
		if (left !== right) return left < right;
	}
	return false;
}

async function enrichNpm(summary: SbomSummary): Promise<SbomSummary> {
	const candidates = summary.packages
		.filter((pkg) => pkg.ecosystem === "npm" && pkg.version)
		.slice(0, 24);
	const found: OutdatedPackage[] = [];
	let checked = 0;
	for (let start = 0; start < candidates.length; start += 6) {
		await Promise.all(
			candidates.slice(start, start + 6).map(async (pkg) => {
				try {
					const response = await fetch(
						"https://registry.npmjs.org/" +
							encodeURIComponent(pkg.name) +
							"/latest",
						{
							cache: "no-store",
							signal: AbortSignal.timeout(5000),
							headers: { Accept: "application/json" },
						},
					);
					if (!response.ok) return;
					const result: unknown = await response.json();
					const latest =
						typeof result === "object" &&
						result !== null &&
						"version" in result &&
						typeof result.version === "string"
							? result.version
							: null;
					if (!latest || !pkg.version) return;
					checked++;
					if (isOutdated(pkg.version, latest))
						found.push({
							name: pkg.name,
							current: pkg.version,
							latest,
						});
				} catch {
					/* Registry unavailable, excluded from checked coverage. */
				}
			}),
		);
	}
	const outdated: OutdatedSummary = {
		count: found.length,
		checked,
		eligible: candidates.length,
		packages: found.slice(0, 12),
	};
	return { ...summary, outdated };
}

function resultError(status: number): SbomResponse {
	if (status === 401 || status === 403 || status === 404) {
		return {
			status: "error",
			message:
				"SBOM indisponível (HTTP " +
				status +
				"). Verifique Contents: Read no token, acesso ao repositório e Dependency graph.",
		};
	}
	if (status === 429)
		return {
			status: "error",
			message:
				"Limite de requisições GitHub atingido (429). Tente novamente.",
		};
	return {
		status: "error",
		message:
			"Não foi possível consultar o Dependency Graph (HTTP " +
			status +
			").",
	};
}

function headers(): HeadersInit {
	return {
		Authorization: "Bearer " + (process.env.GITHUB_TOKEN ?? ""),
		Accept: "application/vnd.github+json",
		"X-GitHub-Api-Version": API_VERSION,
		"User-Agent": "sitecare-mvp",
	};
}

export async function requestSbom(
	fullName: string,
	reportId?: string,
): Promise<SbomResponse> {
	if (!process.env.GITHUB_TOKEN)
		return { status: "error", message: "GITHUB_TOKEN não configurado." };
	const slug = fullName.split("/").map(encodeURIComponent).join("/");
	const path = reportId
		? "/repos/" + slug + "/dependency-graph/sbom/fetch-report/" + reportId
		: "/repos/" + slug + "/dependency-graph/sbom/generate-report";

	try {
		const response = await fetch(API + path, {
			method: "GET",
			headers: headers(),
			cache: "no-store",
			signal: AbortSignal.timeout(15000),
			redirect: "manual",
		});

		if (reportId && [301, 302, 303, 307, 308].includes(response.status)) {
			const location = response.headers.get("location");
			if (!location)
				return {
					status: "error",
					message: "Relatório pronto, sem URL de download.",
				};
			try {
				const payload = await downloadReport(
					new URL(location, API + path).href,
				);
				const summary = parseSbom(payload);
				return summary
					? { status: "ready", summary: await enrichNpm(summary) }
					: {
							status: "error",
							message:
								"Relatório SPDX sem pacotes reconhecíveis.",
						};
			} catch (error) {
				return {
					status: "error",
					message:
						error instanceof Error
							? error.message
							: "Falha no download do relatório.",
				};
			}
		}

		if (response.status === 202) {
			if (reportId) return { status: "pending", reportId };
			return {
				status: "error",
				message:
					"O GitHub não forneceu identificador para o relatório.",
			};
		}
		if (!response.ok) return resultError(response.status);

		const data: unknown = await response.json();

		if (!reportId && response.status === 201) {
			const url = str(object(data).sbom_url);
			const match = url?.match(
				/\/dependency-graph\/sbom\/fetch-report\/([0-9a-f-]{36})$/i,
			);
			if (!match || !url?.startsWith(API + "/repos/" + slug + "/")) {
				return {
					status: "error",
					message:
						"O GitHub retornou um identificador SBOM inesperado.",
				};
			}
			return { status: "pending", reportId: match[1] };
		}

		const summary = parseSbom(data);
		return summary
			? { status: "ready", summary: await enrichNpm(summary) }
			: {
					status: "error",
					message:
						"O relatório SPDX não contém uma lista válida de pacotes.",
				};
	} catch {
		return {
			status: "error",
			message:
				"Falha de rede ou tempo limite ao consultar o relatório SBOM.",
		};
	}
}
