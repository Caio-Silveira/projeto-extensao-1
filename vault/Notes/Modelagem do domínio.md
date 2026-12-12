# Modelagem do domínio

DDD pragmático: entidades antes da divisão em Bounded Contexts. Base: [[Regras de negócio]].

| Conceito | Atributos iniciais |
|---|---|
| User | id, name, displayName (opcional), email, passwordHash, active |
| Salon | id; demais atributos pendentes |
| SalonMembership | id, userId, salonId, role; permissões adicionais |
| Professional | id, membershipId, description, active |
| WorkingHours | id, professionalId, dayOfWeek, startTime, endTime |
| ScheduleBlock | id, professionalId, startAt, endAt, reason (opcional), createdBy |
| Service | id, salonId, name, description, price (centavos), durationMinutes, active |
| ProfessionalService | professionalId, serviceId |
| Customer | id, salonId, userId obrigatório, createdAt |
| Appointment | id, salonId, customerId, professionalId, serviceId, startAt, endAt, price, status, createdAt, updatedAt |
| SlotHold | id, professionalId, serviceId, startAt, endAt, expiresAt, tokenHash |
| AppointmentHistory | id, appointmentId, action, actorType, userId (quando aplicável), previousData, newData, createdAt |

## Relações e decisões

- User global, sem salonId; pode atuar como cliente e possuir vínculo interno. Um vínculo interno por usuário no MVP; vários administradores por salão.
- Customer vincula User ao salão; identidade não duplicada. Campos de contato a consolidar.
- Professional vinculado a SalonMembership; administrador também pode atender.
- Agenda é projeção de WorkingHours, ScheduleBlock, Appointment e SlotHold.
- Jornada recorrente admite vários períodos por dia; bloqueios pontuais em UTC, motivo privado, sem conflito com reservas válidas.
- SlotHold anterior à autenticação; removido na mesma transação da conversão.
- AppointmentHistory imutável nas operações normais.
- AppointmentAccess descartada: acesso do cliente pela conta global.

## Pendências

Atributos de Salon, contato e autenticação do cliente, agregados, Value Objects, limites de contexto e DER.
