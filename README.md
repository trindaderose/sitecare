> **D1:** o histórico de inspeções pode ser salvo em Cloudflare D1. A integração e a migração estão no código, mas o banco precisa ser criado e vinculado à sua conta Cloudflare. Veja [configuração do D1](docs/d1-setup.md).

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


## Dependency Graph e varredura SPDX (nova interface)

A área principal agora usa cards escuros por repositório, com filtros de status, alertas do Dependabot, contagens do SBOM, pacotes e visualização das relações quando informadas pelo GitHub.

1. Verifique que o seu token tenha **Contents: Read** e **Dependabot alerts: Read**, e que o Dependency graph esteja habilitado.
2. Execute `npm install` e `npm run dev` normalmente. Nenhum serviço Cloudflare adicional é necessário.
3. Faça login, escolha até 12 repositórios em **Select repos**, e clique em **Scan Now** em cada card.
4. A primeira chamada solicita a geração do SBOM (API 2026-03-10). Enquanto estiver pendente, clique em **Check scan** para buscar o relatório. O GitHub pode retornar 202 até concluir.
5. Ao concluir, o card mostra o total de dependências, ecossistemas e um botão **Ver dependency graph**. O grafo exibe até 18 pacotes e somente relações que apareçam no SPDX.
6. O **score de segurança** é uma estimativa local de 0 a 100 que desconta 25 por alerta crítico, 10 por alto, 3 por médio e 1 por baixo. Não é um score oficial do GitHub; fica N/D se os alertas estiverem inacessíveis ou incompletos.

**Limitações:** o SBOM não fornece uma contagem confiável de pacotes desatualizados, por isso Outdated aparece como N/D. O gráfico representa as relações efetivamente declaradas pelo SPDX e pode não exibir arestas entre os pacotes selecionados. Dados do SBOM ficam apenas na memória da aba atual; não há histórico, auto-scan periódico ou D1. A exportação usa o fluxo assíncrono para evitar o endpoint antigo que será removido em novembro de 2026.

**Privacidade:** o download temporário é obtido sem repassar o token GitHub a domínios externos, após validação de HTTPS e do hostname. Não coloque credenciais em variáveis NEXT_PUBLIC_.

## Comparação npm audit vs Dependabot

O painel mostra separadamente os alertas do Dependabot e uma auditoria npm. As fontes não são equivalentes:

- **Dependabot**: alertas do GitHub para as dependências reconhecidas no Dependency Graph.
- **Auditar lockfile**: consulta advisories diretos do npm Registry para pacotes e versões detectados no `package-lock.json` da branch padrão. **Não** reproduz o algoritmo completo de `npm audit`, incluindo metavulnerabilidades. Contagens podem divergir.
- **Importar audit local**: execute `npm audit --json > audit.json` e importe o arquivo na linha expandida do projeto. O arquivo é interpretado somente no navegador; não é enviado ao backend e não fica persistido. Use para conferir o resumo idêntico ao emitido pela sua execução local.

Se o repositório não contiver um `package-lock.json` versionado, a auditoria remota informará que falta o arquivo. O SiteCare não consegue reproduzir a árvore local apenas com `package.json`. Verifique se o arquivo foi indevidamente adicionado ao `.gitignore`. Não envie `node_modules` nem credenciais ao GitHub.

O score no painel é uma estimativa de alertas do Dependabot, não representa auditoria completa; valores 100 aparecem com asterisco para lembrar dessa limitação.

## Claro, escuro e Google Sans

O seletor de tema aparece no dashboard e na página de login. A escolha é gravada em `localStorage`, respeitando inicialmente a preferência do sistema. A fonte Google Sans é carregada pelo CSS público do Google Fonts, com fallback Arial.

## Todas as vulnerabilidades

O painel consulta páginas adicionais do Dependabot (até 20 páginas de 100 alertas por repositório) e exibe a lista completa retornada, pesquisável e com rolagem independente. Se o limite for atingido ou a API falhar, sinaliza dados parciais, sem afirmar ausência de alertas. O servidor limita a consulta para reduzir risco de esgotar a cota da API.

O botão de auditoria npm retorna todos os advisories diretos da consulta ao registry, sem o corte anterior de 35. A importação local `npm audit --json > audit.json` agora inclui todos os avisos diretos presentes em `vulnerabilities[].via`. Pacotes com metavulnerabilidades continuam contabilizados separadamente.

A interface distingue a contagem de alertas GHSA da contagem de pacotes afetados do npm, sem misturar unidades.
