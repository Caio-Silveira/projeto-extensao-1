# Validação do backend

## REST Client — 2026-12-14

Salão fictício, ambiente local. Códigos confirmados pelo usuário:

| Teste | HTTP |
|---|---:|
| Disponibilidade | 200 |
| Reserva temporária | 201 |
| Reserva duplicada | 409 |
| Cadastro cliente | 201 |
| Login cliente | 200 |
| Criar agendamento | 201 |
| Meus agendamentos | 200 |
| Novo horário | 201 |
| Reagendar | 200 |
| Login administrador | 200 |
| Bloquear horário ocupado | 409 |
| Cancelar | 200 |
| Bloquear horário liberado | 201 |
| Reservar horário bloqueado | 409 |

## Conferência no PostgreSQL

Agendamento final CANCELLED, 15/12/2026 das 14h às 15h UTC, preço 5000 (R$ 50,00). Bloqueio persistido no mesmo intervalo. Não foram capturados todos os corpos HTTP nem comparado o preço anterior ao reagendamento.

## Qualidade e pendências

Biome em src e TypeScript aprovados; health e db-health OK. Check global apresenta formatação em três JSON gerados pelo Drizzle. Revisar isolamento, permissões e segurança conforme tarefas anteriores. Frontend depende de aprovação do usuário.
