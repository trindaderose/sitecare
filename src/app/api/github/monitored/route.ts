import { NextResponse } from "next/server";
import { hasSession, originAllowed } from "@/lib/auth";
import { fetchRepositories } from "@/lib/github";
import { monitoringDb } from "@/lib/d1";
import { replaceMonitoredRepositories } from "@/lib/scheduled-checks";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await hasSession())) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  if (!originAllowed(request)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("repositories" in body) || !Array.isArray(body.repositories)) {
    return NextResponse.json({ error: "Seleção inválida." }, { status: 400 });
  }
  const names: unknown[] = body.repositories;
  if (names.length > 100 || names.some((name) => typeof name !== "string" || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(name))) {
    return NextResponse.json({ error: "Seleção inválida." }, { status: 400 });
  }
  const db = await monitoringDb();
  if (!db) return NextResponse.json({ status: "unconfigured" });
  const accessible = await fetchRepositories();
  if (!accessible.ok) return NextResponse.json({ error: "Não foi possível validar acesso aos repositórios." }, { status: 502 });
  const allowed = new Map(accessible.repositories.map((repo) => [repo.fullName, repo]));
  const chosen = [...new Set(names as string[])];
  if (chosen.some((name) => !allowed.has(name))) {
    return NextResponse.json({ error: "Um ou mais repositórios não estão autorizados." }, { status: 403 });
  }
  try {
    await replaceMonitoredRepositories(db, chosen.map((name) => ({
      fullName: name, defaultBranch: allowed.get(name)!.defaultBranch,
    })));
    return NextResponse.json({ status: "ready", monitored: chosen.length });
  } catch (error) {
    console.error("SiteCare: failed persisting monitored repos", error);
    return NextResponse.json({ error: "Não foi possível salvar os repositórios monitorados." }, { status: 503 });
  }
}
