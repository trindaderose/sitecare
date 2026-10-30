import { NextResponse } from "next/server";
import { hasSession } from "@/lib/auth";
import { inspectRepository } from "@/lib/github";
import { monitoringDb, storeChecks } from "@/lib/d1";

export const dynamic = "force-dynamic";
const MAX_REPOSITORIES = 100;

export async function POST(request: Request) {
  if (!(await hasSession())) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const origin = request.headers.get("origin");
  if (origin) {
    const { originAllowed } = await import("@/lib/auth");
    if (!originAllowed(request)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || !("repositories" in body) || !Array.isArray(body.repositories)) {
    return NextResponse.json({ error: "Lista de repositórios inválida." }, { status: 400 });
  }

  const repositories: unknown[] = body.repositories;
  if (repositories.length > MAX_REPOSITORIES) {
    return NextResponse.json({ error: "O SiteCare monitora até 100 repositórios por consulta." }, { status: 400 });
  }

  const parsed: { fullName: string; defaultBranch: string }[] = [];
  const seen = new Set<string>();
  for (const value of repositories) {
    if (typeof value !== "object" || value === null) {
      return NextResponse.json({ error: "Repositório inválido." }, { status: 400 });
    }
    const repo = value as Record<string, unknown>;
    if (
      typeof repo.fullName !== "string" ||
      !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo.fullName) ||
      typeof repo.defaultBranch !== "string" ||
      repo.defaultBranch.length > 255 ||
      !/^[a-zA-Z0-9_./-]+$/.test(repo.defaultBranch)
    ) {
      return NextResponse.json({ error: "Nome ou branch inválidos." }, { status: 400 });
    }
    if (!seen.has(repo.fullName)) {
      seen.add(repo.fullName);
      parsed.push({ fullName: repo.fullName, defaultBranch: repo.defaultBranch });
    }
  }

  const inspections = [];
  for (let i = 0; i < parsed.length; i += 3) {
    inspections.push(...(await Promise.all(
      parsed.slice(i, i + 3).map((repo) => inspectRepository(repo.fullName, repo.defaultBranch)),
    )));
  }
  const checkedAt = new Date().toISOString();
  // Saving history must not prevent a successful GitHub inspection response.
  const db = await monitoringDb();
  if (db) {
    try {
      await storeChecks(db, inspections, checkedAt);
    } catch (error) {
      console.error("SiteCare: failed to persist D1 monitoring history", error);
    }
  }
  return NextResponse.json(
    { inspections, checkedAt },
    { headers: { "Cache-Control": "no-store, private" } },
  );
}
