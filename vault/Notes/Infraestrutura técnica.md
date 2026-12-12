# Infraestrutura técnica

Repositório único: `app/web` (Next.js, TypeScript, Tailwind), `app/api` (Fastify, TypeScript, ESM), `vault` (PDCA). npm e Biome compartilhado.

PostgreSQL 18 via Docker Compose, porta local 5432, Drizzle ORM com `pg` e `dotenv`. API na porta 3333; front na 3000. CORS permite as origens locais `http://localhost:3000` e `http://127.0.0.1:3000`. Variáveis de ambiente privadas não devem ser versionadas; exemplos devem usar valores fictícios quando houver credenciais.

Validações: `/health` e `/db-health` (SELECT 1) retornaram sucesso; CORS confirmado por cabeçalho HTTP; Biome sem avisos. Comunicação pelo navegador validada pelo usuário via `checkHealth` em `lib/api.ts`. Schemas e migrações ainda pendentes.

Histórico: [[2026-12-11]] · [[2026-12-12]]

## Organização do front-end

Convenção aprovada: App Router sem `src`, organização por responsabilidade. `app/` para rotas e layouts; `lib/` para funções compartilhadas e integrações; `components/`, `hooks/` e `types/` quando necessários. Alias `@/` aponta para a raiz de `web`.
