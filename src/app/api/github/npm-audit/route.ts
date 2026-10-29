import { NextResponse } from "next/server";
import { hasSession, originAllowed } from "@/lib/auth";
import type { NpmAuditResult, NpmFinding } from "@/types/npm-audit";

export const dynamic = "force-dynamic";

const GITHUB_API = "https://api.github.com";
const NPM_BULK_URL = "https://registry.npmjs.org/-/npm/v1/security/advisories/bulk";
const MAX_LOCKFILE_BYTES = 4_000_000;

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function number(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function sanitizeAdvisoryUrl(value: unknown): string | null {
  const link = text(value);
  if (!link) return null;
  try {
    const url = new URL(link);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== "github.com" && url.hostname !== "www.npmjs.com") return null;
    return url.href;
  } catch { return null; }
}

function packageNameFromPath(path: string): string | null {
  const match = path.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)$/);
  return match?.[1] ?? null;
}

function isOfficialNpmPackage(entry: Record<string, unknown>): boolean {
  const resolved = text(entry.resolved);
  if (!resolved) return false;
  try {
    const url = new URL(resolved);
    return url.protocol === "https:" && (url.hostname === "registry.npmjs.org" || url.hostname === "registry.npmjs.com");
  } catch { return false; }
}

async function readLockfile(fullName: string, branch: string): Promise<
  | { ok: true; content: string; sha: string }
  | { ok: false; status: number }
> {
  const slug = fullName.split("/").map(encodeURIComponent).join("/");
  const url = GITHUB_API + "/repos/" + slug + "/contents/package-lock.json?ref=" + encodeURIComponent(branch);
  try {
    const response = await fetch(url, {
      headers: {
        Authorization: "Bearer " + process.env.GITHUB_TOKEN,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "sitecare-mvp",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { ok: false, status: response.status };
    const result: unknown = await response.json();
    const item = object(result);
    const base64 = text(item.content);
    const sha = text(item.sha);
    if (item.encoding !== "base64" || !base64 || !sha || number(item.size) > MAX_LOCKFILE_BYTES) {
      return { ok: false, status: 413 };
    }
    const binary = atob(base64.replace(/\s/g, ""));
    if (binary.length > MAX_LOCKFILE_BYTES) return { ok: false, status: 413 };
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return { ok: true, content: new TextDecoder().decode(bytes), sha };
  } catch {
    return { ok: false, status: 502 };
  }
}

function missingLockMessage(): string {
  return "Não existe package-lock.json na branch padrão do GitHub. Envie o lockfile ao repositório ou importe um npm audit --json gerado localmente.";
}

async function analyze(fullName: string, branch: string): Promise<NpmAuditResult> {
  if (!process.env.GITHUB_TOKEN) return { status: "error", message: "GITHUB_TOKEN não configurado." };
  const lock = await readLockfile(fullName, branch);
  if (!lock.ok) {
    if (lock.status === 404) return { status: "missing", message: missingLockMessage() };
    if (lock.status === 403 || lock.status === 401) {
      return { status: "error", message: "Não foi possível ler o package-lock.json. Verifique Contents: Read no token." };
    }
    return {
      status: "error",
      message: lock.status === 413
        ? "Lockfile muito grande para o limite do MVP (4 MB)."
        : "Não foi possível consultar o lockfile no GitHub (HTTP " + lock.status + ").",
    };
  }

  let payload: unknown;
  try { payload = JSON.parse(lock.content) as unknown; }
  catch { return { status: "error", message: "O package-lock.json não contém JSON válido." }; }

  const packages = object(object(payload).packages);
  if (!Object.keys(packages).length) {
    return { status: "error", message: "Lockfile sem estrutura packages (é necessário lockfile v2 ou v3)." };
  }

  const versions = new Map<string, Set<string>>();
  let installed = 0;
  let scanned = 0;
  for (const [path, rawEntry] of Object.entries(packages)) {
    if (!path) continue;
    const entry = object(rawEntry);
    const name = text(entry.name) ?? packageNameFromPath(path);
    const version = text(entry.version);
    if (!name || !version) continue;
    installed++;
    if (!isOfficialNpmPackage(entry)) continue;
    if (!versions.has(name)) versions.set(name, new Set());
    versions.get(name)?.add(version);
    scanned++;
  }

  if (!versions.size) {
    return {
      status: "error",
      message: "Não foram encontrados pacotes com origem no npm Registry. O lockfile pode usar outro registry ou dependências privadas.",
    };
  }

  const requestBody: Record<string, string[]> = {};
  for (const [name, list] of versions) requestBody[name] = [...list];

  try {
    const response = await fetch(NPM_BULK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "sitecare-mvp" },
      body: JSON.stringify(requestBody),
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) return { status: "error", message: "npm Registry não respondeu à consulta de advisories (HTTP " + response.status + ")." };
    const raw: unknown = await response.json();
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return { status: "error", message: "Resposta inválida do npm Registry." };
    }

    const seen = new Set<string>();
    const findings: NpmFinding[] = [];
    const count = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };
    for (const [name, records] of Object.entries(raw)) {
      if (!Array.isArray(records)) continue;
      for (const value of records) {
        const entry = object(value);
        const severity = text(entry.severity);
        if (severity !== "critical" && severity !== "high" && severity !== "moderate" && severity !== "low" && severity !== "info") continue;
        const id = String(entry.id ?? entry.url ?? entry.title ?? "");
        if (!id || seen.has(name + ":" + id)) continue;
        seen.add(name + ":" + id);
        count[severity]++;
        findings.push({
          packageName: name,
          severity,
          title: text(entry.title) ?? "Advisory npm",
          url: sanitizeAdvisoryUrl(entry.url),
          via: text(entry.vulnerable_versions) ?? "",
        });
      }
    }
    const order: Record<NpmFinding["severity"], number> = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
    findings.sort((a, b) => order[a.severity] - order[b.severity]);
    return {
      status: "ready",
      source: "registry",
      ...count,
      total: Object.values(count).reduce((sum, value) => sum + value, 0),
      affectedPackages: null,
      sourcePackages: [...new Set(findings.map((finding) => finding.packageName))].sort(),
      advisoryCount: Object.values(count).reduce((sum, value) => sum + value, 0),
      findings: findings.slice(0, 35),
      scannedPackages: scanned,
      totalInstalled: installed,
      revision: lock.sha,
      partial: scanned < installed,
      note: "Contagem de advisories do npm Registry para o lockfile no GitHub. Não equivale à contagem de pacotes afetados do npm audit local; metavulnerabilidades não são calculadas.",
    };
  } catch {
    return { status: "error", message: "Falha de rede ou tempo limite na consulta de segurança do npm Registry." };
  }
}

export async function POST(request: Request) {
  if (!(await hasSession())) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  if (!originAllowed(request)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }
  const fields = body as Record<string, unknown>;
  const fullName = fields.fullName;
  const branch = fields.defaultBranch;
  if (
    typeof fullName !== "string" ||
    !/^[\w.-]+\/[\w.-]+$/.test(fullName) ||
    typeof branch !== "string" ||
    branch.length > 255 ||
    branch.includes("..") ||
    !/^[\w./-]+$/.test(branch)
  ) {
    return NextResponse.json({ error: "Repositório ou branch inválidos." }, { status: 400 });
  }

  const result = await analyze(fullName, branch);
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
