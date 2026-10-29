import type { SbomEdge, SbomPackage, SbomResponse, SbomSummary } from "@/types/sbom";

const API = "https://api.github.com";
const API_VERSION = "2026-03-10";

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function ecosystemFromRefs(value: unknown): string | null {
  const reference = list(value).map(object).find((ref) => {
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
    if (pkg.id === "SPDXRef-Repository" || pkg.ecosystem === "github") rootIDs.add(pkg.id);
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
    if (validIds.has(from) && validIds.has(to) && from !== to) edges.push({ from, to });
  }

  const rootId = [...rootIDs].find((id) => validIds.has(id)) ?? null;
  const direct = rootId && edges.some((edge) => edge.from === rootId)
    ? new Set(edges.filter((edge) => edge.from === rootId && dependencyIds.has(edge.to)).map((edge) => edge.to)).size
    : null;

  const counts = new Map<string, number>();
  for (const pkg of deps) {
    const name = pkg.ecosystem ?? "outros";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return {
    total: deps.length,
    direct,
    ecosystems: [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    packages: deps.slice(0, 80),
    rootId,
    edges: edges.slice(0, 150),
    createdAt: str(object(sbom.creationInfo).created),
    graphTruncated: deps.length > 80 || edges.length > 150,
  };
}

function resultError(status: number): SbomResponse {
  if (status === 401 || status === 403 || status === 404) {
    return {
      status: "error",
      message: "SBOM indisponível (HTTP " + status + "). Verifique Contents: Read no token, acesso ao repositório e Dependency graph.",
    };
  }
  if (status === 429) return { status: "error", message: "Limite de requisições GitHub atingido (429). Tente novamente." };
  return { status: "error", message: "Não foi possível consultar o Dependency Graph (HTTP " + status + ")." };
}

function headers(): HeadersInit {
  return {
    Authorization: "Bearer " + (process.env.GITHUB_TOKEN ?? ""),
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": API_VERSION,
    "User-Agent": "sitecare-mvp",
  };
}

export async function requestSbom(fullName: string, reportId?: string): Promise<SbomResponse> {
  if (!process.env.GITHUB_TOKEN) return { status: "error", message: "GITHUB_TOKEN não configurado." };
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

    if (reportId && response.status === 302) {
      const location = response.headers.get("location");
      if (!location) return { status: "error", message: "Relatório concluído, mas sem endereço de download." };
      const downloadUrl = new URL(location);
      if (downloadUrl.protocol !== "https:" || !/(^|\\.)githubusercontent\\.com$/.test(downloadUrl.hostname)) {
        return { status: "error", message: "Download do relatório recusado por segurança: domínio inesperado." };
      }
      const download = await fetch(downloadUrl.href, { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!download.ok) return resultError(download.status);
      const summary = parseSbom((await download.json()) as unknown);
      return summary ? { status: "ready", summary } : { status: "error", message: "O relatório SPDX não contém pacotes válidos." };
    }

    if (response.status === 202) {
      if (reportId) return { status: "pending", reportId };
      return { status: "error", message: "O GitHub não forneceu identificador para o relatório." };
    }
    if (!response.ok) return resultError(response.status);

    const data: unknown = await response.json();

    if (!reportId && response.status === 201) {
      const url = str(object(data).sbom_url);
      const match = url?.match(/\/dependency-graph\/sbom\/fetch-report\/([0-9a-f-]{36})$/i);
      if (!match || !url?.startsWith(API + "/repos/" + slug + "/")) {
        return { status: "error", message: "O GitHub retornou um identificador SBOM inesperado." };
      }
      return { status: "pending", reportId: match[1] };
    }

    const summary = parseSbom(data);
    return summary
      ? { status: "ready", summary }
      : { status: "error", message: "O relatório SPDX não contém uma lista válida de pacotes." };
  } catch {
    return { status: "error", message: "Falha de rede ou tempo limite ao consultar o relatório SBOM." };
  }
}
