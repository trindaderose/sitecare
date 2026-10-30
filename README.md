# SiteCare

**Monitoramento de segurança, dependências e atividade de repositórios GitHub.**

O SiteCare é uma aplicação privada que centraliza informações de segurança e manutenção de projetos hospedados no GitHub. Ele reúne alertas do Dependabot, dependências desatualizadas, auditorias npm, status dos workflows, atividade dos repositórios e verificações automáticas.

A aplicação utiliza Next.js e Cloudflare Workers, com persistência em Cloudflare D1 e agendamentos por Cron Triggers.

> **Estado do projeto:** aplicação funcional para uso individual ou administrativo privado. A autenticação atual utiliza uma senha compartilhada de administrador e um token GitHub configurado no servidor. Ainda não existe autenticação individual por GitHub OAuth ou GitHub App.

## Índice

1. [Funcionalidades](#funcionalidades)
2. [Tecnologias utilizadas](#tecnologias-utilizadas)
3. [Pré-requisitos](#pré-requisitos)
4. [Instalação](#instalação)
5. [Configuração do GitHub](#configuração-do-github)
6. [Variáveis de ambiente](#variáveis-de-ambiente)
7. [Configuração do Cloudflare D1](#configuração-do-cloudflare-d1)
8. [Desenvolvimento local](#desenvolvimento-local)
9. [Utilizando o dashboard](#utilizando-o-dashboard)
10. [Deploy na Cloudflare](#deploy-na-cloudflare)
11. [Monitoramento automático](#monitoramento-automático)
12. [Consultando o histórico no D1](#consultando-o-histórico-no-d1)
13. [Testes e integração contínua](#testes-e-integração-contínua)
14. [Comandos disponíveis](#comandos-disponíveis)
15. [Estrutura do projeto](#estrutura-do-projeto)
16. [Segurança e limitações](#segurança-e-limitações)
17. [Solução de problemas](#solução-de-problemas)
18. [Documentação complementar](#documentação-complementar)

---

## Funcionalidades

### Monitoramento de repositórios

O SiteCare permite:

- Consultar até 100 repositórios disponibilizados pela API do GitHub.
- Selecionar os repositórios que serão monitorados.
- Visualizar repositórios públicos e privados autorizados.
- Pesquisar repositórios pelo nome.
- Filtrar projetos com alertas, sem alertas ou ainda não verificados.
- Ordenar repositórios por score de risco, dando prioridade aos que exigem atenção.
- Consultar o último commit da branch padrão.
- Consultar o estado da última execução dos GitHub Actions.
- Atualizar todos os repositórios selecionados ou apenas um repositório individualmente.

A lista de repositórios utiliza atualmente a primeira página de até 100 resultados da API do GitHub.

### Segurança e Dependabot

A aplicação consulta alertas abertos do GitHub Dependabot e apresenta:

- Total de vulnerabilidades identificadas.
- Severidades críticas, altas, moderadas e baixas.
- Listagem de alertas com nome do pacote, descrição e link para o GitHub.
- Abas para filtrar alertas por severidade.
- Pesquisa por pacote ou descrição.
- Identificação de advisories classificados como malware pelo GitHub.
- Indicação de dados parciais ou indisponíveis.

A consulta pode percorrer até 20 páginas de 100 alertas por repositório.

Se alguma página adicional falhar ou o limite de paginação for atingido, os dados são sinalizados como parciais. Uma contagem parcial não deve ser interpretada como o total definitivo de vulnerabilidades.

**Malware:** o SiteCare identifica malware apenas quando o GitHub fornece explicitamente essa classificação no advisory. Isso não equivale a uma análise independente de código malicioso.

### Score de segurança

Cada repositório recebe uma estimativa de score de 0 a 100, calculada a partir da quantidade e da severidade dos alertas encontrados.

A fórmula atual utiliza estes pesos:

| Severidade | Peso |
| --- | ---: |
| Crítica | 12 |
| Alta | 6 |
| Moderada | 2 |
| Baixa | 0,5 |

O cálculo utiliza uma curva exponencial:

```text
peso = críticas × 12 + altas × 6 + moderadas × 2 + baixas × 0,5

score = round(100 × exp(-peso / 30))
```

O resultado é limitado ao intervalo de 0 a 100.

**Importante:**

- O score é uma estimativa do SiteCare, não uma avaliação oficial do GitHub.
- Um score de 100 não garante que o projeto esteja livre de vulnerabilidades.
- Quando não há dados verificados, o dashboard pode apresentar um score provisório de 0.
- Repositórios sem dados verificáveis são ordenados depois daqueles com dados disponíveis.
- Scores calculados com dados parciais também são estimativas incompletas.

### Dependências e SBOM

O SiteCare utiliza o Dependency Graph do GitHub para solicitar relatórios SBOM no formato SPDX.

As informações incluem:

- Quantidade de dependências.
- Dependências diretas, quando as relações SPDX permitem identificá-las.
- Ecossistemas detectados.
- Pacotes npm desatualizados.
- Visualização das relações entre dependências.
- Indicação de dados incompletos.

A comparação de versões npm utiliza uma amostra limitada de até 24 pacotes elegíveis por análise.

O grafo visual utiliza parte dos pacotes e relações retornados pelo SPDX. Ele não representa necessariamente toda a árvore de dependências.

### Auditoria npm

O SiteCare oferece duas formas de auditoria.

**Auditar lockfile**

Consulta o `package-lock.json` da branch padrão no GitHub e utiliza o npm Registry para identificar advisories associados às versões instaladas.

Essa análise não reproduz integralmente o algoritmo do comando `npm audit`, especialmente o cálculo de metavulnerabilidades.

**Importar audit local**

Permite importar um relatório gerado na máquina do desenvolvedor:

```bash
npm audit --json > audit.json
```

O SiteCare interpreta o relatório diretamente no navegador, sem enviá-lo ao backend.

Isso permite comparar os resultados do npm local com os dados coletados pelo GitHub.

### Monitoramento automático

O SiteCare utiliza Cloudflare Cron Triggers para executar inspeções sem necessidade de manter o dashboard aberto.

A rotina:

- Consulta os repositórios registrados no D1.
- Processa até 3 repositórios elegíveis por execução.
- Registra resultados no D1.
- Atualiza o próximo horário elegível de cada repositório.
- Registra falhas de execução.
- Mantém o histórico para consultas futuras.

O agendamento padrão acontece a cada hora. Cada repositório processado com sucesso fica elegível novamente após 24 horas.

## Tecnologias utilizadas

| Tecnologia | Utilização |
| --- | --- |
| Next.js 16 | Aplicação, App Router e rotas de API |
| React 19 | Interface e componentes |
| TypeScript 5 | Tipagem estática |
| Tailwind CSS 4 | Estilização |
| Componentes estilo shadcn/ui | Cards, badges, botões, inputs e abas |
| Lucide React | Ícones |
| OpenNext for Cloudflare | Adaptação do Next.js para Workers |
| Cloudflare Workers | Hospedagem e execução |
| Cloudflare D1 | Persistência dos dados |
| Cloudflare Cron Triggers | Agendamento de verificações |
| GitHub REST API | Repositórios, Dependabot, Actions e Dependency Graph |
| npm Registry API | Consulta de advisories e versões |
| GitHub Actions | Integração contínua |

O projeto utiliza npm como gerenciador de pacotes.

Não é necessário contratar um servidor Node.js tradicional nem utilizar um banco PostgreSQL para executar a arquitetura atual.

Os custos e limites dependem do plano e do consumo dos recursos utilizados na Cloudflare e no GitHub.

---

## Pré-requisitos

Antes de instalar o SiteCare, prepare:

- Git.
- Node.js 24, versão recomendada e utilizada pela CI.
- npm compatível com a versão do Node.js.
- Uma conta GitHub.
- Acesso aos repositórios que deseja monitorar.
- Uma conta Cloudflare com Workers e D1 disponíveis.
- Wrangler, já incluído nas dependências de desenvolvimento.

O `package.json` aceita Node.js a partir da versão 20.9.0, mas utilizar Node.js 24 reduz diferenças em relação ao ambiente de integração contínua.

Verifique as versões instaladas:

```bash
node --version
npm --version
git --version
```

O desenvolvimento local pode ser feito no Windows, macOS ou Linux.

Para builds OpenNext, o ambiente Linux ou WSL2 é recomendado. O OpenNext pode funcionar no Windows, mas a própria ferramenta alerta sobre possíveis incompatibilidades.

---

## Instalação

### 1. Clonar o repositório

```bash
git clone https://github.com/trindaderose/sitecare.git
```

Entre na pasta:

```bash
cd sitecare
```

O repositório original é privado. Para cloná-lo, é necessário ter acesso autorizado ou utilizar uma cópia disponibilizada pelo proprietário.

Caso esteja utilizando seu próprio fork, substitua a URL pela URL correspondente.

### 2. Instalar as dependências

```bash
npm ci
```

O `npm ci` utiliza o `package-lock.json` para instalar as versões registradas pelo projeto.

Ele é recomendado para reproduzir o ambiente da aplicação.

Se o `package.json` e o `package-lock.json` estiverem inconsistentes, a instalação será interrompida. Nesse caso, o responsável pelo repositório deve corrigir o lockfile e registrar a alteração no controle de versão.

Não utilize `npm install --force` ou `--legacy-peer-deps` como solução padrão para conflitos de dependências.

### 3. Criar o arquivo de ambiente

No PowerShell:

```powershell
Copy-Item .env.example .env.local
```

No macOS ou Linux:

```bash
cp .env.example .env.local
```

Configure as variáveis antes de iniciar a aplicação.

---

## Configuração do GitHub

O SiteCare utiliza um token GitHub para consultar informações dos repositórios autorizados.

### 1. Criar um Personal Access Token

Acesse:

https://github.com/settings/personal-access-tokens/new

Escolha um **Fine-grained personal access token**.

Configure o proprietário do recurso e selecione os repositórios que deseja disponibilizar ao SiteCare.

Em organizações GitHub, o token pode depender de aprovação administrativa.

### 2. Configurar permissões

Em **Repository permissions**, conceda:

| Permissão | Nível | Finalidade |
| --- | --- | --- |
| Metadata | Read | Identificação e metadados |
| Contents | Read | Commits e leitura de `package-lock.json` |
| Actions | Read | Histórico de workflows |
| Dependabot alerts | Read | Alertas de dependências |

Conceda apenas o acesso necessário.

O token também precisa permitir que o usuário autenticado consulte os repositórios selecionados pelo endpoint do GitHub utilizado pelo SiteCare.

### 3. Habilitar recursos de segurança

Nos repositórios monitorados, verifique as configurações de segurança do GitHub.

Quando disponíveis, habilite:

- Dependency graph.
- Dependabot alerts.

Esses recursos são necessários para a obtenção de parte dos dados de dependências e vulnerabilidades.

As configurações podem variar conforme o tipo de repositório e as políticas da organização.

### 4. Armazenar o token

Copie o token criado para a variável:

```dotenv
GITHUB_TOKEN=github_pat_SEU_TOKEN
```

Nunca inclua o token no código-fonte ou em variáveis com prefixo `NEXT_PUBLIC_`.

---

## Variáveis de ambiente

O SiteCare utiliza três variáveis essenciais para autenticação e consultas GitHub.

| Variável | Obrigatória | Finalidade |
| --- | --- | --- |
| `GITHUB_TOKEN` | Sim | Consultas autenticadas à API do GitHub |
| `SITECARE_ADMIN_PASSWORD` | Sim | Senha de acesso ao SiteCare |
| `SITECARE_SESSION_SECRET` | Sim | Assinatura das sessões |
| `CLOUDFLARE_API_TOKEN` | Não para execução da aplicação | Autenticação em operações administrativas ou CI |
| `CLOUDFLARE_ACCOUNT_ID` | Não para execução da aplicação | Identificação da conta Cloudflare em operações administrativas |

### Exemplo de `.env.local`

```dotenv
GITHUB_TOKEN=github_pat_SEU_TOKEN
SITECARE_ADMIN_PASSWORD=SUA_SENHA_FORTE
SITECARE_SESSION_SECRET=SUA_CHAVE_ALEATORIA
```

A chave de sessão deve conter pelo menos 32 caracteres.

Você pode gerar uma chave segura com:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copie o resultado para `SITECARE_SESSION_SECRET`.

### Sobre os tokens Cloudflare

`CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` não são necessários para o funcionamento do dashboard.

Eles podem ser utilizados por ambientes de deploy automatizado, quando exigidos pela estratégia de autenticação escolhida.

Se você utiliza `npx wrangler login`, normalmente não precisa definir manualmente um token Cloudflare para os comandos locais.

**Não confunda o token de API da Cloudflare com `GITHUB_TOKEN`.** São credenciais de serviços diferentes.

### Cuidados

- Não registre `.env.local` no Git.
- Não envie secrets em issues, PRs ou logs.
- Não configure segredos de servidor usando `NEXT_PUBLIC_`.
- Utilize credenciais diferentes para ambientes independentes, quando possível.
- Revogue tokens antigos ou desnecessários.

O `.gitignore` já ignora arquivos `.env` e outros arquivos de credenciais locais.

---

## Configuração do Cloudflare D1

O SiteCare utiliza D1 para armazenar o histórico das verificações e os repositórios selecionados para monitoramento automático.

**Cada pessoa ou instalação deve utilizar um D1 próprio.**

O repositório possui um identificador de banco configurado em `wrangler.jsonc`, referente à instalação original. Ao instalar o SiteCare em outra conta Cloudflare, substitua esse identificador pelo ID do seu próprio banco.

### 1. Autenticar o Wrangler

```bash
npx wrangler login
```

O navegador solicitará autorização para acessar a conta Cloudflare.

Depois confira:

```bash
npx wrangler whoami
```

Verifique se a conta exibida é aquela onde pretende criar o banco.

### 2. Criar o banco

```bash
npx wrangler d1 create sitecare-db
```

O Wrangler retornará o nome e o identificador do banco, chamado `database_id`.

Anote o valor retornado.

Se o Wrangler perguntar se o desenvolvimento local deve acessar o banco remoto, escolha **N** para manter o armazenamento local separado da produção.

### 3. Configurar o binding

Abra `wrangler.jsonc`.

Localize `d1_databases` e substitua o identificador pelo ID do seu banco:

```json
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "sitecare-db",
    "database_id": "ID_REAL_DO_SEU_BANCO"
  }
]
```

Mantenha o binding exatamente como `DB`.

O código acessa o banco por meio de `env.DB`. Utilizar outro nome, como `sitecare_db`, fará a aplicação não encontrar o recurso.

Se você utilizar um nome de banco diferente, ajuste `database_name` e os comandos de migração de maneira consistente.

### 4. Entender as migrações

O projeto possui duas migrações principais.

**`0001_repository_checks.sql`**

Cria a tabela `repository_checks`, que armazena:

- Repositório.
- Data e horário da inspeção.
- Estado da consulta de segurança.
- Quantidade de alertas.
- Contagem por severidade.
- Indicador de dados parciais.
- Score estimado.
- Estado do workflow.
- Data do último commit.
- Quantidade de erros registrados.

**`0002_monitored_repositories.sql`**

Cria a tabela `monitored_repositories`, responsável por armazenar:

- Repositórios selecionados.
- Branch padrão de cada repositório.
- Próxima verificação agendada.
- Data da última verificação.
- Último erro da rotina automática.

### 5. Aplicar as migrações locais

```bash
npx wrangler d1 migrations apply sitecare-db --local
```

Confirme a operação quando solicitado.

Isso cria as tabelas no armazenamento local utilizado pelo Wrangler durante o desenvolvimento.

### 6. Aplicar as migrações remotas

```bash
npx wrangler d1 migrations apply sitecare-db --remote
```

Essa operação cria as tabelas no D1 remoto da sua conta Cloudflare.

O armazenamento local e o remoto são independentes.

**Aplicar uma migração com `--remote` não cria automaticamente as tabelas locais, e vice-versa.**

### 7. Atualizar os tipos Cloudflare

```bash
npm run cf-typegen
```

O comando gera os tipos de ambiente a partir do `wrangler.jsonc`.

Alternativamente:

```bash
npx wrangler types --env-interface CloudflareEnv env.d.ts
```

O ambiente gerado deve reconhecer o binding D1.

### 8. Conferir as tabelas

Para verificar o banco local:

```bash
npx wrangler d1 execute sitecare-db --local --command "SELECT name FROM sqlite_master WHERE type='table';"
```

Para verificar o banco remoto:

```bash
npx wrangler d1 execute sitecare-db --remote --command "SELECT name FROM sqlite_master WHERE type='table';"
```

As tabelas `repository_checks` e `monitored_repositories` devem aparecer.

---

## Desenvolvimento local

Depois de instalar as dependências, configurar as variáveis e aplicar as migrações locais:

```bash
npm run dev
```

Abra:

http://localhost:3000

O Next.js executa a aplicação em desenvolvimento.

A integração com os recursos Cloudflare é inicializada no `next.config.ts` através de `initOpenNextCloudflareForDev()`.

Isso permite que o código utilize o contexto Cloudflare durante o desenvolvimento local.

### Primeiro acesso

1. Abra a página de login.
2. Digite a senha definida em `SITECARE_ADMIN_PASSWORD`.
3. Aguarde a consulta dos repositórios GitHub.
4. Selecione os projetos que deseja monitorar.
5. Expanda um repositório para visualizar seus detalhes.

Na primeira utilização, o dashboard seleciona até cinco repositórios disponíveis, caso não encontre uma seleção anterior no navegador.

A seleção fica armazenada em `localStorage`.

**Observação sobre a versão atual:** a seleção inicial carregada automaticamente não é necessariamente sincronizada com o D1. Para assegurar que os projetos entrem no monitoramento automático, altere a seleção de pelo menos um repositório. Essa ação aciona a sincronização com a API `/api/github/monitored`.

### Desenvolvimento com Cloudflare Workers

Além de `npm run dev`, você pode executar:

```bash
npm run preview
```

Esse comando cria o bundle OpenNext e inicia uma prévia no ambiente de execução Cloudflare Workers.

O modo preview é especialmente útil para identificar problemas que não aparecem no servidor padrão do Next.js.

---

## Utilizando o dashboard

### Seleção de repositórios

O SiteCare apresenta os repositórios disponibilizados pelo token GitHub.

Utilize as caixas de seleção para definir quais serão monitorados.

O limite atual é de até 100 repositórios por consulta.

A seleção do navegador é sincronizada com o D1 quando modificada, permitindo que o Cron utilize os registros posteriormente.

### Atualizar repositórios

A atualização geral consulta os repositórios selecionados.

Nos detalhes expandidos de cada projeto, o botão **Atualizar repositório** realiza uma nova consulta apenas daquele repositório.

As informações atualizadas incluem:

- Alertas Dependabot.
- Severidades.
- Indicação de malware.
- Score de segurança.
- Último workflow.
- Último commit.

A consulta também pode registrar um novo snapshot no D1, quando o banco estiver disponível.

### Consultar vulnerabilidades

Expanda um repositório e abra a seção de segurança.

Utilize as abas:

- Todos.
- Críticas.
- Altas.
- Moderadas.
- Baixas.
- Malware.
- Outras, quando houver severidades não reconhecidas.

A aba Malware utiliza apenas as classificações explicitamente informadas pelo GitHub.

Os alertas exibem links para a página correspondente no GitHub.

### Auditar lockfile

Clique em **Auditar lockfile**.

O SiteCare tentará ler o arquivo `package-lock.json` da branch padrão e consultar a API de advisories do npm Registry.

O arquivo precisa existir no GitHub.

A implementação possui um limite de tamanho de 4 MB para o lockfile.

### Importar auditoria local

No repositório que deseja analisar, execute:

```bash
npm audit --json > audit.json
```

Em seguida, utilize **Importar audit local** no SiteCare.

O arquivo será processado no navegador.

Os resultados locais podem divergir das consultas ao npm Registry e ao Dependabot, pois representam métodos e unidades de contagem diferentes.

### Scan Now e Dependency Graph

Na seção **Dependências e versões**, utilize **Scan Now** para solicitar o SBOM.

Dependendo do estado da geração, a API pode informar que o relatório ainda está em processamento.

Nesse caso, utilize **Check scan** para tentar recuperar o relatório posteriormente.

Quando estiver disponível, o dashboard poderá exibir:

- Total de dependências.
- Dependências diretas identificadas.
- Ecossistemas.
- Pacotes npm desatualizados na amostra.
- Dependency Graph visual.

### Status dos builds

O status apresentado na tabela corresponde à última execução de workflow consultada para a branch padrão.

Os badges incluem estados como:

- `Done`: workflow concluído com sucesso.
- `In Process`: workflow em andamento.
- `Failed`: workflow com falha.
- `No builds`: nenhuma execução encontrada.
- `Unknown`: informação indisponível.
- `Waiting`: dados ainda não carregados.

O SiteCare não executa builds dos repositórios monitorados. Ele consulta informações disponibilizadas pelo GitHub Actions.

---

## Deploy na Cloudflare

O SiteCare foi preparado para publicação como **Cloudflare Worker**, utilizando OpenNext.

Ele não utiliza exportação estática com `output: "export"` nem depende de um diretório `out`.

### 1. Verificar a configuração do Wrangler

O arquivo `wrangler.jsonc` define as configurações de deploy.

Exemplo simplificado:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "sitecare",
  "main": "./custom-worker.ts",
  "compatibility_date": "2025-10-08",
  "compatibility_flags": [
    "nodejs_compat",
    "global_fetch_strictly_public"
  ],
  "assets": {
    "binding": "ASSETS",
    "directory": ".open-next/assets"
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "sitecare-db",
      "database_id": "ID_REAL_DO_SEU_BANCO"
    }
  ],
  "triggers": {
    "crons": ["0 * * * *"]
  },
  "observability": {
    "enabled": true
  },
  "upload_source_maps": true
}
```

**Não substitua o restante da configuração do projeto automaticamente pelo exemplo.** Utilize-o como referência e mantenha as opções necessárias da versão instalada.

O nome do Worker pode ser alterado, desde que a configuração de deploy e o projeto Cloudflare correspondente sejam consistentes.

### 2. Configurar Secrets de produção

No painel Cloudflare:

**Workers & Pages → sitecare → Settings → Variables and Secrets**

Adicione como Secrets de tempo de execução:

```text
GITHUB_TOKEN
SITECARE_ADMIN_PASSWORD
SITECARE_SESSION_SECRET
```

Os valores devem corresponder às credenciais utilizadas pela instalação.

Também é possível configurar os Secrets pelo terminal:

```bash
npx wrangler secret put GITHUB_TOKEN --name sitecare
npx wrangler secret put SITECARE_ADMIN_PASSWORD --name sitecare
npx wrangler secret put SITECARE_SESSION_SECRET --name sitecare
```

Cada comando solicitará o valor do segredo.

A gravação de Secrets pode publicar uma nova versão do Worker. Confira o ambiente de destino antes de executar esses comandos.

**Importante:** variáveis e segredos de build não substituem automaticamente os Secrets de tempo de execução.

O Cron precisa encontrar `GITHUB_TOKEN` no ambiente do Worker publicado.

### 3. Verificar o binding D1

No painel Cloudflare, confira os bindings do Worker.

O resultado esperado é:

| Tipo | Binding | Recurso |
| --- | --- | --- |
| D1 Database | `DB` | `sitecare-db` |

O banco precisa pertencer à conta Cloudflare utilizada no deploy.

### 4. Aplicar as migrações remotas

```bash
npx wrangler d1 migrations apply sitecare-db --remote
```

As migrações devem ser aplicadas antes de começar a utilizar as funções que dependem das tabelas.

### 5. Executar as verificações de qualidade

```bash
npm run check
```

Esse comando executa ESLint, verificação TypeScript, testes e build Next.js.

Para validar o bundle Cloudflare:

```bash
npx opennextjs-cloudflare build
```

### 6. Publicar manualmente

```bash
npm run deploy
```

O script executa o build OpenNext e publica o Worker.

Após o deploy, confira a URL de acesso apresentada pelo Wrangler ou o domínio configurado na Cloudflare.

### 7. Configurar Workers Builds com GitHub

Também é possível conectar o repositório ao **Cloudflare Workers Builds**, permitindo publicação automática a partir de commits.

No painel Cloudflare:

1. Abra Workers & Pages.
2. Selecione o Worker `sitecare`.
3. Acesse Settings → Builds.
4. Conecte o repositório GitHub.
5. Escolha a branch `main`.
6. Configure os comandos de build e deploy.
7. Salve as configurações.

Para OpenNext, utilize:

**Build command:**

```bash
npx opennextjs-cloudflare build
```

**Deploy command:**

```bash
npx opennextjs-cloudflare deploy
```

Esses comandos permitem que o OpenNext gere e publique o Worker adequadamente.

Não utilize apenas `next build` como substituto do build OpenNext.

Se utilizar builds de preview, configure também o comando de preview ou upload compatível com OpenNext.

### 8. Configurar o token de build

O Workers Builds utiliza um token Cloudflare para autorizar operações de publicação.

Configure esse token no campo **API Token** das configurações de build.

Ele é diferente de:

- `GITHUB_TOKEN`, usado pelo SiteCare.
- `CLOUDFLARE_API_TOKEN`, que pode ser utilizado em outros fluxos administrativos.
- Secrets de tempo de execução.

Não é necessário adicionar o token gerenciado pelo Workers Builds aos Secrets de execução do SiteCare.

Se o token for removido ou rotacionado, selecione um novo token autorizado e salve a configuração de build.

---

## Monitoramento automático

O SiteCare utiliza um Worker personalizado definido em `custom-worker.ts`.

Esse arquivo preserva o tratamento das requisições HTTP pelo OpenNext e adiciona um handler para eventos `scheduled`.

### Agendamento

A configuração padrão é:

```json
"triggers": {
  "crons": ["0 * * * *"]
}
```

A expressão significa uma execução a cada hora cheia.

O Cron utiliza UTC.

Por exemplo, considerando Brasília em UTC−3:

| UTC | Brasília |
| --- | --- |
| 12:00 | 09:00 |
| 15:00 | 12:00 |
| 18:00 | 15:00 |
| 21:00 | 18:00 |

As execuções continuam durante a madrugada.

Alterações no agendamento podem levar alguns minutos para se propagar.

### Funcionamento

A cada evento agendado:

1. O Worker acessa o binding `DB`.
2. Recupera os repositórios elegíveis em `monitored_repositories`.
3. Seleciona até três repositórios.
4. Consulta os dados do GitHub usando `GITHUB_TOKEN`.
5. Salva os resultados em `repository_checks`.
6. Atualiza `last_checked_at`.
7. Define o próximo horário elegível.

Após uma verificação bem-sucedida, o repositório fica elegível novamente em aproximadamente 24 horas.

Falhas operacionais registradas pela rotina permitem uma nova tentativa após aproximadamente uma hora.

A rotina limita a quantidade de repositórios por execução para evitar concentrar chamadas à API do GitHub.

O limite de três repositórios por execução significa que uma lista grande poderá levar várias horas para completar seu primeiro ciclo.

### Verificar se o Cron está ativo

No painel Cloudflare:

**Workers & Pages → sitecare → Settings → Triggers**

Confirme a presença da expressão:

```text
0 * * * *
```

### Acompanhar logs

Execute:

```bash
npx wrangler tail sitecare --format pretty
```

Durante uma execução, o Worker pode registrar:

```text
SiteCare Cron completed { checked: 3, failures: 0 }
```

Significado:

- `checked`: quantidade de verificações gravadas naquela execução.
- `failures`: falhas de processamento ou persistência.

Uma execução com `checked: 0` não indica necessariamente um erro. Pode significar que não havia repositórios elegíveis.

A gravação de um registro também não garante que o GitHub tenha disponibilizado todos os dados de segurança. Para confirmar isso, verifique `security_state`.

### Repositórios elegíveis

O Cron utiliza somente os repositórios persistidos na tabela `monitored_repositories`.

Se a tabela estiver vazia, o agendamento poderá executar sem consultar nenhum projeto.

A seleção deve ser realizada na aplicação publicada para sincronizar os dados com o D1 remoto.

### Limitações do agendamento

A versão atual:

- Não envia notificações por e-mail ou WhatsApp.
- Não possui fila distribuída de tarefas.
- Não possui mecanismo completo de locks para impedir execuções simultâneas.
- Não executa auditorias npm completas durante o Cron.
- Não substitui ferramentas especializadas de proteção contra malware.

---

## Consultando o histórico no D1

O SiteCare armazena o histórico das verificações em D1.

Embora o gráfico histórico tenha sido removido do dashboard para simplificar a interface, os dados continuam sendo registrados.

### Ver repositórios monitorados

Banco local:

```bash
npx wrangler d1 execute sitecare-db --local --command "SELECT repository, default_branch, next_check_at, last_checked_at, last_error FROM monitored_repositories;"
```

Banco remoto:

```bash
npx wrangler d1 execute sitecare-db --remote --command "SELECT repository, default_branch, next_check_at, last_checked_at, last_error FROM monitored_repositories;"
```

### Ver verificações recentes

```bash
npx wrangler d1 execute sitecare-db --remote --command "SELECT repository, checked_at, alerts, score, security_state FROM repository_checks ORDER BY id DESC LIMIT 10;"
```

### Ver histórico de um repositório

Substitua `owner/repo` pelo repositório desejado:

```bash
npx wrangler d1 execute sitecare-db --remote --command "SELECT checked_at, score, alerts, critical, high, medium, low, is_partial FROM repository_checks WHERE repository = 'owner/repo' ORDER BY checked_at DESC LIMIT 30;"
```

### Consultar erros recentes do Cron

```bash
npx wrangler d1 execute sitecare-db --remote --command "SELECT repository, last_checked_at, last_error FROM monitored_repositories WHERE last_error IS NOT NULL;"
```

### Endpoint de histórico

O projeto também disponibiliza um endpoint autenticado:

```http
GET /api/github/history?repository=owner/repo
```

Esse endpoint retorna as verificações mais recentes do repositório.

Ele exige uma sessão válida do SiteCare e não é destinado ao acesso público.

---

## Testes e integração contínua

O projeto possui uma pipeline GitHub Actions em:

```text
.github/workflows/quality.yml
```

O workflow é acionado em:

- Pushes para `main`.
- Pull requests direcionadas à `main`.
- Execução manual pelo GitHub Actions.

### Etapas

A pipeline utiliza Node.js 24 e executa:

1. Checkout do repositório.
2. Instalação de dependências com `npm ci`.
3. ESLint.
4. Verificação TypeScript.
5. Testes automatizados.
6. Build Next.js.
7. Build OpenNext para Cloudflare.

### Executar localmente

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Ou execute todas as verificações do script principal:

```bash
npm run check
```

Para validar a adaptação Cloudflare:

```bash
npx opennextjs-cloudflare build
```

### Cobertura atual dos testes

O projeto contém testes para aspectos como:

- Cálculo e limites do score de segurança.
- Ordenação de repositórios por risco.
- Tratamento de informações indisponíveis.
- Interpretação de relatórios SPDX.
- Relações entre dependências.
- Respostas simuladas da API do GitHub.
- Falhas de paginação do Dependabot.
- Classificação explícita de avisos de malware.

A cobertura não garante ausência de bugs. Testes adicionais de integração, interface e execução real do Cron ainda podem ser desenvolvidos.

---

## Comandos disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor Next.js em desenvolvimento |
| `npm run build` | Gera o build Next.js |
| `npm run start` | Executa o build Next.js em modo servidor |
| `npm run lint` | Executa ESLint |
| `npm run typecheck` | Verifica os tipos TypeScript |
| `npm run test` | Executa os testes automatizados |
| `npm run check` | Executa lint, tipos, testes e build |
| `npm run cf-typegen` | Gera tipos para o ambiente Cloudflare |
| `npm run preview` | Compila e inicia prévia OpenNext |
| `npm run deploy` | Compila e publica no Cloudflare Workers |

### Comandos Wrangler úteis

```bash
npx wrangler whoami
npx wrangler d1 list
npx wrangler d1 migrations apply sitecare-db --local
npx wrangler d1 migrations apply sitecare-db --remote
npx wrangler secret list --name sitecare
npx wrangler tail sitecare --format pretty
```

---

## Estrutura do projeto

Estrutura resumida dos principais arquivos:

```text
sitecare/
├── .github/
│   └── workflows/
│       └── quality.yml
├── docs/
│   ├── cron-setup.md
│   └── d1-setup.md
├── migrations/
│   ├── 0001_repository_checks.sql
│   └── 0002_monitored_repositories.sql
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   ├── login/
│   │   │   │   └── logout/
│   │   │   └── github/
│   │   │       ├── history/
│   │   │       ├── monitored/
│   │   │       ├── npm-audit/
│   │   │       ├── overview/
│   │   │       ├── repositories/
│   │   │       └── sbom/
│   │   ├── login/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── dashboard.tsx
│   │   ├── repository-security.tsx
│   │   ├── build-status-badge.tsx
│   │   └── ui/
│   ├── lib/
│   │   ├── auth.ts
│   │   ├── d1.ts
│   │   ├── github.ts
│   │   ├── sbom.ts
│   │   ├── scheduled-checks.ts
│   │   └── security-score.ts
│   └── types/
├── custom-worker.ts
├── next.config.ts
├── open-next.config.ts
├── package.json
├── package-lock.json
├── tsconfig.json
├── wrangler.jsonc
└── README.md
```

### Responsabilidades principais

**`src/lib/github.ts`**

Contém as consultas e o processamento dos dados da API do GitHub.

**`src/lib/sbom.ts`**

Solicita e interpreta relatórios SPDX, incluindo dependências e relações.

**`src/lib/security-score.ts`**

Calcula o score e define a ordenação por risco.

**`src/lib/d1.ts`**

Gerencia a gravação e leitura do histórico de inspeções no D1.

**`src/lib/scheduled-checks.ts`**

Implementa a persistência dos repositórios monitorados e a rotina de verificações agendadas.

**`src/components/dashboard.tsx`**

Implementa a interface principal, seleção de repositórios, atualizações e ações do usuário.

**`src/components/repository-security.tsx`**

Apresenta os detalhes de segurança, filtros de severidade, malware, auditoria npm e atividade.

**`custom-worker.ts`**

Integra o handler HTTP gerado pelo OpenNext com o evento `scheduled` do Cloudflare Workers.

**`wrangler.jsonc`**

Define Worker, bindings, compatibilidade, assets e Cron Triggers.

---

## Segurança e limitações

O SiteCare trabalha com informações de repositórios privados e pode utilizar credenciais com acesso a projetos confidenciais.

Por isso, o controle de acesso deve ser tratado como parte essencial da implantação.

### Autenticação

A autenticação atual utiliza:

- Uma senha única de administrador.
- Sessões assinadas com HMAC SHA-256.
- Cookies HttpOnly.
- SameSite=Lax.
- Cookies Secure em produção.
- Validade de sessão de sete dias.

Esse modelo é adequado principalmente para uso individual ou administrativo controlado.

**Não é uma solução multiusuário completa.**

Ainda não existem contas individuais, permissões por organização ou isolamento de dados por workspace.

O formulário de login também não possui rate limiting próprio.

Para exposição mais ampla, recomenda-se utilizar proteção adicional na Cloudflare e evoluir para autenticação individual.

### Tokens

O token GitHub permite que a aplicação consulte repositórios autorizados.

Seu escopo deve ser o menor possível.

Nunca exponha:

- `GITHUB_TOKEN`.
- `SITECARE_ADMIN_PASSWORD`.
- `SITECARE_SESSION_SECRET`.
- Tokens administrativos da Cloudflare.

Quando aplicável, configure regras de segurança no Cloudflare WAF para reduzir abuso dos endpoints de autenticação.

### Limites da API

A API do GitHub aplica limites de requisições.

Consultas extensas de Dependabot podem ser interrompidas por limites, indisponibilidade temporária ou timeout.

O SiteCare sinaliza resultados parciais quando não consegue concluir a paginação.

Ainda não existe uma implementação completa de tentativas automáticas com backoff para todos os tipos de falha.

### Limites do monitoramento

O SiteCare não substitui:

- Revisão manual de segurança.
- Análise estática especializada.
- Scanners de malware independentes.
- Ferramentas de análise dinâmica.
- Revisão de código.
- Políticas de atualização de dependências.
- Gestão de incidentes.

Os indicadores refletem somente as fontes efetivamente consultadas.

### Histórico e retenção

As verificações são armazenadas no D1, mas a versão atual não implementa uma política automática de exclusão ou retenção dos registros antigos.

Instalações com muitos repositórios devem acompanhar o crescimento do banco e os limites de sua conta Cloudflare.

### Melhorias futuras

Possíveis evoluções incluem:

- GitHub App para autenticação e autorização por instalação.
- Suporte a usuários e workspaces independentes.
- Controle de acesso por organização.
- Rate limiting no login e nas APIs.
- Retry e backoff para a API GitHub.
- Monitoramento de pacotes maliciosos com fontes adicionais.
- Notificações por e-mail ou outros canais.
- Comparação de verificações anteriores.
- Políticas de retenção de dados.
- Locks distribuídos para execução agendada.
- Testes de integração e de interface.

---

## Solução de problemas

### `npm ci` informa que o lockfile está inconsistente

Exemplo:

```text
npm ci can only install packages when your package.json
and package-lock.json are in sync
```

O arquivo de lock precisa ser atualizado pelo mantenedor.

Em um ambiente de manutenção, execute:

```bash
npm install
npm run check
```

Revise as alterações e registre o `package-lock.json` corrigido no repositório.

Depois, novas instalações poderão utilizar `npm ci` normalmente.

### `GITHUB_TOKEN` não configurado

Verifique se existe um `.env.local` com `GITHUB_TOKEN` preenchido.

Reinicie o servidor após alterar as variáveis.

Em produção, confirme que o Secret existe nos recursos de execução do Worker.

Para conferir os nomes dos Secrets:

```bash
npx wrangler secret list --name sitecare
```

### Dependabot retorna 403 ou 404

Verifique:

- Se o token possui permissão `Dependabot alerts: Read`.
- Se o repositório está entre os autorizados.
- Se Dependabot alerts está habilitado.
- Se existe alguma política de organização restringindo acesso.

Não interprete respostas indisponíveis como zero vulnerabilidades.

### Falha ao carregar páginas adicionais do Dependabot

Essa mensagem indica que uma página inicial foi consultada, mas uma página posterior não pôde ser recuperada.

Possíveis causas:

- Rate limiting da API.
- Timeout.
- Falha temporária do GitHub.
- Resposta HTTP inesperada.
- Mudança ou restrição de permissão.

O SiteCare mantém os dados já coletados e marca o resultado como parcial.

### D1 ainda não está vinculado ao Worker

Confira `wrangler.jsonc`.

O binding deve ser:

```json
"binding": "DB"
```

Atualize os tipos:

```bash
npm run cf-typegen
```

Reinicie o desenvolvimento.

Se o problema persistir, confira o binding no painel Cloudflare e o banco selecionado.

### `D1_ERROR: no such table: monitored_repositories`

A migração correspondente ainda não foi aplicada no ambiente utilizado pela aplicação.

Para desenvolvimento local:

```bash
npx wrangler d1 migrations apply sitecare-db --local
```

Para produção:

```bash
npx wrangler d1 migrations apply sitecare-db --remote
```

Os dois ambientes possuem bancos separados.

### D1 retorna erro 7403

Exemplo:

```text
The given account is not valid or is not authorized
to access this service
```

Verifique:

1. A conta usada pelo Wrangler.
2. O `database_id` configurado.
3. As permissões do token Cloudflare.
4. A conta proprietária do banco.

Comandos úteis:

```bash
npx wrangler whoami
npx wrangler d1 list
```

Para migrações remotas com token de API, ele deve possuir autorização adequada para editar o D1 da conta correspondente.

### Deploy retorna `No access to the specified service`

O token pode ter acesso ao D1, mas não possuir permissão para modificar Workers.

Confirme as permissões de publicação de Workers e a conta selecionada.

Depois tente novamente:

```bash
npm run deploy
```

### Workers Builds informa que o token foi removido

Exemplo:

```text
The build token selected for this build has been
deleted or rolled
```

Acesse:

**Workers & Pages → sitecare → Settings → Builds**

Selecione ou crie um token válido para Workers Builds, salve a configuração e execute novamente o build.

Esse token é diferente do `GITHUB_TOKEN`.

### Cron executa, mas informa bindings indisponíveis

Exemplo:

```text
SiteCare Cron: DB or GITHUB_TOKEN binding unavailable
```

Verifique separadamente:

1. Se o Worker possui o binding D1 chamado `DB`.
2. Se o Secret `GITHUB_TOKEN` está configurado em tempo de execução.
3. Se o Worker foi publicado após a configuração.

O fato de a aplicação ter variáveis no ambiente de build não garante que elas estejam disponíveis durante os eventos agendados.

### Cron executa com `checked: 0`

Verifique a tabela:

```bash
npx wrangler d1 execute sitecare-db --remote --command "SELECT repository, next_check_at FROM monitored_repositories;"
```

Possíveis explicações:

- Não existem repositórios registrados.
- Nenhum repositório está elegível no momento.
- Todos foram verificados recentemente.

## Documentação complementar

### Documentação do projeto

- [Configuração do D1](docs/d1-setup.md)
- [Configuração das verificações automáticas](docs/cron-setup.md)

Esses arquivos complementam as instruções principais. Caso alguma informação de interface esteja desatualizada, consulte também o código da versão utilizada.

### Documentação oficial

- [Next.js](https://nextjs.org/docs)
- [React](https://react.dev/)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Cloudflare D1](https://developers.cloudflare.com/d1/)
- [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)
- [OpenNext for Cloudflare](https://opennext.js.org/cloudflare)
- [GitHub REST API](https://docs.github.com/en/rest)
- [GitHub Dependabot](https://docs.github.com/en/code-security/dependabot)
- [GitHub Dependency Graph](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/about-the-dependency-graph)
- [npm audit](https://docs.npmjs.com/cli/commands/npm-audit)

---

## Considerações finais

O SiteCare centraliza informações de manutenção e segurança de repositórios GitHub em uma aplicação privada, com verificações manuais e automáticas.

A arquitetura atual utiliza Next.js, Cloudflare Workers e D1, permitindo operar sem um servidor tradicional dedicado.

O projeto deve ser tratado como uma ferramenta de apoio à manutenção e à tomada de decisão, não como garantia de segurança dos repositórios analisados.

Antes de disponibilizá-lo a outras pessoas ou organizações, revise o modelo de autenticação, as permissões do GitHub, a proteção dos endpoints e a política de acesso aos dados.