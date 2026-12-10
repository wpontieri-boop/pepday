# PepDay V3.0 — Portões de homologação e publicação: peso por aplicação

Data: 09/12/2026. Status: **CANDIDATO DE CÓDIGO EM PR DRAFT #6, NÃO ATIVO**.

## Implementação da branch
- UX para peso atual obrigatório em kg ao registrar aplicação, campo vazio e referência de valor anterior datada; cancelamento não envia nem deduz frasco.
- Histórico e gráfico em Perfil baseados só em aplicações confirmadas, da conta atual e não desfeitas; legacy sem peso não recebe peso fictício.
- Outbox com `weightKg` e `appliedAt` do evento; `src/sync-api.mjs` roteia novos eventos para RPC `register_application_with_weight`, usando rota antiga só para operações legadas SEM campo `weightKg`.
- Nova RPC e coluna de banco encontram-se apenas em `docs/operations/WEIGHT-APPLICATION-RPC-SQL-DRAFT-20261209.sql` (SQL INERTE). O backend TEST **não tem** esse contrato; um client deste PR publicado agora falharia na sincronização de novo peso.
- Service worker atualizado para cache de escopo `pepday-v3-profile-sync-34` com o helper novo; não altera caches de produção V2.9.
- `src/remote-snapshot.mjs` já propaga `applications.*` confirmadas, e a exportação existente usa `to_jsonb(applications)`, mas verificação com peso exige DB real autorizado.

## Portões obrigatórios em ordem
| Nº | Exigência | Estado |
|---|---|---|
| 1 | Runtime local autorizado: comparar Mac/PC worktree, `git fetch`, branch origin e diff antes de sincronizar | **PASS no PC CenterPhone em 10/12/2026**: worktree limpo, fetch, ff e checkout remoto; Mac não inspecionado (não requerido para executar QA no PC). |
| 2 | Backup remoto **real TEST** completo, cifrado antes de Drive, recuperação isolada e custódia da chave resiliente independente do WhatsApp | PENDENTE — há apenas provas sintéticas |
| 3 | Criar migration versionada via CLI atual a partir de SQL revisado, validar PostgreSQL 17 local isolado, owner/auth.uid/RLS, concorrência e replay com pesos divergentes | PENDENTE — SQL inerte |
| 4 | Revisar consentimento sensível versionado e Política de Privacidade para peso associado a aplicações; exportação, deleção, retenção e registros de correção auditável | PENDENTE — não ativar coleta real |
| 5 | Executar Node test runner com regressão completa `npm test` e `npm run build:test`, lint/scan de segredos e teste de PWA offline, multi-aba e cross-account | PENDENTE — apenas validação V8 isolada |
| 6 | Aplicar migration SOMENTE em Supabase TEST autorizado, fazer deploy controlado TEST, provar registro novo, dados legados, replay, undo, sincronização offline e telas mobile | PENDENTE — nenhum deploy |
| 7 | Preparar release seletiva comparada a PROD `fc12b0a`, com rollback, privacy notice e compatibilidade com clients antigos; obter autorização específica antes de PROD | PENDENTE — PROD preservado |

## Checkpoint de validação real no Windows CenterPhone — 10/12/2026
- PC loja `C:\Users\wagne\Documents\PepDay-V3`, inicialmente `v3.0-bloco-b` limpo em `e6cddc9`, depois de `git fetch origin --prune`: 0 commits à frente / 5 atrás da branch oficial. Feito fast-forward seguro para `2f57b2a` e checkout da branch remota `feature/weight-per-application-20261209` (`a56a3e9`) sem alterações locais preexistentes; nenhum trabalho foi sobrescrito.
- Ambiente Windows/Node.js **v24.19.0**, NPM **11.17.0**. Executados via Node test runner: **698/698 testes PASS, zero falhas, zero skips**, `npm run build:test` **PASS**; pacote TEST `preview/src/body-weight-entry.mjs` confirmado existente. Este PASS é **regressão automatizada de delta novo**, não repetição de validação humana marcada PASS/NÃO REPETIR.
- Foco peso: **26/26 testes PASS** (`body-weight-entry.test.mjs`: 9, `body-weight-integration-contract.test.mjs`: 8, `body-weight-sync.test.mjs`: 5, `body-weight-repository.test.mjs`: 4). Os quatro novos testes usam `fake-indexeddb` para comprovar exigência de peso no repositório, ausência de alteração de frasco ou fila ao rejeitar valores, preservação do peso na outbox offline após resolver pré-requisitos e isolamento do registro entre contas.
- Foram corrigidas referências antigas ao cache PWA v33 em dois testes estáticos (agora v34), e adaptados apenas testes diretamente afetados pela obrigatoriedade do novo peso. O runner de sincronização legada continuou testando **intenções antigas sem peso** como eventos já pendentes, usando `outbox.enqueue` QA explícito, preservando a RPC antiga sem reabrir a ação normal de Registrar ao usuário.
- `app.js` carrega o módulo de peso sob demanda (antes havia `import()` no bootstrap, incompatível com harness VM) e protege limpeza de UI em ambientes com DOM simulado. `tests/block-b1.test.mjs` e suite focalizada de regressão **97/97 PASS**.
- Não houve TEST remoto de banco, migração, execução SQL real, fluxo humano ou publicação; provas desta sessão cobrem **Node/IndexedDB simulado/compilação do pacote**, não Postgres real, consentimento LGPD ou segurança fim a fim.
- **Próxima ação curta:** preparar e validar migration/RPC contra PostgreSQL 17 **isolado**, respeitando exigência de backup real/restauração de TEST antes de aplicar remote; depois revisar privacidade/consentimento e homologar TEST. Manter PR #6 DRAFT e PROD intactos.

## Provas já existentes, sem inflá-las
- Validação de fonte **V8 isolado (não Node test runner)**: `tests/body-weight-entry.test.mjs` 9/9, `tests/body-weight-integration-contract.test.mjs` 8/8, `tests/body-weight-sync.test.mjs` 5/5 (este último com URLShim para API), verificações de parse/static 6/6: **28/28 checks no escopo**. Uma asserção de ordem de atributos HTML foi corrigida antes da prova final. Não equivale a integração com banco/sessão/QA de UI real.
- Os 672/672 testes anteriores do PepDay no PC são resultados anteriores; nenhum humano PASS/NÃO REPETIR foi solicitado novamente.
- O SQL foi desenhado a partir de inspeção read-only da RPC real `register_application(uuid,uuid,uuid,uuid,uuid,date,timestamptz)` em Supabase TEST. Nenhuma operação de escrita remota. A função atual com `operation_id` idempotente e lock de frasco não pode ser substituída por uma implementação simplificada.
- Fluxos do módulo de peso precisam de QA específico: medição vazia, inválida, cancelamento, retorno offline, clique duplo, undo, legado, mudança de conta, perdas de sessão, export/delete e PWA cache.

## Adoção progressiva e rollback
- Manter a RPC antiga para clientes legados até uma retirada planejada; exigir peso no novo cliente+nova RPC, sem fingir obrigatoriedade global se uma versão antiga ainda existir.
- Cliente e backend devem ser ativados em TEST na ordem correta: DB compatível primeiro, depois UI; capturar métricas técnicas sem valores de peso e sem dados pessoais.
- Se a nova funcionalidade apresentar falha, usar rollback só do release visual/rota nova, preservando linhas históricas de aplicações e peso já confirmado; nunca apagar dados de saúde como mecanismo de rollback.
- Nunca promover todas as mudanças da branch `v3.0-bloco-b` juntas; comparar o diff de release com PROD. Nenhuma operação de banco PROD sem plano explícito.

## Próxima ação curta
Quando runtime confiável e destino de recuperação real estiverem verificados, validar migration e regressão local; até lá, manter [PR #6](https://github.com/wpontieri-boop/pepday/pull/6) em **DRAFT, sem merge e sem deploy**.
