# SiteCare

MVP privado para acompanhar repositórios GitHub: alertas abertos do Dependabot, últimos GitHub Actions e último commit na branch padrão. Construído com **Next.js App Router, TypeScript, Tailwind CSS v4 e componentes shadcn/ui (New York)**, preparado para Cloudflare Workers com OpenNext.

## Testar localmente

1. Use Node.js 22 ou 24 e npm.
2. `npm install` (o `package-lock.json` do starter será atualizado localmente).
3. Copie `.env.example` para `.env.local`.
4. Crie um **fine-grained personal access token** em [GitHub Settings](https://github.com/settings/personal-access-tokens/new) para sua conta e escolha os repositórios a monitorar. Permissões de repositório: **Metadata (read)**, **Contents (read)**, **Actions (read)** e **Dependabot alerts (read)**. O recurso Dependabot precisa estar ativado para retornar alertas. Para organizações, pode ser necessária aprovação do token.
5. Defina:
   - `GITHUB_TOKEN`: token criado no GitHub, apenas servidor.
   - `SITECARE_ADMIN_PASSWORD`: senha forte para entrar no SiteCare.
   - `SITECARE_SESSION_SECRET`: string aleatória com pelo menos 32 caracteres. Você pode gerar com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
6. Execute `npm run dev` e abra http://localhost:3000.
7. Faça login. O painel mostra até 100 repositórios disponíveis, seleciona inicialmente os primeiros cinco e verifica até doze por vez.

**Segurança:** nunca envie `.env.local` para o GitHub e nunca use `NEXT_PUBLIC_` para esses segredos. O token de uso pessoal é uma escolha provisória para teste local individual; não publique esta versão para vários usuários. Em produção, migre para autenticação individual por GitHub App e autorizações por instalação. Rotacione e revogue tokens que não estiver usando.

## O que funciona

- Login local com sessão assinada HMAC SHA-256, cookie HttpOnly, SameSite=Lax.
- Leitura de repositórios da conta autorizada.
- Seleção de repositórios persistida em `localStorage` do navegador.
- Consulta real de alertas de segurança, builds e último commit.
- Dashboard responsivo, filtros, detalhes, links para o GitHub e atualização manual.
- Diferencia dados ausentes de zero alertas. Alerta de segurança pode exigir ativação do Dependabot.
- Limite de 12 inspeções e de 100 repositórios listados, sem paginação.

## Scripts

| Comando | Função |
| --- | --- |
| `npm run dev` | Desenvolvimento local |
| `npm run lint` | ESLint 9 |
| `npm run typecheck` | TypeScript estrito |
| `npm run build` | Build Next.js |
| `npm run check` | Lint, typecheck e build |
| `npm run preview` | Build e prévia do OpenNext |
| `npm run deploy` | Build e publicação de Worker, quando autorizado |

## Cloudflare Workers: configuração manual posterior

O starter já contém `wrangler.jsonc`, `open-next.config.ts` e `next.config.ts`. **Nenhum banco D1, KV, R2, Cron ou segredo foi criado.** Para um futuro deploy, configure as três variáveis como **Secrets** do Worker, no painel Cloudflare, sem registrá-las no repositório. Publique somente quando o modelo de autenticação estiver adequado ao público pretendido.

## Limitações e próximos passos

- Não há autenticação por GitHub OAuth/App, banco de dados, agendamentos, notificações ou histórico.
- A senha única é adequada apenas para testar o MVP individualmente. Não há rate limiting próprio no formulário, então não exponha esse login publicamente sem proteção adicional.
- O token deve poder consultar os repositórios escolhidos. Respostas 403/404 para Dependabot podem indicar ausência de permissão ou recurso desligado.
- Número de alertas conta no máximo 100 abertos por repositório. Se houver paginação, a UI exibe a contagem como parcial.
- Workflow mostra a última execução da branch padrão, não um agregado de todos os checks.
- A lista considera apenas a primeira página de 100 repositórios. A seleção é local ao navegador.
- Migração recomendada: GitHub App com OAuth/instalações, D1 para workspaces e histórico, Cron Triggers para verificações, notificações e rate limiting.

## Estrutura

```text
src/
  app/
    api/auth/{login,logout}/route.ts
    api/github/{repositories,overview}/route.ts
    login/page.tsx
    page.tsx
  components/
    dashboard.tsx
    login-form.tsx
    ui/{badge,button,card,input}.tsx
  lib/{auth,github,utils}.ts
  types/github.ts
```
