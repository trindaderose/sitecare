# Verificações automáticas (Cloudflare Cron Triggers)

O SiteCare agora guarda os repositórios monitorados no D1, além da seleção local do navegador. A seleção é sincronizada após login e sempre que você marca/desmarca um repositório. O Cron usa esses registros sem depender de um navegador aberto.

## Configuração

- `wrangler.jsonc`: o binding `DB` usa o D1 `sitecare-db` já criado. O valor de `database_id` veio da configuração compartilhada pelo proprietário do projeto.
- `triggers.crons = ["0 * * * *"]`: disparo a cada hora, em UTC.
- `custom-worker.ts`: reutiliza o handler `fetch` gerado pelo OpenNext e adiciona `scheduled`.
- `migrations/0002_monitored_repositories.sql`: cria a tabela de seleção persistente.
- Cada disparo processa até **3 repositórios vencidos**; cada um é elegível novamente em 24 horas. O agendamento pode precisar de vários ciclos para cobrir 100 repositórios.
- Os resultados são armazenados em `repository_checks`, alimentando o gráfico de vulnerabilidades existente.
- **Sem envio de alertas ou e-mails nesta etapa.** A execução é somente para coleta e histórico.

## Antes do deploy

Na máquina de desenvolvimento:
```powershell
npx wrangler d1 migrations apply sitecare-db --local
npx wrangler d1 migrations apply sitecare-db --remote
npx wrangler types --env-interface CloudflareEnv env.d.ts
npm run check
npm run preview
```

O Worker precisa ter `GITHUB_TOKEN` configurado como Secret (além das credenciais já exigidas para a aplicação):
```powershell
npx wrangler secret put GITHUB_TOKEN
```
Não insira o valor do token no GitHub, no `wrangler.jsonc` ou em variáveis `NEXT_PUBLIC_`.

**O Cron não roda automaticamente com `npm run dev`.** Para testar um disparo agendado num Worker local após compilar com OpenNext, utilize `wrangler dev --test-scheduled` e a URL `/cdn-cgi/handler/scheduled` ou `/cdn-cgi/local/scheduled`, dependendo da versão do Wrangler. Consulte a documentação Cloudflare Cron Triggers.

Depois de validar, publique:
```powershell
npm run deploy
```

Os Cron Triggers são habilitados na Cloudflare depois do deploy e podem levar alguns minutos para propagar. Verifique Workers & Pages → SiteCare → Triggers e os logs do Worker.

## Primeiro uso

1. Entre no SiteCare e selecione os repositórios que devem ser acompanhados.
2. Clique em Atualizar uma vez. Essa ação realiza uma verificação imediata; os próximos snapshots serão registrados pelo Cron.
3. Para inspecionar quais repositórios estão persistidos no D1 local:
```powershell
npx wrangler d1 execute sitecare-db --local --command "SELECT repository, default_branch, next_check_at, last_checked_at FROM monitored_repositories ORDER BY repository;"
```
4. Acompanhe o gráfico de cada repositório. O histórico não é atualizado no navegador até que ele faça uma nova leitura.

## Segurança e limites

- Nenhum endpoint público pode executar a rotina Cron: o único disparo é o evento `scheduled` do Worker.
- O endpoint de seleção exige sessão e validação de origem, e só aceita repositórios disponíveis ao token do SiteCare.
- O Cron usa a Secret `GITHUB_TOKEN` diretamente no servidor.
- Cada execução é limitada a 3 repositórios; alterações no Cron podem resultar em custos e limites de API.
- Esta fase não implementa filas distribuídas ou locks para execuções simultâneas. O cron horário reduz sobreposição, mas uma evolução futura deve adotar leases atômicos no D1 para garantias de execução única.
