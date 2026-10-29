import { NextResponse } from "next/server";
import { createSession, missingConfiguration, originAllowed, validPassword } from "@/lib/auth";

export async function POST(request: Request) {
  if (!originAllowed(request)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  if (missingConfiguration().length) {
    return NextResponse.json({ error: "Configure as variáveis de ambiente antes de entrar." }, { status: 503 });
  }
  const body: unknown = await request.json().catch(() => null);
  const password =
    typeof body === "object" && body !== null && "password" in body && typeof body.password === "string"
      ? body.password
      : "";
  if (!password || password.length > 512 || !(await validPassword(password))) {
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }
  await createSession();
  return NextResponse.json({ ok: true });
}
