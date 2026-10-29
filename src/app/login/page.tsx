import { redirect } from "next/navigation";
import { ArrowUpRight, Check, GitBranch, LockKeyhole, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/login-form";
import { hasSession, missingConfiguration } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await hasSession()) redirect("/");
  const missing = missingConfiguration();
  return (
    <main className="min-h-screen bg-[#f7f8fa] text-[#152025] lg:grid lg:grid-cols-2">
      <section className="flex min-h-screen flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 lg:py-12">
        <div className="flex items-center gap-3 font-semibold tracking-[-0.04em]">
          <span className="flex size-10 items-center justify-center rounded-xl bg-[#192c2b] text-white">
            <ShieldCheck className="size-5" strokeWidth={1.8} />
          </span>
          <span className="text-xl">sitecare<span className="text-[#7a918a]">.</span></span>
        </div>
        <div className="mx-auto w-full max-w-[410px] py-16">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-[#dfe4e4] bg-white px-3 py-1 text-xs text-[#61716d]">
            <span className="size-1.5 rounded-full bg-[#82a99d]" />
            Monitoramento de repositórios
          </div>
          <h1 className="text-4xl font-semibold tracking-[-0.065em] sm:text-5xl">
            Seus projetos, <span className="text-[#7c948a]">sob controle.</span>
          </h1>
          <p className="mt-5 text-sm leading-7 text-[#697673]">
            Segurança, atividade e builds dos seus projetos GitHub em uma única visão.
          </p>
          {missing.length > 0 ? (
            <div className="mt-10 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
              <p className="font-semibold">Configuração local pendente</p>
              <p className="mt-2 leading-6">Adicione estas variáveis no arquivo .env.local e reinicie o servidor:</p>
              <ul className="mt-3 space-y-1 font-mono text-xs">
                {missing.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <p className="mt-3 text-xs">As instruções completas estão no README.</p>
            </div>
          ) : <LoginForm />}
        </div>
        <div className="flex items-center justify-between gap-4 text-xs text-[#84918b]">
          <span>SiteCare · MVP privado</span>
          <a href="https://github.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-[#192c2b]">GitHub <ArrowUpRight className="size-3" /></a>
        </div>
      </section>
      <section className="relative hidden min-h-screen overflow-hidden bg-[#192d2b] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-36 -top-36 size-[480px] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-12 -top-12 size-[360px] rounded-full border border-white/10" />
        <p className="relative text-sm text-white/60">Workspace / Operações técnicas</p>
        <div className="relative mx-auto w-full max-w-lg">
          <div className="rounded-[22px] border border-white/15 bg-white/10 p-6 shadow-2xl backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2"><GitBranch className="size-4 text-[#b7d5c8]" /><span className="text-sm font-medium">O que você monitora</span></div>
              <span className="rounded-md bg-white/10 px-2 py-1 text-[10px] text-white/60">API do GitHub</span>
            </div>
            <div className="mt-7 space-y-3">
              {[
                { label: "Alertas de dependências", icon: ShieldCheck },
                { label: "Execuções do GitHub Actions", icon: Check },
                { label: "Últimos commits", icon: GitBranch },
                { label: "Acesso restrito", icon: LockKeyhole },
              ].map(({ label, icon: Icon }) => (
                <div key={label} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-4 text-sm">
                  <Icon className="size-4 text-[#c0ddd0]" />
                  <span>{label}</span>
                  <Check className="ml-auto size-4 text-[#8fb5a5]" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="relative max-w-sm text-sm leading-7 text-white/55">
          Um painel minimalista para acompanhar a manutenção técnica sem depender de planilhas.
        </p>
      </section>
    </main>
  );
}
