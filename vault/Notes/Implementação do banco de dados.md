# Implementação do banco de dados

Base: [[Modelagem do domínio]] e [[Infraestrutura técnica]].

## Organização

- `app/api/src/db/enums.ts`: enums PostgreSQL com pgEnum.
- `app/api/src/db/schema.ts`: tabelas, chaves e restrições conforme o DER.
- `app/api/drizzle.config.ts`: configuração existente das migrations.

## Validação

Em `app/api`: `npm run check`, `npx drizzle-kit generate` e, após revisar o SQL gerado, `npx drizzle-kit migrate`. Validar tabelas, restrições e conexão.

## Resultado da implementação inicial

Migration `0000_initial.sql` aplicada ao PostgreSQL local. Validação: 14 tabelas públicas e 1 migration registrada; 7 enums, 21 FKs, 9 CHECK constraints e 14 índices explícitos no SQL revisado. Biome e TypeScript sem erros. Testes de regras de negócio e concorrência permanecem pendentes.
