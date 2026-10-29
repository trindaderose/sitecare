import { ThemeToggle } from "@/components/theme-toggle";
import { redirect } from "next/navigation";
import { ArrowUpRight, CheckCircle2, GitBranch, LockKeyhole, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/login-form";
import { hasSession, missingConfiguration } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await hasSession()) redirect("/");
  const missing = missingConfiguration();
  return (
    <main className="flex min-h-screen flex-col bg-[var(--sc-bg)] text-[var(--sc-text)]">
      <header className="border-b border-[var(--sc-border)] bg-[var(--sc-bg)] px-6 py-4 sm:px-12">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight"><ShieldCheck className="size-5" />sitecare.</span>
          <div className="flex items-center gap-3"><ThemeToggle /><a href="https://github.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[var(--sc-blue)]">GitHub <ArrowUpRight className="size-3" /></a></div>
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-20 sm:px-12 lg:grid-cols-2">
        <section className="max-w-lg">
          <p className="mb-5 text-sm font-medium text-[var(--sc-muted)]">Security workspace</p>
          <h1 className="text-5xl font-semibold tracking-[-0.055em] sm:text-6xl">Tudo sob controle.</h1>
          <p className="mt-6 max-w-md text-base leading-7 text-[var(--sc-muted)]">Acompanhe a segurança das dependências, os repositórios e as atividades do GitHub em um só lugar.</p>
          {missing.length ? <div className="mt-10 rounded-[28px] bg-[var(--sc-soft)] p-6 text-sm">
            <strong>Configuração local pendente</strong>
            <p className="mt-2 text-[var(--sc-muted)]">Adicione estas variáveis no .env.local:</p>
            <ul className="mt-3 space-y-1 font-mono text-xs">{missing.map((item) => <li key={item}>{item}</li>)}</ul>
          </div> : <LoginForm />}
        </section>
        <section className="rounded-[28px] bg-[var(--sc-soft)] p-8 sm:p-12">
          <h2 className="text-2xl font-semibold tracking-tight">Visibilidade sem ruído.</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--sc-muted)]">Números contextualizados e verificações independentes.</p>
          <div className="mt-8 space-y-4">
            {[
              { icon: ShieldCheck, title: "Alertas GHSA", subtitle: "Avisos individuais do GitHub" },
              { icon: GitBranch, title: "Pacotes afetados", subtitle: "Dependências e metavulnerabilidades do npm" },
              { icon: CheckCircle2, title: "Pacotes de origem", subtitle: "Falhas diretas identificadas" },
              { icon: LockKeyhole, title: "Acesso privado", subtitle: "Credenciais protegidas no servidor" },
            ].map(({ icon: Icon, title, subtitle }) => <div key={title} className="flex items-center gap-4 border-b border-[var(--sc-border)] py-4 last:border-0">
              <span className="flex size-10 items-center justify-center rounded-full bg-[var(--sc-surface)]"><Icon className="size-4" /></span>
              <div><p className="text-sm font-semibold">{title}</p><p className="mt-1 text-xs text-[var(--sc-muted)]">{subtitle}</p></div>
            </div>)}
          </div>
        </section>
      </div>
      <footer className="px-6 py-6 text-center text-xs text-[var(--sc-subtle)]">SiteCare · MVP privado</footer>
    </main>
  );
}
