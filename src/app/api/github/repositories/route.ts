import { NextResponse } from "next/server";
import { hasSession } from "@/lib/auth";
import { fetchRepositories } from "@/lib/github";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await hasSession())) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  const result = await fetchRepositories();
  if (!result.ok) {
    const error = result.status === 401
      ? "Token inválido ou expirado. Confira GITHUB_TOKEN."
      : "Não foi possível consultar os repositórios no GitHub.";
    return NextResponse.json({ error }, { status: 502 });
  }
  return NextResponse.json(
    { viewer: result.viewer, repositories: result.repositories },
    { headers: { "Cache-Control": "no-store, private" } },
  );
}
