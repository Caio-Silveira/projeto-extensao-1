# Mapeamento técnico do backend

## Tasks

- `WSTG-v42-INFO-06` — Inventário local concluído; produção pendente.
- `WSTG-v42-INFO-07` — Mapeamento local concluído.
- `WSTG-v42-INFO-10` — Mapa local concluído; produção pendente.

## Issues

Nenhum problema confirmado por teste nesta etapa.

## Evidence

### WSTG-INFO-10 — Arquitetura

API REST Fastify/TypeScript, porta 3333, CORS com credenciais para localhost:3000 e 127.0.0.1:3000. Cookie de sessão. PostgreSQL via Drizzle/pg; DATABASE_URL por ambiente (valor não coletado). Cinco módulos: auth, salons, services, professionals, scheduling. Entrada HTTP → presentation/routes → application/service → infrastructure/repository → banco. Evidências: app/api/src/server.ts, db/index.ts, package.json. Frontend e implantação fora desta etapa.

### WSTG-INFO-06 — Pontos de entrada

Permissões abaixo são controles observados no código, não resultados de testes. S = sessão; A = administrador do salão; P = público. Parâmetros opcionais com ?.

| Método e rota | Entrada | Acesso observado |
|---|---|---|
| GET /health | — | P |
| GET /db-health | — | P |
| POST /auth/register | name,email,phone,password | P |
| POST /auth/login | email,password | P |
| GET /auth/me | cookie | S |
| POST /auth/logout | cookie opcional | P |
| POST /salons/ | name,slug,description,phone,address,timezone | S sem vínculo |
| GET /salons/me | cookie | S com vínculo |
| PATCH /salons/settings | confirmationMode?,cancellationNoticeMinutes?,slotIntervalMinutes? | A |
| GET /salons/:slug | slug | P |
| POST /services/ | name,description,price,durationMinutes | A |
| GET /services/ | cookie | A |
| GET /services/public/:slug | slug | P |
| PATCH /services/:id | id; name?,description?,price?,durationMinutes?,active? | A |
| POST /professionals/invitations | description | A |
| POST /professionals/invitations/accept | token | S |
| GET /professionals/public/:slug | slug,serviceId? | P |
| GET /professionals/ | cookie | A |
| POST /professionals/:id/services | id,serviceId | A |
| PUT /professionals/:id/working-hours | id; lista dayOfWeek,startTime,endTime | A |
| POST /scheduling/holds | salonSlug,serviceId,date,startAt,professionalId? | P |
| POST /scheduling/appointments | token | S |
| POST /scheduling/appointments/:id/reschedule | id,token | S; propriedade a verificar |
| POST /scheduling/blocks | professionalId,startAt,endAt,reason? | A |
| GET /scheduling/appointments/me | cookie | S; próprios |
| GET /scheduling/agenda | cookie | S; filtro por vínculo e profissional |
| PATCH /scheduling/appointments/:id/status | id,action | S; papel/propriedade e transição |
| GET /scheduling/availability | salonSlug,serviceId,date,professionalId? | P |

Evidência: src/server.ts e src/modules/*/presentation/*.routes.ts; serviços application e scheduling.repository.ts. 28 rotas explícitas; métodos implícitos do framework e respostas reais ainda não inventariados.

### Dados relevantes para isolamento

15 tabelas declaradas em src/db/schema.ts: users, sessions, salons, salon_settings, salon_memberships, customers, professionals, services, professional_services, working_hours, schedule_blocks, appointments, slot_holds, appointment_history, professional_invitations.

- users → sessions; users → salon_memberships → salons; professionals → membership; customers → users e salons (par único).
- services → salons; professional_services liga profissionais e serviços; horários e bloqueios → profissionais.
- appointments liga salão, cliente, profissional e serviço; histórico → appointment; holds → profissional e serviço; convites → salão e usuários.
- UUIDs, chaves estrangeiras, unicidade, índices e checks de preço/período observados no schema. Isolamento efetivo entre salões ainda precisa ser testado; não inferir proteção apenas das FKs.
- Dados sensíveis: nome, email, telefone, hash de senha, hashes de sessão/convite/hold, agenda e histórico.

### WSTG-INFO-07 — Fluxos

- Cadastro/login → normalização de email → Argon2id → sessão aleatória de 32 bytes, SHA-256 no banco, validade de sete dias → cookie HttpOnly, SameSite=Lax, Secure em produção. Autenticação consulta sessão e expiração; logout remove sessão.
- Salão → vínculo administrativo e configurações; serviços e profissionais usam vínculo para delimitar salão. Convite aleatório com hash e validade de 24h; aceitação autenticada.
- Disponibilidade pública → hold temporário → confirmação autenticada; reagendamento usa token de hold e ID do agendamento. Repositório usa transações e locks; agenda filtra vínculo/propriedade; mudanças de status registram histórico.
- Bloqueio administrativo → validação de profissional/salão → transação e verificação de conflitos.

### WSTG-INFO-06 — Execução local

28 rotas consultadas sem sessão, com corpo vazio nas mutações e parâmetros de caminho de teste. Resultado: 5 × 200, 1 × 204, 6 × 401, 16 × 400; nenhum 5xx. GET /health e /db-health: 200. GET /auth/me, /salons/me, /services/, /professionals/, /scheduling/appointments/me e /scheduling/agenda: 401. Logout: 204. Respostas de erro JSON; mensagens de autenticação variam. Cabeçalhos observados em health e auth/me: Vary: Origin, Access-Control-Allow-Credentials: true, Content-Type JSON.

Limite: 400 demonstra rejeição da entrada vazia, não autorização. Ainda faltam entradas válidas sem sessão, sessão autenticada, cookies e métodos implícitos. Task permanece em andamento.

### WSTG-INFO-06 — Segunda rodada

Sem sessão, nove operações com entradas aceitas pela validação retornaram 401: criação de bloqueio, alteração de status, vínculo profissional-serviço, edição de serviço, configurações do salão, criação e aceitação de convite, confirmação e reagendamento. HEAD /health: 200; OPTIONS /health: 204 com origem local autorizada e sem cabeçalho de permissão para origem externa; TRACE /health: 404. Não constitui validação completa de CORS ou autorização.

Testes autenticados e atributos reais dos cookies ainda pendentes; execução automatizada não autorizada pela ferramenta.

### WSTG-INFO-06 — Sessão cliente (REST Client)

Login realizado; HttpOnly e SameSite=Lax confirmados pelo operador. C1 auth/me 200; C2 salons/me 404; C3 services 403; C4 professionals 403; C5 appointments/me 200; C6 agenda 200; C7 logout 204; C8 auth/me após logout 401. C6 exige inspeção do corpo para confirmar escopo dos dados. Logout sem cookie não comprova invalidação do token antigo. Resultados relatados pelo operador.

### WSTG-INFO-06 — Sessão administrador (REST Client)

A0 login e A1–A6 (auth/me, salons/me, services, professionals, appointments/me, agenda): 200. A7 logout: 204. A8 auth/me após logout: 401. Resultados relatados pelo operador; corpo das respostas e atributos do cookie administrativo não conferidos.

### WSTG-INFO-06 — Escopo da agenda do cliente

B0 login 200; B1 agenda sem registros visíveis (status não informado nesta rodada); B2 agendamentos próprios exibiu um registro do cliente fictício Cliente Teste Final, com IDs, período, preço, status e metadados; B3 logout 204. Evidência relatada pelo operador. Não comprova isolamento entre clientes ou salões sem massa de teste comparativa.

### Cobertura parcial do inventário INFO-06

Inventário local de 28 rotas explícitas, entradas estáticas e amostras de respostas, autenticação, cabeçalhos e métodos implícitos registrado. Conclusão limitada ao levantamento local, não à conformidade de segurança. Reutilização de sessão após logout, isolamento entre clientes/salões, cobertura completa de parâmetros e métodos implícitos e infraestrutura de produção devem ser verificadas antes de avançar, exceto infraestrutura de produção ainda indisponível.

### WSTG-INFO-06 — Invalidação de sessão

Conta fictícia: S1 sessão ativa 200; S2 logout 204; S3 reutilização explícita do cookie original 401. Resultado relatado pelo operador; token não coletado. Evidência favorável à invalidação da sessão testada. Isolamento e cobertura de entradas continuam pendentes.

### WSTG-INFO-06 — Isolamento entre clientes (início)

Segundo cliente fictício cadastrado (201), identidade consultada (200), agendamentos próprios (200) sem registros; agenda sem registros visíveis. Disponibilidade retornou horários, incluindo 12:00–13:00. Resultados relatados pelo operador.

Cliente B: hold 201, confirmação 201, agendamentos próprios 200 contendo exclusivamente Cliente Isolamento B, agenda 200 sem registros. Evidência relatada pelo operador.

Cliente A: K0 logout 204, K2 identidade 200, K3 exibiu somente Cliente Teste Final (cancelado), K4 agenda vazia, K5 logout 204. K1 e códigos K3/K4 não informados explicitamente. Leitura própria isolada nas duas contas testadas; alteração de objetos alheios e isolamento entre salões ainda não verificados.


### WSTG-INFO-06 — Cancelamento indevido e isolamento entre salões

Cliente A tentou cancelar agendamento do cliente B (L2: 404); L3: 204; L4 e L5: 200. Operador confirmou que o agendamento B permaneceu confirmado.

Salões fictícios: M0: 204; M1–M3: 201; M4 exibiu somente Serviço Auditoria A; M5: 204; M6–M9 relatados como bem-sucedidos, sem códigos individuais; operador confirmou que M9 exibiu exclusivamente o serviço do próprio salão B. M10: 404 ao tentar alterar serviço A com sessão B; M13 confirmou preço original 1000; M14: 204. Evidências relatadas pelo operador.

Revisão: os cenários de invalidação e alteração indevida testados passaram. Permanecem pendentes cobertura completa de parâmetros e métodos implícitos conforme inventário anterior. Infraestrutura de produção indisponível. INFO-06 permanece em andamento; não equivale a auditoria completa de autorização.


### WSTG-INFO-06 — Revisão final do inventário local

Revisão estática das 28 rotas explícitas (12 GET) e parâmetros declarados. Fastify instalado confirma exposeHeadRoutes=true e geração HEAD para GET em instância isolada; 12 HEAD correspondentes previstos. Plugin CORS registra OPTIONS *; preflight já observado em /health. Total inventariado: 28 explícitas, 12 HEAD geradas e uma rota OPTIONS curinga. Não foram exercitadas individualmente todas as combinações de parâmetros e HEAD; transferir validação aprofundada para testes específicos. CORS usa métodos padrão GET,HEAD,POST: revisar compatibilidade de PATCH/PUT com frontend cross-origin. Produção e TLS não avaliados. Encerramento limitado ao objetivo de identificação dos pontos de entrada locais, não certificação de segurança.


### WSTG-INFO-06 — Correção CORS

INFO-06 reaberta: N1 e N2 retornaram 204, mas CORS anunciava apenas GET, HEAD e POST. PATCH e PUT ausentes; Content-Type permitido. Ajustado src/server.ts para explicitar GET, HEAD, POST, PATCH, PUT e OPTIONS, preservando origens e credenciais. Reteste pendente.

CORS validado: N1/N2 retornaram 204 com GET, HEAD, POST, PATCH, PUT e OPTIONS após ajuste. N3 retornou 204 sem Access-Control-Allow-Origin para origem não autorizada; Vary: Origin, Access-Control-Request-Headers não concede acesso.


### WSTG-INFO-06 — Métodos HEAD

HEAD O1–O12: operador relatou 200 em O1–O4, O6, O9–O11; 404 em O5, O7 e O8; 400 em O12. Todas as respostas sem corpo. Estado de autenticação durante a bateria não confirmado; resultados de rotas protegidas ainda inconclusivos quanto à autorização.

O13 GET /auth/me: operador relatou resposta OK com user ID, indicando sessão autenticada no momento do diagnóstico. Isso não prova isoladamente que a mesma sessão estava ativa durante O1–O12; confirmar continuidade do cookie/sessão para interpretar os 200 em rotas protegidas.

Próximo teste pendente: HEAD /salons/me sem cookie, para confirmar resposta 401 e ausência de corpo quando não há sessão. A bateria O1–O12 segue parcialmente validada; autenticação durante a execução foi inferida, não confirmada.

O14 inicial retornou 200; isso indica que a requisição ainda chegou autenticada (cookie persistido pelo REST Client é uma hipótese provável), portanto não valida o cenário sem sessão. Repetir O14 com @no-cookie-jar para impedir envio automático de cookies.

O14 HEAD /salons/me com @no-cookie-jar retornou 401, confirmando rejeição da rota protegida sem cookie. O primeiro O14 sem essa diretiva retornou 200 por provável reutilização automática de sessão. Autorização HEAD sem sessão validada.

Próxima bateria preparada: P1 serviceId inválido em query de profissionais públicos; P2 parâmetros obrigatórios ausentes em availability; P3 formato de date inválido. Requisições somente GET e sem mutação esperada; validar respostas 400.


### WSTG-INFO-06 — Validação de query

P1–P3 executados: P1 serviceId inválido retornou 400; P2 query obrigatória ausente retornou 400; P3 date inválida retornou 400. Validações de query confirmadas sem mutação.


### WSTG-INFO-06 — Validação de parâmetros de rota

P4 PATCH /services/:id com UUID inválido retornou 400; P5 PUT /professionals/:id/working-hours com UUID inválido retornou 400 e mensagem “Dados inválidos.”. Validação de parâmetros de rota confirmada antes da execução do handler.


### WSTG-INFO-06 — Validação de corpo

P6 PATCH /services/:id com corpo vazio retornou 400 (“Dados inválidos.”); P7 PUT /professionals/:id/working-hours com horário 25:90 retornou 400 (“Dados inválidos.”). Validação dos schemas de body confirmada; IDs válidos sintaticamente, mas inexistentes, foram usados para garantir rejeição na validação do corpo antes de qualquer mutação.


### WSTG-INFO-06 — Validação de corpo POST

P8 POST /professionals/invitations sem campo obrigatório retornou 400 (“Dados inválidos.”); P9 POST /professionals/invitations/accept com token fora do padrão de 64 caracteres hexadecimais retornou 400 (“Dados inválidos.”). Validação dos schemas de corpo POST confirmada; sem criação de convite.


### WSTG-INFO-06 — Propriedades adicionais no body

P10 token fora do padrão retornou 400. P11 POST /services/ com propriedade extra retornou 201, portanto não rejeitou a requisição. A inspeção mostrou schema com additionalProperties:false, mas Fastify foi inicializado sem configuração AJV explícita; o comportamento padrão remove propriedades adicionais antes da validação, o que explica o 201. A requisição provavelmente criou o serviço de teste “Teste” (price 1000, duration 30); confirmar e desativar esse registro antes de concluir. Decisão pendente: configurar AJV para removeAdditional:false e repetir P11 para exigir 400.


### WSTG-INFO-06 — Correção de propriedades adicionais

P12 confirmou a criação acidental do serviço “Teste” (preço 1000, duração 30 min, ativo). O usuário confirmou presença dos campos de auditoria e ID; ainda precisamos usar o id exato para desativá-lo. Ajustado Fastify AJV para removeAdditional:false, de modo que additionalProperties:false rejeite campos extras. Preparados P13 (PATCH active:false no serviço de teste) e P14 (repetição de POST com propriedade extra, esperado 400).

P14 repetido com propriedade extra retornou 400 após configuração AJV removeAdditional:false: rejeição de campo adicional confirmada. P13 retornou 400, mas o requests.http ainda contém o literal SERVICE_TEST_ID; não considerar desativação concluída até confirmar se o ID real foi substituído e verificar active:false.

Consulta somente leitura ao PostgreSQL identificou o serviço criado pelo P11: id 4c839a75-d405-47dd-86a8-dddbb4d1133c, name Teste, price 1000, duration 30, active=true. P13 havia sido executado sem substituir o placeholder, portanto o 400 não desativou o serviço. requests.http corrigido com o UUID real; executar P13 novamente e confirmar active=false.

P13 repetido com UUID correto retornou 200. Consulta read-only posterior ao PostgreSQL confirmou active=false para o serviço Teste (id 4c839a75-d405-47dd-86a8-dddbb4d1133c); preço 1000 e duração 30 min preservados. Registro de teste criado por P11 foi desativado com sucesso.


### WSTG-INFO-06 — Datas, UUIDs e enumerações de agendamento

P15 POST /scheduling/holds com data inválida retornou 400 (“Dados inválidos.”); P16 GET /scheduling/availability com professionalId em formato UUID inválido retornou 400; P17 PATCH /scheduling/appointments/:id/status com action fora do enum retornou 400. Validados os schemas de date, UUID opcional e enum de status, sem mutação.

P18: startAt fora do formato date-time retornou 400 — Dados inválidos, conforme esperado.

P19–P23 retornaram 400 conforme esperado: intervalo inválido, salão sem campos obrigatórios, preço negativo, bloqueio incompleto e token de reagendamento inválido.

P24–P28 retornaram 400: duração zero, nome curto, modo de confirmação inválido, antecedência negativa e dia da semana inválido.

### Encerramento do inventário local INFO-06

28 rotas explícitas, 12 HEAD e OPTIONS curinga inventariados. Entradas, métodos, autenticação, cookies e amostras de cabeçalhos/respostas registrados. CORS corrigido e retestado. P29–P32 não executados: transferidos para validação de entrada/testes funcionais. Revisar schemas que aceitam propriedades adicionais na etapa de validação de entrada; autorização, sessão e isolamento aprofundados nas categorias correspondentes. HTTPS e infraestrutura de produção pendentes por indisponibilidade do ambiente. Nenhuma requisição manual adicional exigida para o inventário local. Não equivale à conclusão da auditoria de segurança.

Próxima etapa INFO-07: mapear caminhos e fluxos, incluindo alternativas, falhas e concorrência; definir critérios de conclusão antes de executar testes.

### INFO-07 — Caminhos de execução (análise estática)

| Fluxo | Caminho principal | Alternativas e decisões |
|---|---|---|
| Cadastro/login/sessão | Usuário → credenciais → sessão → cookie | Email duplicado, usuário inativo, senha inválida, sessão ausente/expirada; logout exclui sessão |
| Salão | Usuário sem vínculo → salão + configurações + vínculo ADMIN em transação | Vínculo existente, slug duplicado, salão inexistente/inativo; configurações exigem ADMIN |
| Serviços | ADMIN → salão → criar/listar/editar | Sem papel, salão inativo, serviço inexistente ou de outro salão; consulta pública somente ativos |
| Profissionais | ADMIN → convite → aceitação autenticada em transação | Convite inválido/usado/expirado, usuário ou salão inválido, administrador inválido, vínculo existente; associação exige serviço do salão; horários rejeitam período invertido e permitem lista vazia |
| Disponibilidade | Salão/serviço/profissional ativos → horários locais → slots futuros | Profissional específico ou qualquer; excluir conflitos com agendamentos ativos, holds válidos e bloqueios |
| Hold | Candidatos → lock do profissional → reconsulta → reserva de cinco minutos | Candidato indisponível: próximo candidato; nenhum disponível: SLOT_UNAVAILABLE |
| Confirmação | Token → lock → contexto ativo → cliente ativo → remover hold → revalidar slot → criar agendamento e histórico | Hold expirado, contexto/duração alterados, cliente bloqueado, conflito; status automático ou pendente; rollback em falha |
| Reagendamento | Mesmo fluxo de confirmação + locks ordenados dos profissionais → atualizar agendamento e histórico | Original inexistente/alterado, propriedade/salão/serviço divergentes, status ou antecedência inválidos; preço preservado; rollback preserva original |
| Agenda | Consulta própria por cliente ou interna por vínculo | ADMIN do salão ou profissional atribuído; ausência de vínculo resulta em lista vazia |
| Status | Transação → verificar papel, propriedade, estado e horário → atualizar + histórico | Cancelamento por ADMIN ou cliente próprio; confirmação por ADMIN; conclusão/no-show por ADMIN ou profissional atribuído; transição inválida rejeitada |
| Bloqueio | Período futuro válido → lock → ADMIN do salão → verificar conflitos → inserir | Período inválido, profissional inacessível, agendamento/hold conflitante |

Evidência: application/*.service.ts e infrastructure/*.repository.ts dos cinco módulos. Mapeamento estático; não comprova execução de todos os ramos. Revisar tratamento HTTP e pontos de concorrência restantes antes de encerrar INFO-07. Nenhuma nova requisição manual nesta análise.

### INFO-07 — Encerramento do mapa local

Tratamento HTTP: handlers dos cinco módulos convertem validação em 400, autenticação em 401, autorização em 403/404, conflitos de negócio em 409 e falhas inesperadas em 500 genérico. Mensagens variam por módulo. Agendamento também trata datas inválidas e cliente bloqueado.

Concorrência: criação de salão transacional; aceitação de convite bloqueia convite e usuário; horários, hold, bloqueio e transições bloqueiam profissional; confirmação/reagendamento bloqueiam profissionais em ordem de ID e revalidam contexto. Histórico e alteração do agendamento na mesma transação.

Pontos para verificação posterior: transition relê agendamento após bloquear profissional inicial, mas não verifica se profissional mudou durante espera (corrida com reagendamento); alterações de serviço/configurações não compartilham lock do profissional; cadastro e criação de salão têm consultas prévias sujeitas a concorrência. São hipóteses de revisão, não falhas reproduzidas. Transferir para testes de lógica de negócio/concorrência e tratamento de erros. Não confundir mapa concluído com segurança validada.

Critérios de mapeamento local atendidos: fluxos principais, alternativas, acesso, transações, erros e concorrência. Nenhuma requisição manual adicional para INFO-07. Frontend e produção fora do mapa local atual.

### INFO-10 — Arquitetura local verificada

![[Arquitetura local do backend.excalidraw]]

Fronteiras de confiança: cliente não confiável → API (schema, sessão e autorização); API → banco (credencial de conexão e consultas parametrizadas); isolamento lógico por salão dentro do mesmo banco. CORS não substitui autorização. Sessão opaca, hash no banco, cookie HttpOnly/SameSite=Lax/Secure em produção. Argon2 para senhas. Logs Fastify habilitados; revisar exposição de dados na etapa de configuração.

Evidência operacional: ss confirmou API 127.0.0.1:3333 e PostgreSQL 127.0.0.1:5432; docker compose ps confirmou postgres:18 ativo e publicação somente loopback. Node v22.23.3. Dependências declaradas em api/package.json. Volume persistente postgres_data. Credencial padrão do compose restrita ao desenvolvimento; produção exige credenciais próprias. DATABASE_URL não coletada. Apenas .env.example da API rastreado entre arquivos de ambiente consultados no Git.

Sem proxy, TLS, domínio, infraestrutura de produção ou serviços externos identificados no escopo local consultado. Backup/restore, observabilidade, configuração de produção e análise de dependências permanecem para etapas próprias. Frontend não auditado. Mapa local concluído; nenhuma requisição manual adicional necessária para INFO-10.

### Matriz WSTG-CONF v4.2

Fonte: https://owasp.org/www-project-web-security-testing-guide/v42/4-Web_Application_Security_Testing/02-Configuration_and_Deployment_Management_Testing/

| ID | Verificação local e critério |
|---|---|
| CONF-01 | Portas e exposição: somente loopback para API e banco; revisar produção posteriormente |
| CONF-02 | Configuração Fastify, logs, dependências e segredos: sem exposição indevida identificada |
| CONF-03 | Rotas de arquivos estáticos e extensões sensíveis: não servir arquivos privados |
| CONF-04 | Arquivos antigos, backups e Git: sem artefatos sensíveis rastreados/expostos |
| CONF-05 | Interfaces administrativas: inventariar e verificar proteção declarada |
| CONF-06 | Métodos HTTP: reaproveitar evidências INFO-06 e revisar lacunas |
| CONF-07 | HSTS: produção pendente |
| CONF-08 | RIA cross-domain: não aplicável se confirmada ausência de Flash/Silverlight |
| CONF-09 | Permissões locais: revisar acesso a arquivos sensíveis; produção pendente |
| CONF-10 | Subdomain takeover: produção pendente |
| CONF-11 | Cloud storage: não identificado; reavaliar na implantação |

Sete revisões locais; inicialmente zero requisições manuais. Eventuais lacunas dinâmicas serão delimitadas antes da execução. Matriz de planejamento, não resultado de aprovação.

### CONF-01 — Infraestrutura local

- ss -ltnp: API TCP 3333 e banco TCP 5432 escutam exclusivamente em 127.0.0.1 nas portas verificadas.
- docker compose ps / port: PostgreSQL 18 ativo, publicação 127.0.0.1:5432.
- Duas consultas automatizadas GET /health e /db-health retornaram status ok.
- Critério local de exposição das portas atendido. Não equivale a varredura externa, auditoria de firewall ou aprovação de infraestrutura de produção. Revisar estes itens na implantação.

Resultado: revisão local delimitada concluída; zero requisições manuais.

### CONF-02 — Configuração da aplicação (revisão inicial)

CORS local restrito, AJV removeAdditional=false, .env ignorado pelo Git. Handlers retornam erros genéricos em falhas inesperadas, mas registram objetos de exceção completos; revisar possível exposição de parâmetros SQL e dados pessoais nos logs. npm audit --omit=dev: quatro apontamentos moderados (@esbuild-kit/core-utils, @esbuild-kit/esm-loader, drizzle-kit, esbuild), zero altos/críticos. Avaliar cadeia de dependências e separação das ferramentas de migração do runtime antes de alterar versões. Rate limiting não configurado: avaliar na etapa de autenticação. Configuração de produção pendente. Revisão local não aprovada até tratar os achados. Zero requisições manuais.

### CONF-02 — Ajustes e reteste

Drizzle Kit e @types/pg movidos para devDependencies, sem downgrade ou nova biblioteca. Lockfile atualizado. npm audit --omit=dev: zero vulnerabilidades; cadeia esbuild moderada permanece como risco de desenvolvimento, não corrigida por essa separação. Logs de exceções substituídos por mensagem genérica; redaction de cookie, authorization e set-cookie configurada. TypeScript e Biome de src/package.json aprovados; check global falhou somente por formatação de três JSON gerados pelo Drizzle, preservados. Dois health checks HTTP 200. Não houve teste dinâmico de exceção com dados sensíveis; revisão estática do ajuste concluída. Produção e diagnóstico seguro de erros pendentes. Zero requisições manuais.

### CONF-03 — Exposição de arquivos

Revisão estática: nenhuma referência a plugin de arquivos estáticos, sendFile, createReadStream ou readFile no código-fonte da API. Oito GET automatizados para /.env, /.env.example, /package.json, /package-lock.json, /src/server.ts, /drizzle/meta/_journal.json, /.git/config e /server.ts.bak retornaram HTTP 404. Critério local atendido para os caminhos amostrados; não constitui enumeração exaustiva. Reavaliar frontend, proxy e servidor de produção quando implantados. Zero requisições manuais.

### CONF-04 — Backups e arquivos antigos

Inventário Git atual: migrations SQL esperadas, requests.http e .env.example; nenhum backup .bak/.old/.dump, arquivo de chave ou compactado identificado pelos padrões consultados. Busca no diretório API excluindo node_modules encontrou somente .env local e .env.example entre os padrões residuais. .env ignorado (evidência CONF-02); histórico consultado dos caminhos .env da API e .env.local web sem ocorrência rastreada. Busca de padrões de URI PostgreSQL e chave privada na árvore atual encontrou somente .env.example. Revisão amostral, não auditoria completa de segredos no histórico. requests.http e histórico de testes merecem revisão específica de credenciais/tokens antes de publicação. Nenhuma exclusão; zero requisições manuais.

### CONF-05 — Interfaces administrativas

Oito GET automatizados sem sessão: /admin, /dashboard, /swagger e /docs retornaram 404; /salons/me, /services/, /professionals/ e /scheduling/agenda retornaram 401. Revisão estática identificou autenticação nas rotas internas e verificações ADMIN nos serviços de salão, serviços e profissionais. Evidências INFO-06 reaproveitáveis. Critério de exposição anônima atendido nos caminhos amostrados; matriz de papéis, isolamento entre salões, operações de escrita e agenda serão avaliados em autorização. Frontend e produção fora do escopo local atual. Zero requisições manuais.

### CONF-06 — Métodos HTTP

Reaproveitadas evidências INFO-06: 28 rotas explícitas, 12 HEAD automáticas e OPTIONS curinga; CORS permite GET, HEAD, POST, PATCH, PUT e OPTIONS; HEAD /salons/me sem sessão 401. Revisão estática não identificou registro explícito de DELETE, TRACE ou rotas all. Dois retestes automatizados em /health: TRACE e DELETE retornaram 404. Critério local amostral atendido; não equivale a teste de todos os métodos em todas as rotas, nem de bypass de autorização ou method override. Avaliar autorização por operação e comportamento do proxy na implantação. Zero requisições manuais.

### CONF-09 — Permissões de arquivos

.env da API estava 664; restringido a 600 e confirmado por stat. PostgreSQL PGDATA 700, proprietário postgres. Arquivos de configuração pública 664 local/100644 Git; diretórios API e Git 775, revisão de usuários/grupos e implantação pendente. .env.local web observado 664, não alterado por escopo backend. Health do banco OK após ajuste. Zero requisições manuais.

### Encerramento da revisão CONF local

Sete revisões locais realizadas (01–06 e 09), com ressalvas: logs ainda sem reteste dinâmico de exceção, vulnerabilidade moderada de desenvolvimento, revisão de segredos históricos, autorização aprofundada e permissões de produção pendentes. CONF-07 e 10 dependem da implantação; CONF-08 e 11 sem aplicação identificada no escopo atual, reavaliar se arquitetura mudar. Não representa aprovação integral da segurança nem da produção.

### Matriz WSTG-IDNT v4.2

| ID | Critério de revisão local |
|---|---|
| IDNT-01 | Papéis e vínculos coerentes com RN08; escopo de cada papel definido |
| IDNT-02 | Cadastro global com validação, identificação única e ausência de atribuição arbitrária de privilégios |
| IDNT-03 | Convites com expiração, uso único e vínculo autorizado; revisar desativação |
| IDNT-04 | Revisar diferenças de respostas de cadastro/login que permitam enumeração |
| IDNT-05 | Revisar política de e-mail como identificador, normalização e restrições |

Cinco revisões locais planejadas. Reaproveitar evidências existentes; delimitar testes dinâmicos necessários antes da execução. Zero requisições manuais inicialmente. Não representa aprovação.

### IDNT-01 — Definição de papéis

Enum membership_role contém ADMIN e PROFESSIONAL; cliente é vínculo separado customers, único por usuário/salão. Membership único por usuário; profissional vinculado unicamente ao membership. Atribuição ADMIN na criação de salão e PROFESSIONAL na aceitação de convite. Serviços internos verificam ADMIN. RN07/RN08/RN12 orientam escopo de cliente, administrador e profissional. Divergência documental: RN08 ainda menciona permissões adicionais individuais, não implementadas no MVP simplificado. Divergência corrigida em Regras de negócio (RN08/RN11) e Escopo do MVP; papéis fixos preservados. Autorização efetiva e isolamento serão testados em ATHZ. Revisão estática realizada; zero requisições.

### IDNT-02 — Cadastro de usuários

Revisão estática: cadastro global, e-mail normalizado trim/lowercase e UNIQUE no banco, Argon2id, conta sem atribuição de membership. Achados: precheck de e-mail não resolve concorrência (UNIQUE impede duplicação, mas erro pode virar 500); criação de usuário e sessão em operações separadas pode deixar conta criada sem sessão em caso de falha. Verificação de posse do e-mail/telefone não implementada; avaliar necessidade conforme risco e escopo, sem presumir identidade verificada. Resposta de e-mail existente será avaliada em IDNT-04. Revisão realizada, correções e testes pendentes.

### IDNT-02 — Correções e reteste

Cadastro e sessão na mesma transação Drizzle; conflito de e-mail tratado por ON CONFLICT DO NOTHING e erro EMAIL_ALREADY_EXISTS. TypeScript, Biome auth e health aprovados. Teste concorrente executado pelo usuário: HTTP 409 e 201; consulta PostgreSQL confirmou uma conta e uma sessão. Rollback por falha de inserção da sessão não foi induzido. Verificação de posse de contato permanece pendente de decisão; enumeração segue IDNT-04. Registro fictício do teste pendente de limpeza.

### IDNT-03 — Provisionamento de contas

Revisão estática: convite criado por administrador, token aleatório de 32 bytes, hash SHA-256 armazenado, validade 24h. Aceitação em transação com lock no convite e usuário, verifica uso anterior, expiração, usuário e salão ativos e vínculo ADMIN ativo do emissor. Cria membership PROFESSIONAL e perfil, marca aceite na mesma transação. Restrição única impede segundo vínculo interno. Convite ao portador conforme compartilhamento manual aprovado; não comprova identidade do destinatário. Revogação explícita de convite e desativação de profissional não identificadas nas rotas atuais; pendências de ciclo de vida. Testes dinâmicos de expiração, reutilização e concorrência ainda não comprovados nesta revisão. Nenhuma alteração de código.

### IDNT-03 — Correções

Implementadas revogação por ID com escopo do salão e registro revokedAt; aceite rejeita convite revogado. Desativação sob lock do profissional, impede agendamentos pendentes/confirmados ainda não encerrados e holds válidos; desativa perfil e vínculo na mesma transação. Migration 0002 aplicada; TypeScript e Biome passaram. Sem novas dependências. Testes dinâmicos de convite e desativação pendentes; revisar cobertura de concorrência e autorização.

### IDNT-03 — Reteste parcial

Execução local pelo usuário: 6 verificações aprovadas, zero falhas (identificador 6532c8c7). Preparação do salão, aceite simultâneo, reutilização, revogação, rejeição de convite revogado e desativação sem impedimentos. Evidência: resumo do terminal. Pendentes: expiração, desativação com impedimentos, conferência do banco e limpeza dos dados fictícios.

### IDNT-03 — Reteste complementar

Usuário informou 4 verificações aprovadas e zero falhas: convite expirado, bloqueio de desativação com hold ativo e preservação do perfil e vínculo ativos. Seis cenários planejados cobertos, conforme resultados informados. Conferência complementar do banco, limpeza de dados fictícios e teste específico com agendamento ativo pendentes.

### IDNT-03 — Encerramento local

Dez verificações funcionais aprovadas conforme retorno do usuário. Conferência SQL confirmou dois vínculos e um profissional por salão fictício, estados de convite e coerência entre perfil e vínculo. Limpeza dos dois ambientes IDNT-03 e da conta IDNT-02 concluída conforme saída do terminal apresentada. Agendamento confirmado identificado por SQL; resposta HTTP de desativação nesse cenário específico não exercitada. Revisão local encerrada com essa ressalva.

### IDNT-04 — Enumeração de contas

Login corrigido com hash Argon2id auxiliar para contas inexistentes; contas inativas também passam pela verificação. TypeScript e Biome aprovados. Reteste local: 20 medições por grupo, HTTP 401 e mensagem idêntica, média e mediana arredondadas de 47 ms em ambos. Evidência amostral, não garantia de tempo constante. Cadastro ainda revela existência via HTTP 409; decisão de produto pendente. Conta fictícia idnt04-9a9207c6-aec4-494e-b1f9-39975213ef1e@example.invalid pendente de limpeza.

### IDNT-04 — Decisão e encerramento local

Decisão aprovada pelo responsável pelo produto: manter HTTP 409 e mensagem de e-mail já cadastrado no MVP, priorizando simplicidade do cadastro. A recomendação OWASP de respostas genéricas inclui conteúdo, status HTTP e diferenças temporais. Risco residual aceito: confirmação individual de existência de conta, potencial phishing e tentativas direcionadas; não implica acesso à conta nem identificação do salão. Rate limiting será implementado e testado na revisão de autenticação, como mitigação de enumeração automatizada, sem eliminar o risco individual. Verificação de posse de contato e resposta genérica no cadastro ficam para reavaliação conforme risco. Referência: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#authentication-and-error-messages . Revisão IDNT-04 encerrada com risco residual explícito; limpeza da conta fictícia pendente.

### IDNT-05 — Política de identificadores

E-mail global como identificador, formato validado, limite de 254 caracteres, normalização para minúsculas e restrição UNIQUE. Concorrência coberta na IDNT-02. Usuário confirmou quatro verificações aprovadas: cadastro válido, duplicidade com maiúsculas, login com maiúsculas e rejeição de formato inválido. Sem alterações de código. Limpeza da conta fictícia pendente; posse do contato não verificada.

### Encerramento da revisão IDNT local

Cinco revisões concluídas no escopo local, com ressalvas registradas nas respectivas seções. Rate limiting, limpeza de contas fictícias IDNT-04/05 e avaliação de verificação de contato permanecem pendentes.

### Matriz WSTG-ATHN v4.2

Fonte: https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/04-Authentication_Testing/

| ID | Revisão | Escopo |
|---|---|---|
| 01 | Transporte criptografado | Produção: HTTPS |
| 02 | Credenciais padrão | Local: revisar contas e configuração |
| 03 | Proteção contra tentativas repetidas | Local: rate limiting e reteste |
| 04 | Bypass de autenticação | Local: sessões inválidas, expiradas e usuários inativos |
| 05 | Lembrar senha | Não identificado; confirmar ausência |
| 06 | Cache do navegador | Local: cabeçalhos da API; navegador na fase frontend |
| 07 | Política de senha | Local: regras e limites |
| 08 | Perguntas de segurança | Não identificado |
| 09 | Alteração e recuperação de senha | Não implementado; lacuna de produto |
| 10 | Canais alternativos | Não identificado |

Cinco revisões locais planejadas (02, 03, 04, 06, 07); uma de produção e quatro sem funcionalidade identificada, incluindo lacuna de recuperação. Reaproveitar evidências anteriores. Definir quantidade de verificações por revisão antes da execução.

### ATHN-02 — Credenciais padrão

Inspeção local de compose, código e migrations: nenhuma conta padrão de aplicação identificada; banco contém 11 usuários, dois com domínio fictício example.invalid. PostgreSQL usa credenciais padrão postgres/postgres no Compose de desenvolvimento, porta restrita a 127.0.0.1. Risco local registrado; substituir credenciais e restringir acesso antes de produção. Não foram realizadas tentativas de login com senhas padrão nem verificação exaustiva de senhas existentes. Revisão estática local concluída com ressalva de infraestrutura.

### ATHN-03 — Bloqueio progressivo

Modelo inspirado no Cognito aprovado: cinco falhas, atraso exponencial de 1 segundo até 900 segundos, tentativas bloqueadas não incrementam, sucesso ou 15 minutos desde última falha reiniciam contador. Tabela login_attempts com hash SHA-256 do e-mail normalizado, lock transacional advisory por identificador, sessão criada na mesma transação do sucesso. HTTP 429 durante bloqueio. Migration 0003 aplicada, TypeScript e Biome aprovados. Testes dinâmicos pendentes; proteção por IP/cadastro e política de expurgo de contadores ainda pendentes.

### ATHN-03 — Reteste progressivo

Usuário confirmou nove verificações aprovadas: concorrência, bloqueios de 1/2/4 segundos, HTTP 429, contador preservado durante bloqueio, expiração automática, teto de 900 segundos e reinício após inatividade. Períodos longos simulados por alteração temporal no banco fictício. Pendente: reinício após sucesso, limites por IP e cadastro, expurgo de contadores.

### ATHN-03 — Reinício após autenticação

Usuário confirmou seis verificações aprovadas: cadastro fictício, quatro falhas, login válido, contador zerado, nova falha HTTP 401 e contador reiniciado em um. Total acumulado: 15 verificações aprovadas. Pendentes: limites por IP e cadastro, expurgo dos contadores.

### ATHN-03 — Fundamentação dos limites

Fontes oficiais consultadas em 2026-12-15:

- OWASP WSTG 4.2: [[03-Testing_for_Weak_Lock_Out_Mechanism]] — faixas de referência, não requisitos numéricos universais.
- [Amazon Cognito — autenticação](https://docs.aws.amazon.com/pt_br/cognito/latest/developerguide/authentication.html): cinco falhas, atraso exponencial, teto aproximado de 15 minutos. Nossa adaptação reinicia após 15 minutos desde a última falha contabilizada, enquanto a AWS descreve ausência de tentativas por 15 minutos.
- [Auth0 — valores padrão](https://support.auth0.com/center/s/article/Default-values-for-Suspicious-IP-Throttling): 100 tentativas de login e 50 de cadastro por dia por IP.
- [Auth0 — reposição](https://support.auth0.com/center/s/article/Suspicious-IP-Throttling): capacidade e taxa de reposição independentes; exemplo de 100 por dia.
- [Auth0 — contagem de falhas](https://support.auth0.com/center/s/article/failure-to-block-ip-after-100-login-breaches): limitação de falhas de login e cadastro.
- [Firebase Authentication — limites](https://firebase.google.com/docs/auth/limits?hl=pt-BR): 100 novas contas por hora por IP; métrica distinta de falhas.
- [OWASP — Bot Management and Anti-Automation](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html): referência complementar para revisão dos controles.

Proposta ainda não implementada: Token Bucket por IP e operação, capacidade inicial 100/50, reposição de 100/50 por 24h (864/1728 segundos por token). Não equivale a teto rígido diário. Contabilizar todos os cadastros válidos é adaptação própria, mais restritiva que contar apenas falhas. Auth0 escolhido pela documentação explícita de limites e reposição; Firebase usa outra métrica e Cognito fundamenta o bloqueio por conta. Sem estimativa de demanda, usar baseline configurável e revisar por benchmarking e métricas de bloqueio indevido, especialmente IPs compartilhados. Limite de curto prazo ainda não definido. Nenhum fornecedor contratado.

### ATHN-03 — Token Bucket implementado

Tabela auth_ip_buckets, chave SHA-256 de operação e IP, reposição contínua em 24h, lock advisory transacional por chave. AUTH_LOGIN_IP_CAPACITY=100 e AUTH_REGISTER_IP_CAPACITY=50, valores padrão configuráveis. HTTP 429 genérico. Nesta implementação todas as requisições com schema válido consomem token antes da autenticação, inclusive login bem-sucedido; divergência da proposta de contar apenas falhas, para limitar trabalho antes do Argon2. Revisar essa decisão com o usuário. IP obtido de request.ip sem confiar em cabeçalhos de proxy; configuração de proxy confiável pendente para produção. Migration 0004 aplicada, TypeScript e Biome aprovados. Testes dinâmicos, expurgo e limite de curto prazo pendentes.

### ATHN-03 — Reteste Token Bucket

Usuário confirmou 13 verificações aprovadas da função consumeIpToken: capacidades, independência, consumo, esgotamento, reposição simulada, concorrência e teto. Total acumulado 28. Integração HTTP 429, expurgo e limite de curto prazo pendentes. Usuário aceitou contabilização de todas as requisições de login com schema válido.

### ATHN-03 — Evidências de integração e benchmark (2026-12-15)

Banco isolado studio_muller_test. Suíte automatizada: 7 testes TAP aprovados, incluindo concorrência, bloqueio HTTP 429, expurgo, atrasos progressivos, capacidade e conta inexistente. Não equivale a 28 testes automatizados; 28 verificações anteriores foram manuais.

Benchmark local via Fastify inject, três lotes por nível, 186 requisições, nenhuma resposta inesperada. Concorrência 1/2/4/8/16. Login: 7,76/16,68/25,91/27,49/27,11 req/s; p95 211/128/159/292/596 ms. Cadastro: 15,52/17,84/23,50/27,53/27,95 req/s; p95 79/113/187/291/571 ms. RSS observado 128–132 MB. Script scripts/auth-benchmark.ts; Biome e TypeScript aprovados após correção. Não representa capacidade de produção; amostra pequena, sem rede real.

Proposta pendente: buckets adicionais por IP, login 8 tokens e cadastro 4 tokens, reposição em 60 segundos, consumo atômico com bucket de longo prazo. Implementação não confirmada por bloqueio da ferramenta. Regressão final e revisão de proxy confiável pendentes. ATHN-03 aberta.

### ATHN-03 — Limites de curto prazo e regressão

Aprovados pelo usuário: login 8 e cadastro 4 tokens por 60 segundos, além de 100/50 por 24h. Capacidades e períodos configuráveis em .env.example. Duas chaves por operação/IP, consumo atômico sob o mesmo lock transacional; se um bucket negar, nenhum é debitado. Expurgo usa o maior período configurado. Sem migration ou dependência nova. Biome, TypeScript e regressão no banco studio_muller_test aprovados: 8 testes TAP, zero falhas, 3,70 s. Novo cenário verifica concorrência, ausência de débito parcial e reposição curta. Proxy confiável e ajuste por métricas de produção permanecem pendentes. Benchmark anterior é local e não comprova capacidade de produção.
