# Ativar D1 no SiteCare

O código do histórico já está preparado, mas o banco D1 é um recurso da **sua conta Cloudflare**. Ele precisa ser criado e seu identificador real deve ser associado ao Worker. **Não substitua o ID por um valor inventado.**

## 1. Criar o banco

No terminal, dentro do projeto (com Wrangler autenticado):

```powershell
npx wrangler login
npx wrangler d1 create sitecare-db
```

O comando devolve um `database_id` (UUID). Copie esse valor.

## 2. Adicionar o binding ao wrangler.jsonc

No nível principal do objeto (ao lado de `assets`), adicione:

```json
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "sitecare-db",
    "database_id": "COLE_AQUI_O_ID_REAL_RETORNADO"
  }
]
```

Para manter o JSONC válido, adicione a vírgula de separação necessária. O nome `DB` precisa permanecer igual, pois o código utiliza `env.DB`. Não use um banco de outro projeto.

## 3. Aplicar as migrações

```powershell
npx wrangler d1 migrations apply sitecare-db --local
npx wrangler d1 migrations apply sitecare-db --remote
npx wrangler types --env-interface CloudflareEnv env.d.ts
```

**Atenção:** `--local` cria tabelas no armazenamento de desenvolvimento do Wrangler, enquanto `--remote` cria as tabelas do D1 real na Cloudflare. O build de produção não executa migrações automaticamente.

## 4. Testar em desenvolvimento

```powershell
npm run dev
```

No dashboard, atualize as inspeções e expanda um repositório. A seção **Histórico de segurança** mostra as verificações armazenadas. Quando não houver D1 vinculado, informa que está não configurado, mas o dashboard continua consultando o GitHub.

## 5. Publicação

No Worker do SiteCare, use o mesmo binding `DB` e o mesmo D1. Deploy:

```powershell
npm run deploy
```

Apenas execute o deploy após conferir as permissões e os secrets existentes. O D1 não substitui `GITHUB_TOKEN`, `SITECARE_ADMIN_PASSWORD` ou `SITECARE_SESSION_SECRET`.

## Modelo de dados

A migração `migrations/0001_repository_checks.sql` registra cada verificação por repositório com:
- Data da consulta, estado e HTTP status da segurança
- Total de alertas, severidades e indicador de contagem parcial
- Score (NULL quando GitHub não fornece alertas)
- Estado do último build, horário do commit e quantidade de erros

O endpoint autenticado `GET /api/github/history?repository=owner/repo` devolve até 30 verificações recentes. Nenhum token ou senha é armazenado no D1.

**Limites desta fase:** só registra verificações solicitadas pelo usuário; ainda não há Cron Trigger, retenção programada nem sincronização contínua. O endpoint não disponibiliza publicamente os históricos, pois exige a sessão privada do SiteCare.
