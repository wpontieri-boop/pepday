# PepDay V3.0 — Requisito aprovado: peso obrigatório ao registrar aplicação

**Data da decisão:** 09/12/2026 (conversa com o proprietário). **Status:** APROVADO COMO REQUISITO; **INTERFACE/OUTBOX IMPLEMENTADAS EM BRANCH DRAFT, RPC/MIGRATION REMOTAS NÃO IMPLEMENTADAS, NÃO PUBLICADO**. Branch de trabalho `feature/weight-per-application-20261209` baseada em `v3.0-bloco-b` commit `5c976d5dfb534210e561fdf8d8ed6c5a853bc041`.

## Decisão expressa
- **Acompanhar APENAS PESO CORPORAL** (em kg). Não criar medidas, cintura, abdômen, altura, IMC, ingestão alimentar, fotos corporais nem avaliações médicas.
- **A CADA aplicação da rotina:** ao tocar em **Registrar**, antes de marcar a aplicação como realizada, pedir ao usuário que digite o **peso novo daquele momento**. O preenchimento é obrigatório para registrar essa aplicação no novo fluxo. Não repetir automaticamente a última medição como se fosse nova; campo começa vazio.
- O peso deve acompanhar o **mesmo registro de aplicação**, com data/hora e vínculo à rotina, e entrar no **Histórico de peso** do Perfil, com gráfico de evolução. O último peso pode aparecer apenas como referência legível e datada, jamais como dado preenchido automaticamente.
- **Cancelar, fechar a tela ou não ter balança:** não registrar aplicação nem alterar o saldo do frasco; permitir voltar e registrar quando houver peso. Não inventar valor nem usar dado anterior sem nova entrada explícita.
- **Desfazer uma aplicação:** preservar prova de auditoria, mas não usar no gráfico o peso vinculado a uma aplicação desfeita. Correções de peso devem conservar rastreabilidade, sem reescrever registros anteriores silenciosamente.
- **Histórico anterior:** aplicações já registradas continuam válidas, mesmo sem peso; **não** preencher medições retroativas fictícias nem exigir reteste de fluxos humanos já aprovados.
- Registro por rotina/aplicação: se houver aplicações em rotinas diferentes no mesmo dia, solicitar novo peso em cada registro. Não deduplicar automaticamente por dia.
- Análise somente descritiva: **peso atual, variação entre medições e gráfico por data/hora**. Não inferir causalidade entre peso e medicamento/dose, não fazer recomendações de dose, não dar alertas clínicos e não criar meta de peso na primeira versão.

## Fluxo ilustrativo (não é uma tela entregue)
1. Tela inicial `Rotinas de hoje`: botão `Registrar` disponível para aplicação válida.
2. Ao tocar: diálogo `Qual seu peso agora?` com unidade fixa `kg`, teclado decimal, último peso/horário em texto de referência, campo **vazio**, botão `Confirmar aplicação` desabilitado se vazio/inválido e opção `Cancelar`.
3. Após confirmar: gravar peso novo na intenção de aplicação **antes da fila offline**; a intenção carrega esse mesmo valor até confirmação remota. A aplicação só é marcada concluída após confirmação da rotina no servidor, seguindo regra atual; não exibir sucesso falso quando offline.
4. Em `Perfil > Meu peso`: último peso conhecido; gráfico datado de evolução; tabela de entradas com data e rotina; acessibilidade para leitor de tela e edição/correção com trilha de auditoria.
5. Se aplicação for desfeita, o gráfico desconsidera o peso associado à aplicação desfeita; preservar registro auditável segundo política de retenção.

## Mapa técnico existente confirmado em 09/12/2026
- `index.html`: tela Perfil `#profile`, lista `#todayRoutines`, botão que chama `toggleDone`.
- `app.js` `toggleDone(id)`: no fluxo atual o usuário registra/desfaz; `repository.enqueueApplicationIntent` é chamado sem peso.
- `src/pepday-repository.mjs`: `enqueueApplicationIntent` persiste na outbox o mesmo evento até sincronizar; deve aceitar peso validado como payload sem perder valor em retries/replay e sem cruzar contas.
- `src/sync-api.mjs`: a RPC `register_application` não recebe `weight_kg`; precisa de evolução versionada de contrato, com semântica de idempotência e compatibilidade do cliente antigo.
- `public.applications`, migration `supabase/migrations/202609090001_block_a.sql`: não possui coluna peso na base revisada; migrations novas não devem ser improvisadas/aplicadas à distância. Adotar coluna opcional para legado e **campo obrigatório na chamada nova** (ex.: RPC versionada), sem tornar histórico passado inválido.
- `src/remote-snapshot.mjs`: reconstrói aplicações da conta; garantir reidratação do peso novo com a mesma identidade de aplicação.
- `public.export_my_data()` exporta aplicações com `to_jsonb`; confirmar em testes de contrato que novo campo seja realmente exportado, incluído em pedidos de exclusão e não em métricas/admin/publicidade.
- `AGENTS.md`, `docs/CURRENT-STATE.md` e `docs/operations/PEPDAY-CLOSURE-SCOPE-20261016.md` são fontes de continuidade. `PASS HUMANO/NÃO REPETIR` das rotinas originais precisa ser preservado; o novo fluxo exige **novos testes focalizados apenas por mudança funcional**.

## Segurança, privacidade e integrações
- Peso associado a uma aplicação constitui **dado de saúde potencialmente sensível**. Antes de coleta remota efetiva, revisar Política de Privacidade, consentimento específico versionado, exportação, exclusão, prazo de retenção, logs e acesso RLS vinculados ao usuário; não deixar peso em eventos de telemetria, painéis publicitários, push na tela bloqueada ou mensagens de erro.
- Não reaproveitar o mesmo `operation_id` com pesos diferentes no retry nem alterar saldo ao cancelar o diálogo. Proteger histórico entre contas, login e troca de aparelho.
- Nenhum ajuste de dose, concentração, frequência, lembrete ou cobrança decorrente do peso; a funcionalidade é apenas registro e visualização.
- Não mudar `main`/V2.9, PROD, Central IA, fluxo WhatsApp/contadora, pagamentos ou dados reais com base nesta aprovação de produto.

## Critérios de aceite de TEST (futuros; NÃO estão PASS)
- Novo registro de aplicação exige peso novo válido; vazio, texto, valor zero/negativo ou decimal inválido bloqueiam envio **antes** de enfileirar.
- Cancelamento não cria outbox nem modifica frasco; último peso nunca é confirmado implicitamente.
- Um registro por aplicação, sem reaproveitar valor anterior; idempotência em retries e concorrência; offline preserva valor e sincroniza; undo tem semântica explícita; troca de conta não mistura histórico.
- Aplicações legadas sem peso continuam legíveis; usuário pode conferir peso, variação, gráfico e data/hora com acessibilidade.
- Testes de RLS/consentimento, exportação e exclusão; sem peso em logs, analytics, documentos Admin nem notificações.
- `npm test`, `npm run build:test`, checklist mobile e revisão de escopo passam **na branch de trabalho**, seguidos de homologação TEST com autorizações e backup/recovery aplicáveis.
- Só após aprovação específica poderia haver merge/deploy. **Não publicar nem executar migration agora.**

## Próxima ação curta
Implementar e testar, em branch de funcionalidade isolada, o validador de peso e a captura antes do enqueue; preparar posteriormente a migration/RPC versionada e o histórico no Perfil. Nenhuma aplicação de SQL remoto ou publicação até comprovação de segurança/backup e QA das mudanças.

## Atualização de implementação em branch — 09/12/2026 (não homologada)
- `index.html`: modal acessível `weightEntryDialog` com unidade kg e campo inicialmente vazio, validação antes de confirmar, botão de cancelar; cartão `weightHistoryCard` no Perfil com peso mais recente, variação, gráfico e lista datada.
- `style.css`: estilos mobile para modal e histórico, sem alterar cobrança.
- `app.js`: `toggleDone` solicita peso **somente** ao registrar, não ao desfazer; não enfileira operação sem novo peso válido nem após troca de conta. Renderiza histórico exclusivamente de aplicações confirmadas no escopo atual, ignora registros desfeitos e históricos sem peso. Modal rejeita fechamento sem valor, último peso exibido só como referência datada.
- `src/pepday-repository.mjs`: exige novo peso válido (1 a 500 kg, até 2 casas) e data/hora válida, grava `weightKg` e `appliedAt` na outbox em um único payload durável. Não modifica saldo ao cancelar a tela.
- `src/sync-api.mjs`: novos eventos com `weightKg` enviam `register_application_with_weight`; eventos antigos já pendentes sem a propriedade continuam utilizando a RPC legada. Não fazer downgrade silencioso de dados inválidos.
- `sw.js`: cache privado PWA escopado incrementado para `pepday-v3-profile-sync-34`, incluindo `src/body-weight-entry.mjs` para futuras operações offline; `tests/pwa-install.test.mjs` alinhado ao novo cache.
- `src/remote-snapshot.mjs` já reidrata `applications` com todos os campos (spread da linha confirmada), inclusive futuro `weight_kg`. `public.export_my_data()` já agrega linhas de `applications` em `to_jsonb`, mas a verificação em PostgreSQL com a coluna nova e a política de dados permanece pendente.
- **SQL NÃO APLICADO:** `docs/operations/WEIGHT-APPLICATION-RPC-SQL-DRAFT-20261209.sql` especifica coluna nullable para legado e nova função transacional de mesmo ID, owner, replay/peso imutável, preservando rota antiga. Arquivo está **fora** de `supabase/migrations`; não há migration executável nem alteração no Supabase. A função não existe no ambiente publicado, portanto **não colocar este cliente em TEST/PROD ainda**.
- **Validação disponível nesta sessão:** 17/17 funções de testes JavaScript dos dois arquivos `tests/body-weight-entry.test.mjs` e `tests/body-weight-integration-contract.test.mjs` executadas em V8 isolado com fonte literal do GitHub, mais 6/6 verificações de sintaxe/estrutura = **23/23 PASS (isolado, NÃO NODE TEST RUNNER)**. Um teste inicialmente detectou expectativa errada da ordem de atributos HTML, corrigida, reexecutada e aprovada. **`npm test`, `npm run build:test`, PostgreSQL real, sincronização end-to-end, consentimento legal e QA humano alterado NÃO EXECUTADOS**. Os 672 PASS anteriores continuam históricos e não foram repetidos. Mac listado online não respondeu ao comando remoto, PC CenterPhone offline; nenhuma cópia local alterada.
- **PENDENTE PARA HOMOLOGAÇÃO:** criar migration via CLI atual e ensaiar em DB isolado, ajustar consentimento sensível/Política de Privacidade com versão, provar RLS, exportação/deleção, sync offline e rollback, executar regressão real e build; realizar apenas retestes humanos específicos do fluxo de peso modificado. Não iniciar deploy a partir da PR DRAFT nem publicar branch V3 inteira sem revisão separada.
