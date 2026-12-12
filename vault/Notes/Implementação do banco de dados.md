# Implementação do banco de dados

Base: [[Modelagem do domínio]] e [[Infraestrutura técnica]].

## Organização

- `app/api/src/db/enums.ts`: enums PostgreSQL com pgEnum.
- `app/api/src/db/schema.ts`: tabelas, chaves e restrições conforme o DER.
- `app/api/drizzle.config.ts`: configuração existente das migrations.

## Validação

Em `app/api`: `npm run check`, `npx drizzle-kit generate` e, após revisar o SQL gerado, `npx drizzle-kit migrate`. Validar tabelas, restrições e conexão.
