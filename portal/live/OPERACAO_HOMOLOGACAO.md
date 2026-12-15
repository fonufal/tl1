# Operação da homologação do Portal TL1

Roteiro de execução: [IMPLEMENTACAO_FINAL.md](../IMPLEMENTACAO_FINAL.md). Estado verificado: [STATUS_IMPLANTACAO.md](../STATUS_IMPLANTACAO.md).

## Contas, dados e desligamento

1. No projeto existente, validar conta proprietária, plano Spark, Authentication → Sign-in method → Google e Authentication → Settings → Authorized domains → `fonufal.github.io`. Em Firestore → Rules, exportar o ruleset efetivamente publicado a arquivo privado e calcular hash; comparar com a origem legada e com a candidata. A candidata inclui mudanças deliberadas: restrição da consulta de elegibilidade, exigência de conta institucional para novos vínculos legados e prazo de avaliação. Verificar dados legados com conta aprovada, não reescrever vínculo.
2. Fazer backup privado dos subconjuntos que serão migrados (configuração/identidade e dados legados estritamente necessários), sem publicá-los, e registrar caminho restrito, autorização, estrutura e método de restauração testado em cópia. Não ativar Blaze para exportação gerenciada. Não usar chave de serviço, token ou arquivo com nomes no GitHub.
3. Primeira configuração: `portalV2Config/current` com `enabled:false` e flags `quizEnabled`, `quizDeadlineCloseEnabled`, `presentationsEnabled`, `attendanceCandidate`, `voiceStudyEnabled` falsas inicialmente. `classIds` contém apenas IDs opacos conhecidos (oferta de homologação separada da real). Documento da turma: `label,term,status` (`active` ou `archived`), `courseLinks` e `support` somente com conteúdo autorizado. Notas, listas e avisos privados nunca no documento global. Não use IDs de exemplo como turmas reais.
4. Papéis por turma: `roles/{uid}` com `role:monitor|projector,active:true,email` verificado e `scopes` explícitos. Projetor não precisa de administrador; para a projeção em computador, usar conta separada de projeção com apenas a turma corrente. Monitor de apresentações requer também lista de atividades autorizadas, não é admin. Para revogar, desative a função e revalide acesso no servidor. Para histórico, registrar consentimento/política aplicada e `historicalAccess:true` no vínculo antigo; não reabrir turma nem permitir nova escrita.
5. Matrículas: começar com duas turmas fictícias, sem emails de estudantes reais no laboratório. O importador do painel docente, após aceite, aceita somente arquivo local JSON vindo do SIGAA com `name,email` e conferência antes de adicionar. Não substitui vínculo, não reativa nem revoga por ausência na planilha. Mudança de email, UID e transferência: verificação documental pelo docente, revogação da elegibilidade antiga antes da nova, manter resultados na origem, preservar cópia e decidir acesso histórico explicitamente. Não disponibilizar arquivos do SIGAA no GitHub.
6. Parada: flags false suspendem os módulos no portal; preservam dados. Restaurar regras a partir do backup verificado somente se necessário, com revisão de diferenças e dispositivos. Reverter apenas o commit de corte no GitHub, nunca força síncrona nem apagamento de dados. Os endereços fixos e ferramentas antigas permanecem intocados durante homologação.

## Testes locais reproduzíveis

- Node 20+; Java compatível com Firebase CLI 14; instalação isolada, versões testadas Firebase SDK 11.10.0 e Rules Unit Testing 4.0.1. Usar somente o projeto demo em comandos de emulador. Executar cada suíte que limpa o emulador **sequencialmente**.
- `node --test portal/live/tests/core.test.mjs portal/live/tests/roster.test.mjs portal/live/tests/voice-*.test.mjs portal/frequencia/core.test.mjs portal/apresentacoes/presentation-core.test.mjs portal/em-questao/tests/model.test.mjs`
- `firebase emulators:exec --project demo-tl1-portal --config portal/live/firebase.emulator.json --only firestore 'node portal/live/tests/firestore.rules.test.mjs && node portal/live/tests/legacy.rules.test.mjs && node --test portal/frequencia/firestore.test.mjs && TL1_PRESENTATION_RULESET=portal/live/firestore.candidate.rules node portal/apresentacoes/presentation.rules.test.mjs'`
- Chromium/Playwright com dados fictícios para interfaces: `node portal/acesso/browser.test.mjs` e `node --test portal/em-questao/tests/browser.test.cjs portal/frequencia/browser.test.mjs`. Parâmetros de binário: `CHROMIUM_PATH` e, para o teste da Frequência, `TL1_CHROMIUM`. A simulação móvel não é um teste em aparelho.
- Não substituir login real por mock para aceite. Testar em dois aparelhos independentes, Chrome desktop, Safari iOS e Chrome Android, com perfis professor, aluno em duas turmas, monitor com atividade limitada, projetor e conta não autorizada. Medir quota no console. Repetir com reconexão, troca/desligamento de conta e navegação direta. QR capacitado somente após backend transitório e teste físico.

## Roteamento candidato (não definitivo)

- Portal e área docente: `portal/acesso/` e `portal/acesso/#admin`.
- Apresentações: `portal/apresentacoes/live.html`, projeção `#project/<turma-autorizada>`.
- Em questão: `portal/em-questao/homologacao.html`, `#admin` e `#project`, após selecionar turma.
- Frequência administrativa: `portal/frequencia/candidata.html`; auto-presença e QR geográfico não homologados.
- Teoria em Voz Alta: `voz-alta-preview.html#estudo` até teste de autenticação e regressão; o endereço antigo permanece no ar.

## Referências oficiais

[Login com popup/redirecionamento](https://firebase.google.com/docs/auth/web/redirect-best-practices), [mudança de exigência do Storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024), [quotas do Firestore](https://firebase.google.com/docs/firestore/quotas). Em GitHub Pages, não presumir o redirecionamento de autenticação com cookies bloqueados sem validar um arranjo oficialmente suportado; não foi feita migração de domínio.

### Reconciliação observada no projeto vigente

O ruleset ativo antecede os namespaces legados de quiz e frequência encontrados na branch principal. Para um **primeiro piloto isolado**, preserve literalmente a regra ativa e acrescente apenas a parte V2 validada. Revisão de acesso dos registros legados é uma mudança separada, dependente de validar os clientes e a política de migração; não acrescentar permissões V1 que não estão publicadas.

Com a cópia privada e a impressão digital da origem inspecionada no console:

`node portal/live/reconcile-production-rules.mjs <backup-privado> portal/live/firestore.candidate.rules <sha256-verificado> <saída-privada-nova>`

O comando não implanta nada. Testar a saída contra o emulador antes de qualquer publicação; usar no teste legado expectativas relativas ao ruleset realmente ativo. Preservar a configuração com flags desativadas antes de qualquer piloto, além de conferir no console se a release não mudou desde a cópia. Não anexar os arquivos de origem/saída ao repositório.


## Ampliação autorizada do piloto — 15/12/2026

Três identidades discentes distintas, com administrador separado. Identidades efetivas fornecidas em canal privado: não registrar e-mails ou UIDs no repositório, nos logs públicos ou em evidências públicas. Preservar o projeto e as duas turmas fictícias, com data de expiração. Nenhuma alteração das turmas reais é autorizada.

- Etapa A: Teste1 e Teste2 na turma A; Teste3 na turma B. Confirmar isolamento de turmas, concorrência e negativa cruzada. Não usar o administrador como estudante.
- Etapa B: após encerrar os ensaios cruzados, transferência auditada de Teste3 para A exclusivamente no piloto, com três entregantes e k=2 explícito na atividade fictícia. Verificar 6 atribuições, seis avaliações imutáveis, três médias completas, revogação das ACL e negação de conta externa. Testar também retirada de vínculo. Retornar o vínculo de Teste3 à turma B com trilha de auditoria; preservar os históricos de teste necessários até a limpeza.
- k=3 exige quatro entregantes discentes na mesma turma e um perfil externo à turma para negativa cruzada; o administrador não conta como entregante. Não reduzir k padrão, não usar estudantes reais, nem ampliar a lista além das três identidades autorizadas. O caso k=3 já tem evidência em emulador, não aceite operacional com OAuth/Drive.
- Nos três Apps Script, a lista privada `testEmails` admite dois (compatibilidade com piloto anterior) ou três estudantes únicos, normalizados, sem o proprietário. Nos três, informar `ownerEmail` e `classIds` (duas turmas distintas com prefixo da oferta `piloto-AAAAMMDD`). Atendimento mantém calendário privado separado do principal e confere também as turmas configuradas. Em Frequência, `ownerEmail` é obrigatório somente no piloto; Atendimento passa a exigir `classIds` somente no piloto. Arquivos preserva limpeza de ACL com serviço desabilitado. Configurar os mesmos três endereços nas Script Properties privadas, após revisão dos papéis e da oferta, sem gravá-los no código.
- O limite de três alunos não autoriza outras contas: a configuração explícita, as regras de vínculo vigente, os papéis, a validade temporal e a confirmação da sessão continuam necessários. A sessão do administrador não autoriza acesso discente. Não vincular contas que já sejam administradores globais como estudantes; se houver conflito, registrar e solicitar alternativa, sem revogar privilégios de outros projetos.
- Não modificar configurações efetivas nem implantar antes de CI aprovado na revisão atual e aceite do isolamento. O protocolo de homologação de 15/12 e o PR #15 documentam os critérios restantes.


### Continuação do piloto com leitura privada e recibos

O docente confirmou armazenamento na conta pessoal (identificação em canal privado). Preserve o Firebase de homologação separado e as três entregas já registradas. A alteração de privacidade em `portal/AVALIACAO_PARES.md` prevalece sobre os procedimentos anteriores de concessão direta de ACL. Pause a fase de avaliação; atualize a prévia, as Rules do Firebase isolado e a versão do serviço de arquivos sem trocar sua identidade OAuth nem recriar os arquivos. Habilite `peerPrivateViewerEnabled` apenas depois das verificações de configuração, ACL e serviço; nenhum PDF deve ter leitor par. Se a distribuição anterior está apenas preparada, retome a mesma geração e os recibos existentes; se já abriu, registre o estado e não apague avaliações, faça a transição com autorização e negação de novas leituras antigas. 
Para o caso k=2, use notas diferentes que permitam verificar as três médias e teste nota zero válida, recibo após recarga/relogin, duplicidade, encerramento, negativa de leitura pelo visualizador e Drive direto; documente a limpeza e restaure Teste 3 à turma B. Não declare anonimato absoluto fora do portal nem dentro de conjuntos de três participantes; o sistema não revela qual avaliador atribuiu qual nota. Prossiga com os demais módulos, incluindo testes físicos, somente no ambiente isolado e sem novas despesas.
