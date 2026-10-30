import { NextResponse } from "next/server";
import { hasSession } from "@/lib/auth";
import { monitoringDb, readCheckHistory } from "@/lib/d1";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await hasSession())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const url = new URL(request.url);
  const repository = url.searchParams.get("repository");
  if (!repository || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository)) {
    return NextResponse.json({ error: "Repositório inválido." }, { status: 400 });
  }
  const db = await monitoringDb();
  if (!db) {
    return NextResponse.json(
      { status: "unconfigured", history: [], message: "D1 ainda não está vinculado ao Worker." },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  try {
    const history = await readCheckHistory(db, repository);
    return NextResponse.json(
      { status: "ready", history },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("SiteCare: failed reading D1 history", error);
    return NextResponse.json(
      { error: "Histórico indisponível. Verifique as migrações do D1." },
      { status: 503 },
    );
  }
}
