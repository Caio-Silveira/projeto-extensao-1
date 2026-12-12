# Modelagem do domínio

DDD pragmático: entidades antes da divisão em Bounded Contexts. Base: [[Regras de negócio]].

## Entidades e estruturas (aprovadas)

Convenções: identificadores e referências em UUID; instantes em UTC (PostgreSQL timestamptz); valores monetários em centavos (Integer); horários recorrentes em Time local.

| Conceito | Atributos e tipos |
|---|---|
| User | id: UUID, name: String, displayName: String (opcional), email: String, phone: String, passwordHash: String, active: Boolean |
| Session | id: UUID, userId: UUID, tokenHash: String, expiresAt: Timestamp, createdAt: Timestamp |
| Salon | id: UUID, name: String, slug: String, description: String, phone: String, address: String, timezone: String (IANA), active: Boolean, createdAt: Timestamp |
| SalonSettings | salonId: UUID, confirmationMode: Enum, cancellationNoticeMinutes: Integer, slotIntervalMinutes: Integer |
| SalonMembership | id: UUID, userId: UUID, salonId: UUID, role: Enum, active: Boolean, createdAt: Timestamp, updatedAt: Timestamp |
| Customer | id: UUID, userId: UUID, salonId: UUID, status: Enum, createdAt: Timestamp, updatedAt: Timestamp |
| Professional | id: UUID, membershipId: UUID, description: String, active: Boolean, createdAt: Timestamp, updatedAt: Timestamp |
| Service | id: UUID, salonId: UUID, name: String, description: String, price: Integer, durationMinutes: Integer, active: Boolean, createdAt: Timestamp, updatedAt: Timestamp |
| ProfessionalService | professionalId: UUID, serviceId: UUID (chave primária composta) |
| WorkingHours | id: UUID, professionalId: UUID, dayOfWeek: Enum, startTime: Time, endTime: Time |
| ScheduleBlock | id: UUID, professionalId: UUID, startAt: Timestamp, endAt: Timestamp, reason: String (opcional), createdBy: UUID (User), createdAt: Timestamp |
| Appointment | id: UUID, salonId: UUID, customerId: UUID, professionalId: UUID, serviceId: UUID, startAt: Timestamp, endAt: Timestamp, price: Integer, status: Enum, createdAt: Timestamp, updatedAt: Timestamp |
| SlotHold | id: UUID, professionalId: UUID, serviceId: UUID, startAt: Timestamp, endAt: Timestamp, expiresAt: Timestamp, tokenHash: String |
| AppointmentHistory | id: UUID, appointmentId: UUID, action: Enum, actorType: Enum, userId: UUID (quando aplicável), previousData: JSON, newData: JSON, createdAt: Timestamp |

## Relações e decisões

- User global, sem salonId; pode atuar como cliente e possuir vínculo interno. Um vínculo interno por usuário no MVP; vários administradores por salão.
- Customer vincula User ao salão; identidade não duplicada. Dados pessoais globais em User; status específico do salão em Customer. Indicadores de atendimento derivados dos agendamentos.
- SalonSettings separa configurações operacionais dos dados do estabelecimento, sem exigir entidade de domínio independente.
- Session mantém autenticação global.
- Professional vinculado a SalonMembership; administrador também pode atender.
- Agenda é projeção de WorkingHours, ScheduleBlock, Appointment e SlotHold.
- Jornada recorrente admite vários períodos por dia, em horário local do salão (timezone IANA), convertido para UTC no cálculo da disponibilidade; bloqueios pontuais em UTC, motivo privado, sem conflito com reservas válidas.
- SlotHold anterior à autenticação; removido na mesma transação da conversão.
- AppointmentHistory imutável nas operações normais.
- AppointmentAccess descartada: acesso do cliente pela conta global.

## Pendências

- [x] Definir entidades e atributos (14 estruturas).
- [ ] Definir enums e seus valores.
- [ ] Definir relacionamentos e cardinalidades.
- [ ] Construir DER.
- [ ] Definir agregados, Value Objects e limites de contexto conforme necessidade do MVP.
- [ ] Detalhar comportamentos, regras e permissões.

Tipos de histórico JSON propostos para consolidação; nulabilidade dos campos de histórico a definir na modelagem física.
