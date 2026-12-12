# Arquitetura do backend

Monólito modular em Fastify, com DDD pragmático.

## Organização

- src/db: PostgreSQL e Drizzle.
- src/modules: auth, users, salons, customers, professionals, services, scheduling.
- src/shared: recursos compartilhados.
- src/server.ts: inicialização.

Camadas por módulo, criadas conforme necessidade: presentation (HTTP), application (casos de uso), domain (regras), infrastructure (repositórios e integrações).

Scheduling reúne agendamentos, reservas temporárias, horários, bloqueios e histórico.

## Implementação

Ordem inicial: autenticação e sessões; salões; profissionais e serviços; disponibilidade; agendamentos; histórico.

[[Modelagem do domínio]] · [[Regras de negócio]]

## Autenticação

Sessões com tokens opacos gerados por node:crypto; armazenar somente o hash do token no banco. Cookie HttpOnly, Secure em produção e SameSite. Senhas protegidas com Argon2id.

Dependências aprovadas: @fastify/cookie (plugin oficial para cookies) e argon2 (hashing de senhas). Alternativas avaliadas: manipulação manual de cookies, scrypt nativo e bcrypt. Novas dependências exigem justificativa e aprovação prévia.
