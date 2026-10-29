import { NextResponse } from "next/server";
import { hasSession, originAllowed } from "@/lib/auth";
import { requestSbom } from "@/lib/sbom";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await hasSession())) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  if (!originAllowed(request)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });

  const raw: unknown = await request.json().catch(() => null);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const payload = raw as Record<string, unknown>;
  const fullName = payload.fullName;
  const reportId = payload.reportId;
  if (typeof fullName !== "string" || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(fullName)) {
    return NextResponse.json({ error: "Repositório inválido." }, { status: 400 });
  }
  if (reportId !== undefined && (typeof reportId !== "string" || !/^[0-9a-f-]{36}$/i.test(reportId))) {
    return NextResponse.json({ error: "Identificador de relatório inválido." }, { status: 400 });
  }

  const result = await requestSbom(fullName, typeof reportId === "string" ? reportId : undefined);
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
