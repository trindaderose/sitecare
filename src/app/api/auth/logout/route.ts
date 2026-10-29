import { NextResponse } from "next/server";
import { clearSession, originAllowed } from "@/lib/auth";

export async function POST(request: Request) {
  if (!originAllowed(request)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  await clearSession();
  return NextResponse.json({ ok: true });
}
