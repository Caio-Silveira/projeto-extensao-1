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
