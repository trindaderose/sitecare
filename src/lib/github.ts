import type {
  Repository,
  RepositoryInsight,
  SecurityAlert,
  SecurityCheckState,
  WorkflowState,
} from "@/types/github";

const API = "https://api.github.com";

type GitHubResult =
  | { ok: true; data: unknown; hasNext: boolean }
  | { ok: false; status: number };

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function string(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function number(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function items(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function githubUrl(value: unknown): string | null {
  const url = string(value);
  return url && /^https:\/\/github\.com\//.test(url) ? url : null;
}

async function request(path: string, tokenOverride?: string): Promise<GitHubResult> {
  const token = tokenOverride ?? process.env.GITHUB_TOKEN;
  if (!token) return { ok: false, status: 503 };
  try {
    const response = await fetch(API + path, {
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "sitecare-mvp",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { ok: false, status: response.status };
    return {
      ok: true,
      data: (await response.json()) as unknown,
      hasNext: /rel="next"/.test(response.headers.get("link") ?? ""),
    };
  } catch {
    return { ok: false, status: 0 };
  }
}

function parseRepository(value: unknown): Repository | null {
  const repo = record(value);
  const fullName = string(repo.full_name);
  const owner = string(record(repo.owner).login);
  const name = string(repo.name);
  if (!fullName || !name || !owner || !githubUrl(repo.html_url)) return null;
  return {
    id: number(repo.id),
    fullName,
    name,
    owner,
    description: string(repo.description),
    private: repo.private === true,
    url: "https://github.com/" + fullName,
    defaultBranch: string(repo.default_branch) ?? "main",
    language: string(repo.language),
    pushedAt: string(repo.pushed_at),
    stars: number(repo.stargazers_count),
    archived: repo.archived === true,
  };
}

export async function fetchRepositories(): Promise<
  { ok: true; viewer: string; repositories: Repository[] } | { ok: false; status: number }
> {
  const [viewerResponse, repositoriesResponse] = await Promise.all([
    request("/user"),
    request("/user/repos?per_page=100&sort=pushed&direction=desc&affiliation=owner,collaborator,organization_member"),
  ]);
  if (!viewerResponse.ok) return viewerResponse;
  if (!repositoriesResponse.ok) return repositoriesResponse;
  const viewer = string(record(viewerResponse.data).login);
  if (!viewer || !Array.isArray(repositoriesResponse.data)) return { ok: false, status: 502 };
  return {
    ok: true,
    viewer,
    repositories: repositoriesResponse.data
      .map(parseRepository)
      .filter((repository): repository is Repository => repository !== null),
  };
}

function parseAlert(value: unknown): SecurityAlert | null {
  const alert = record(value);
  const vulnerability = record(alert.security_vulnerability);
  const advisory = record(alert.security_advisory);
  const pkg = record(vulnerability.package);
  const severityName = string(vulnerability.severity) ?? string(advisory.severity) ?? "";
  const severity: SecurityAlert["severity"] =
    severityName === "critical" || severityName === "high" || severityName === "medium" || severityName === "low"
      ? severityName
      : "unknown";
  const url = githubUrl(alert.html_url);
  if (!url) return null;
  return {
    number: number(alert.number),
    severity,
    packageName: string(pkg.name) ?? "Dependência desconhecida",
    summary: string(advisory.summary) ?? "Alerta de segurança",
    url,
    malware: advisory.type === "malware",
  };
}

export async function inspectRepository(fullName: string, defaultBranch: string, tokenOverride?: string): Promise<RepositoryInsight> {
  const slug = fullName.split("/").map(encodeURIComponent).join("/");
  const [alertsResponse, workflowsResponse, commitsResponse] = await Promise.all([
    request("/repos/" + slug + "/dependabot/alerts?state=open&per_page=100", tokenOverride),
    request("/repos/" + slug + "/actions/runs?per_page=1&branch=" + encodeURIComponent(defaultBranch), tokenOverride),
    request("/repos/" + slug + "/commits?per_page=1&sha=" + encodeURIComponent(defaultBranch), tokenOverride),
  ]);

  const errors: string[] = [];
  const securityState: SecurityCheckState =
    alertsResponse.ok && Array.isArray(alertsResponse.data)
      ? "available"
      : !alertsResponse.ok && (alertsResponse.status === 403 || alertsResponse.status === 404)
        ? "access_required"
        : !alertsResponse.ok && alertsResponse.status === 429
          ? "rate_limited"
          : "unavailable";
  const security = {
    state: securityState,
    httpStatus: alertsResponse.ok ? 200 : alertsResponse.status,
  };
  let alerts: number | null = null;
  let truncatedAlerts = false;
  let topAlerts: SecurityAlert[] = [];
  let allAlerts: SecurityAlert[] = [];
  let critical = 0;
  let high = 0;
  let medium = 0;
  let low = 0;

  if (alertsResponse.ok && Array.isArray(alertsResponse.data)) {
    const parsed = alertsResponse.data.map(parseAlert).filter((alert): alert is SecurityAlert => alert !== null);
    const collected = [...parsed];
    let next = alertsResponse.hasNext;
    let page = 2;
    while (next && page <= 20) {
      const result = await request("/repos/" + slug + "/dependabot/alerts?state=open&per_page=100&page=" + page, tokenOverride);
      if (!result.ok || !Array.isArray(result.data)) {
        errors.push("Falha ao carregar páginas adicionais do Dependabot.");
        truncatedAlerts = true;
        break;
      }
      collected.push(...result.data.map(parseAlert).filter((alert): alert is SecurityAlert => alert !== null));
      next = result.hasNext;
      page++;
    }
    allAlerts = collected;
    alerts = collected.length;
    truncatedAlerts = truncatedAlerts || next;
    critical = collected.filter((alert) => alert.severity === "critical").length;
    high = collected.filter((alert) => alert.severity === "high").length;
    medium = collected.filter((alert) => alert.severity === "medium").length;
    low = collected.filter((alert) => alert.severity === "low").length;
    topAlerts = collected.slice(0, 6);
  } else {
    if (securityState === "access_required") {
      errors.push("Dependabot indisponível (HTTP " + security.httpStatus + "). Verifique Dependabot alerts nas configurações do repositório e a permissão Dependabot alerts: Read no token.");
    } else if (securityState === "rate_limited") {
      errors.push("Limite de requisições da API do GitHub atingido (HTTP 429). Tente novamente mais tarde.");
    } else {
      errors.push("Não foi possível consultar o Dependabot" + (security.httpStatus ? " (HTTP " + security.httpStatus + ")" : "") + ".");
    }
  }

  let workflowState: WorkflowState = "unknown";
  let workflowName: string | null = null;
  let workflowUrl: string | null = null;
  let workflowUpdatedAt: string | null = null;
  if (workflowsResponse.ok) {
    const runs = items(record(workflowsResponse.data).workflow_runs);
    if (runs.length === 0) {
      workflowState = "none";
    } else {
      const run = record(runs[0]);
      const conclusion = string(run.conclusion);
      const status = string(run.status);
      workflowState =
        status !== "completed"
          ? "pending"
          : conclusion === "success"
            ? "success"
            : conclusion === "failure" || conclusion === "timed_out" || conclusion === "action_required"
              ? "failure"
              : "neutral";
      workflowName = string(run.name);
      workflowUrl = githubUrl(run.html_url);
      workflowUpdatedAt = string(run.updated_at);
    }
  } else {
    errors.push("GitHub Actions indisponível para este repositório.");
  }

  let latestCommitAt: string | null = null;
  let latestCommitMessage: string | null = null;
  if (commitsResponse.ok) {
    const latest = items(commitsResponse.data)[0];
    if (latest) {
      const commit = record(record(latest).commit);
      const author = record(commit.author);
      latestCommitAt = string(author.date);
      latestCommitMessage = string(commit.message)?.split("\n")[0] ?? null;
    }
  } else {
    errors.push("Não foi possível consultar o último commit.");
  }

  return {
    fullName,
    security,
    alerts,
    truncatedAlerts,
    critical,
    high,
    medium,
    low,
    topAlerts,
    allAlerts,
    workflow: {
      state: workflowState,
      name: workflowName,
      url: workflowUrl,
      updatedAt: workflowUpdatedAt,
    },
    latestCommitAt,
    latestCommitMessage,
    errors,
  };
}
