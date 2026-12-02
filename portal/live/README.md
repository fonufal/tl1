# Portal TL1 — base técnica de homologação

Status: **código candidato, não implantado no Firebase**. Não confundir com prévias visuais. O projeto existente é `tl1-apresentacoes` (Spark). A versão piloto em `portal/live/` usa o SDK já utilizado nos módulos anteriores. Requer as regras candidatas revisadas/implantadas e configuração de turmas antes de funcionar. Não altera dados legados, não abre chamadas, não grava presença automaticamente. O acesso ao piloto é separado da página inicial aprovada.

## Arquivos

- `core.mjs`: validação de pacote de questões, projeção sem gabarito, agregação, pareamento, resumo individual e cálculo geográfico; testes Node.
- `firebase.js`: login Google, verificação institucional, vinculação à lista autorizada, banco privado de rascunhos e aprovação explícita, sessão por turma, resposta única, prazo por horário do servidor nas regras, fechamento em duas fases, históricos, cadastro de local e solicitação de conferência.
- `pilot.js` / `index.html`: interface técnica de homologação para autenticação, atividades, controle e resposta, leitura de histórico e captura de local. NÃO é substituta das interfaces aprovadas: DOT conecta essas operações aos respectivos componentes existentes e implementa os controles ausentes.
- `firestore.candidate.rules`: cópia integral das regras existentes mais namespace novo. Não copiar cegamente para produção; comparar com regras efetivamente publicadas e executar emulador/testes negativos. As permissões legadas podem conter lacunas próprias e não foram corrigidas aqui para evitar regressão.

## Configuração candidata (administrador autorizado)

`portalV2Config/current`: {enabled: false, classIds: [...]} — apenas habilitar em ambiente homologado. Não publicar dados pessoais nessa configuração.
`portalV2Classes/{classId}`: {label, term} e `eligibleEmails/{email institucional em minúsculas}`: {name, active:true, uid:''}. Lista oficial atual do SIGAA, sem inventar nomes ou e-mails. Migração pelo administrador autenticado; vincular UID existente apenas após verificar igualdade de e-mail e titularidade. A vinculação transacional nova dispensa reserva. Não permitir leitura da lista por estudantes. Rever política para contas Google legadas não institucionais sem perder registros.

`portalV2Activities`: pacotes privados, somente docente. `quizLive/current`: estado público APENAS para membros autorizados da turma (não publicar chave antes do fechamento). `quizRuns`: snapshots e respostas, privados ao docente exceto leitura do próprio documento individual. `histories/{uid}/quiz|presentations|attendance/{id}`: resumo privado. Detalhes liberados em subdocumento separado (implementação de liberação ainda pendente). `portalV2Study/{uid}/sessions`: autoestudo privado; não enviar áudio/transcrição. `locations`: locais docentes. `attendanceSchedule`: janela e solicitações, sem permissão de auto-presença ainda.

## Testar

`node --test portal/live/tests/core.test.mjs` (Node 20+). Depois emulador Firestore com o arquivo candidato, contas e dados fictícios; testes de regras obrigatórios antes de deploy. No piloto, executar duas contas de turmas distintas e docente; não usar dados reais até validação. O código piloto usa relógio local apenas para indicação de tempo; regras usam request.time para aceitação. O estado de sessão é persistente; o professor deve conseguir retomar a apuração. Encerramento escreve resumos por lotes e deve ser testado quanto a retomada, concorrência e não duplicação. Em produção, implementar fechamento automático por detecção de prazo e não permitir reabertura via extensão após prazo; a versão candidata ainda exige controlador docente para apurar, apesar de bloquear respostas atrasadas. A regra candidata também impede extensão da mesma etapa após o prazo; testar no emulador. Validar o limite Spark e consultas/listeners para a turma inteira.
