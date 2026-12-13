# Regras de negócio

Base: [[Definição do produto]].

| ID | Regra |
|---|---|
| RN01 | Um cliente, serviço, profissional e período por agendamento. |
| RN02 | Escolha de profissional específico ou qualquer habilitado e disponível; atribuição automática no segundo caso. |
| RN03 | Confirmação automática (padrão) ou manual, configurável por salão. |
| RN04 | Antecedência mínima de cancelamento pelo cliente configurável; administrador isento. |
| RN05 | Seleção do horário gera reserva temporária exclusiva de 5 min, sem renovação automática; expiração libera o período; conversão em agendamento atômica, sem sobreposição. |
| RN06 | Disponibilidade calculada pela jornada, intervalos, bloqueios, duração, reservas temporárias válidas e agendamentos pendentes/confirmados. Inícios em intervalos configuráveis de 15, 30 ou 60 min. |
| RN07 | Conta global obrigatória na finalização; seleção de serviço, profissional e horário antes da autenticação. Cliente autenticado consulta, cancela e reagenda suas próprias reservas conforme regras do salão. |
| RN08 | Administrador gerencia o próprio salão; profissional consulta e conclui próprios atendimentos. Permissões adicionais individuais: bloquear, criar, reagendar e cancelar. Isolamento entre salões. |
| RN09 | Reagendamento respeita antecedência de cancelamento; preservar horário original até garantir o novo. |
| RN10 | Serviço tem nome, descrição, preço e duração padronizados pelo salão; relação muitos-para-muitos com profissionais. Preservar preço/duração históricos; desativação impede novas reservas. |
| RN11 | Profissional pertence a um salão no MVP; administrador define serviços, jornada e permissões. Alterações de jornada não cancelam reservas automaticamente. Desativação preserva histórico e exige resolver reservas futuras por transferência ou cancelamento. |
| RN12 | Administrador ou profissional responsável conclui atendimento após início; registrar ausência, autor e horário da alteração; preservar histórico. |

[[Excalidraw/Reserva temporária e confirmação.excalidraw|Fluxograma de RN05 e RN06]]

## Ciclo de vida

[[Excalidraw/Ciclo de vida do agendamento.excalidraw|Fluxograma]]

Pendente → Confirmado → Concluído ou Não compareceu. Pendente/Confirmado podem ser cancelados. Confirmação automática inicia em Confirmado. Reserva temporária é conceito separado.

## Convite de profissionais
O administrador gera um link de uso único, válido por 24 horas. O profissional autentica-se ou cria uma conta global e aceita o convite antes de integrar o salão. O compartilhamento do link é manual, sem integração externa.

## Bloqueios de agenda
O administrador não pode bloquear períodos com agendamentos pendentes ou confirmados sobrepostos. Deve resolver esses agendamentos antes do bloqueio.

## Permissões no MVP
Administrador gerencia o salão; profissional consulta a própria agenda e registra conclusão ou não comparecimento; cliente gerencia seus próprios agendamentos. Permissões adicionais ficam fora do MVP. Esta delimitação prevalece sobre propostas anteriores de permissões individuais.
