"use client";
import { useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        setError(typeof data === "object" && data !== null && "error" in data && typeof data.error === "string" ? data.error : "Não foi possível entrar.");
        return;
      }
      window.location.assign("/");
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <form onSubmit={submit} className="mt-10 space-y-5">
      <div>
        <label htmlFor="password" className="mb-2 block text-xs font-semibold text-[var(--sc-text)]">Senha de acesso</label>
        <div className="relative">
          <LockKeyhole className="absolute left-3 top-3 size-4 text-[var(--sc-muted)]" />
          <Input id="password" type="password" autoComplete="current-password" placeholder="Digite sua senha" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10" required />
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-[var(--sc-danger)]">{error}</p>}
      <Button type="submit" disabled={loading || !password} className="h-11 w-full justify-between px-4">
        <span>{loading ? "Entrando..." : "Entrar no dashboard"}</span>
        {loading ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
      </Button>
      <p className="text-center text-xs leading-5 text-[var(--sc-muted)]">Acesso privado. Nenhuma credencial GitHub é exposta no navegador.</p>
    </form>
  );
}
