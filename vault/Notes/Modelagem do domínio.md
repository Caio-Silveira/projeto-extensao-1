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

## Enums (aprovados)

| Enum | Valores |
|---|---|
| MembershipRole | ADMIN, PROFESSIONAL |
| CustomerStatus | ACTIVE, BLOCKED |
| ConfirmationMode | AUTOMATIC, MANUAL |
| AppointmentStatus | PENDING, CONFIRMED, CANCELLED, COMPLETED, NO_SHOW |
| AppointmentAction | CREATED, CONFIRMED, CANCELLED, RESCHEDULED, COMPLETED, NO_SHOW |
| ActorType | CUSTOMER, INTERNAL, SYSTEM |
| DayOfWeek | MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY, SUNDAY |

## Relacionamentos e cardinalidades

[[Excalidraw/DER do MVP.excalidraw|DER do MVP]]

1:N indica zero ou mais dependentes, cada um com um pai obrigatório, salvo indicação explícita.

| Origem | Destino | Cardinalidade |
|---|---|---|
| User | Session | 1:N |
| User | Customer | 1:N |
| User | SalonMembership | 1:0..1 |
| Salon | SalonSettings | 1:1 |
| Salon | SalonMembership | 1:N |
| Salon | Customer | 1:N |
| Salon | Service | 1:N |
| Salon | Appointment | 1:N |
| SalonMembership | Professional | 1:0..1 |
| Professional | ProfessionalService | 1:N |
| Service | ProfessionalService | 1:N |
| Professional | WorkingHours | 1:N |
| Professional | ScheduleBlock | 1:N |
| Professional | Appointment | 1:N |
| Professional | SlotHold | 1:N |
| Customer | Appointment | 1:N |
| Service | Appointment | 1:N |
| Service | SlotHold | 1:N |
| Appointment | AppointmentHistory | 1:N |
| User | ScheduleBlock | 1:N |
| User | AppointmentHistory | 0..1:N |

### Restrições estruturais

- Customer: UNIQUE(userId, salonId).
- SalonMembership: UNIQUE(userId) no MVP.
- Professional: UNIQUE(membershipId).
- ProfessionalService: PK(professionalId, serviceId).
- SalonSettings: PK(salonId).
- User: UNIQUE(email).
- Salon: UNIQUE(slug).
- Agendamentos e associações devem respeitar o isolamento entre salões.
- Proposta de concorrência: transação com bloqueio do profissional, verificação de sobreposição e escrita atômica; todas as alterações de disponibilidade devem seguir o mesmo protocolo. SlotHold não precisa de enum.

## Pendências

- Concluído: Definir entidades e atributos (14 estruturas).
- Concluído: Definir enums e seus valores.
- Concluído: Definir relacionamentos e cardinalidades.
- Concluído: Construir DER.
- Concluído: Revisar DER visualmente.

Implementação e próximos passos: [[Implementação do banco de dados]].
- Definir agregados, Value Objects e limites de contexto conforme necessidade do MVP.
- Detalhar comportamentos, regras e permissões.

Tipos de histórico JSON propostos para consolidação; nulabilidade dos campos de histórico a definir na modelagem física.
