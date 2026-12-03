# TL1 — estado inicial de implantação

02/12/2026 — base candidata publicada no repositório; não implantada no Firebase. A prévia visual dos módulos permanece separada. Testados cinco conjuntos de funções puras em execução JavaScript (estrutura/gabarito; agregação; pareamento; geolocalização/intervalo; histórico). Regras candidatas e testes de emulador escritos, ainda não executados no emulador. Testes reais de autenticação, regras, dispositivos e sincronização pendentes. Nenhum dado de estudante importado, nenhuma regra de produção alterada, nenhum registro no SIGAA alterado. QR fixos ainda inativos. 

| Módulo | Estado |
|---|---|
| Portal e login | Piloto autenticado em código, configuração/validação externa pendente |
| Apresentações | Legado preservado; prévia aprovada, integração nova pendente |
| Frequência | Algoritmos e captura/configuração candidata; auto-presença bloqueada até validação de servidor e testes |
| Teoria em Voz Alta | Redesign aprovado; promoção, regressão e sincronização pendentes |
| EM QUESTÃO | Operações Firebase candidatas + prévia; integração, projeção, liberação de detalhes, testes pendentes |
| SIGAA / Drive | Fontes consultadas; nenhuma alteração institucional ou migração de dados realizada |

Roteiro: [IMPLEMENTACAO_FINAL.md](IMPLEMENTACAO_FINAL.md).

QR Codes permanentes gerados em PNG, ambos decodificados com OpenCV e conferidos com os URLs aprovados. Arquivos `frequencia/qr-inicio.png` e `frequencia/qr-fim.png`. Os endpoints continuam inativos até homologação.

## 02/12/2026 — início da execução integrada

Base técnica inspecionada em `b13d39ed2779a739a5fea870b8c906540d0b208d`. `node --test portal/live/tests/core.test.mjs`: 5/5 testes unitários passaram em computador de nuvem. O emulador, testes em navegador, comparação de regras e aceite em dispositivos distintos permanecem pendentes. Alterações candidatas seguem em branches separadas; não houve corte, troca de regras, importação de dados, alteração de permissões nem abertura dos QR. As rotas vigentes continuam inalteradas. Não há homologação nesta etapa.

### Verificação intermediária

- Firestore Emulator isolado `demo-tl1-portal` (Node 24, Java 21; sem dados reais): comando de regras concluído com código 0. Exercitados negações entre turmas/papéis, vínculo concorrente, revogação, histórico explicitamente autorizado, acesso de projeção restrito, privacidade de estudo, aviso por turma e janela de resposta. Esta evidência não substitui teste da configuração publicada nem cobre, ainda, os módulos novos acoplados.
- Console Firebase: a sessão disponível pediu ingresso Google; não foi confirmada a identidade autorizada nem comparado o ruleset ativo. A produção permanece intocada.
- Drive institucional: raiz e estrutura da oferta localizaram-se; os diretórios indicados de plano/calendário e listas/grupos não retornaram arquivos acessíveis na consulta inicial. Datas, matrículas e atribuições não foram presumidas. Nenhum dado pessoal lido para publicação ou importado.
- A encenação no emulador permanece separada do site vigente. Módulos candidatos em revisão, sem ativação de configuração, QR nem mudança no SIGAA.

### Candidatos isolados e verificações de interface

- Apresentações [#4](https://github.com/fonufal/tl1/pull/4), Frequência [#2](https://github.com/fonufal/tl1/pull/2), Teoria em Voz Alta [#1](https://github.com/fonufal/tl1/pull/1) e Em questão [#3](https://github.com/fonufal/tl1/pull/3) têm propostas no repositório. Não foram promovidas às rotas vigentes.
- Base integrada: 30/30 testes de lógica e regressão; interface candidata exercitada em Chromium desktop e móvel simulado com perfis fictícios (portal, Em questão e Frequência). Isto não comprova autenticação real, geolocalização em sala nem compatibilidade com Safari iOS/Chrome Android físicos.
- Conferência HTTP no GitHub Pages: raiz, Apresentações e quiz legados, Teoria em Voz Alta e os dois endereços dos QR responderam 200. O HTTP 200 dos QR não indica presença ativa. Nenhum corte efetuado.
- Frequência: candidato administrativo com auditoria, consulta e exportação; registro automático continua bloqueado. Não foi confirmado serviço institucional para tratamento transitório de posição ou correspondência com importação SIGAA.

### Base integrada para homologação, sem corte

- [PR #5](https://github.com/fonufal/tl1/pull/5), candidato `da37a0528fa8bb91ef1e4d69374827d6482a7a21`. Integra os quatro módulos, entrada institucional, avisos restritos por turma e importação de matrículas em modo somente adicionar. As regras candidatas endurecem cadastro legado e prazo de avaliação, preservando registros. Ainda não houve comparação com as regras efetivamente publicadas.
- Firestore Emulator: suíte integrada completa terminou com código 0, incluindo legado, administração da Frequência (4 conjuntos) e Apresentações (reserva concorrente, convite de uso único, janela/voto, papéis, entregas e histórico privado). Testes Node: 30/30. Testes de interface Chromium com dados sintéticos: portal, Apresentações, Em questão e Frequência em desktop e celular emulado; Teoria em Voz Alta também tem regressão de DOM e cronômetro sem microfone. Não são testes em dispositivos reais.
- Links definitivos ainda não emitidos. Roteamento candidato, procedimento de backup e retorno, comandos e barreiras: [guia operacional no candidato](https://github.com/fonufal/tl1/blob/portal/homologacao-integrada/portal/live/OPERACAO_HOMOLOGACAO.md). Registro adicional no documento institucional existente no Drive, sem permissões alteradas.
- Próxima barreira: autenticar conta autorizada no console do projeto existente. Conferir regras ativas, autenticação Google/domínio, plano e cotas; fazer backup privado antes de qualquer alteração. Depois, contas sintéticas em duas turmas, homologação de login em Chrome/Safari/Android físicos, acesso dos papéis, conferência do SIGAA/Drive e teste geográfico em sala. Frequência automática permanece bloqueada até haver validação transitória no servidor aprovada e verificada; não publicar coordenadas ou abrir QR em produção.

## 03/12/2026 UTC — inspeção do projeto Firebase existente

Acesso ao console confirmado no Chrome já autenticado, sem alteração de conta, permissões ou configuração. Confirmados plano Spark, ingresso Google ativado e domínio `fonufal.github.io` autorizado. As regras efetivamente publicadas são **diferentes** das regras legadas da `main`: a versão ativa cobre Apresentações e administração; o arquivo do repositório também contém namespaces legados de quiz e frequência não presentes no console. Nenhum namespace V2 está publicado. Não implantar a candidata anterior integralmente: reconciliar com a regra ativa e não introduzir permissões legadas que não estavam em uso. Nenhum dado acadêmico foi consultado, exportado ou modificado.

- No candidato [`691017e`](https://github.com/fonufal/tl1/commit/691017ecbb6f0c51ed028b0469d07024aac9b432), adicionado gerador local que exige o SHA-256 da cópia inspecionada, mantém o conteúdo ativo e acrescenta somente V2. Dois testes unitários passaram: preservação seletiva e recusa de entrada alterada ou ambígua. O gerador não autentica, implanta nem aceita sobrescrever saída. A cópia e o resultado exatos não serão incluídos no GitHub.


## 02/12/2026, 21h11 (Maceió) — novos requisitos docentes

Aprovada simplificação do login: lista de e-mails por turma (individual/lote/ChatGPT), Google identifica automaticamente a única turma ativa sem campos, confirmação ou escolha adicionais. Autorização exata no backend permanece obrigatória. Curso e leituras deve registrar a aula efetivamente ministrada por turma e apresentar PDF final dos slides imediatamente abaixo da descrição, publicado após envio docente aqui ou no admin, com armazenamento e acesso privado no Drive. As especificações prevalecem sobre versões anteriores. Incorporar ao candidato integrado antes da homologação; esta atualização é documental, não afirma implementação, deploy ou testes desses requisitos.

- Foi conferido o Firestore padrão e não havia coleções V2 na listagem da raiz. Foram preservadas no Drive institucional, em pasta restrita, a cópia exata das regras ativas e a candidata reconciliada. A integridade dos dois arquivos foi conferida por SHA-256. Nenhum registro de estudantes foi aberto ou incluído nos arquivos.
- Candidata reconciliada: repetidos no emulador os testes do namespace central, Frequência e Apresentações, todos aprovados. [Teste de paridade](https://github.com/fonufal/tl1/commit/0126715a062c03b730e35362902856ab94ccf281): recompilação da origem e 11 cenários sintéticos comparados, respostas iguais nos caminhos V1 amostrados e V2 bloqueado sem configuração. Isso é evidência de retorno disponível e preservação do legado, não autorização para substituir os fluxos atuais antes dos testes reais.

- Reabertura da aba de regras: a impressão digital ativa continuava idêntica à cópia privada, depois dos testes. O console oferece o simulador de regras antes da publicação; nenhum rascunho foi alterado no console, nenhuma versão foi publicada, nenhuma configuração foi ativada e nenhum QR foi alterado.

- No Chrome já autenticado, a candidata reconciliada foi conferida antes e depois de inserida no editor por SHA-256. O simulador do console recusou as duas leituras sem autenticação, em identificadores fictícios V1 e V2. A tela indicava alterações não publicadas. Nenhum documento de produção foi aberto, nenhum QR ou parâmetro foi alterado.

### 02/12/2026, 21h19 (Maceió) — regras ativas, portal novo desativado

A versão reconciliada foi publicada uma única vez no Firestore padrão do projeto existente. Após recarregar a página de regras em outra aba, a versão apareceu marcada como ativa; a impressão digital SHA-256 coincidiu integralmente com o arquivo reconciliado verificado no Drive. Evidência confirmada em 03/12 às 00h20 UTC. A versão conserva a íntegra das regras V1 ativas; acrescenta V2, que continua desativado sem configuração. Nenhum documento foi criado ou alterado, nenhuma funcionalidade foi liberada, e as interfaces, o GitHub Pages, o SIGAA e os QR vigentes não foram alterados. A cópia privada das regras anteriores permanece verificada para retorno.

Próximas etapas: incorporar a simplificação do login e a publicação dos slides finais por turma previstas no roteiro atualizado; validar permissões e regressões com a nova candidata antes de qualquer ativação, e homologar o piloto com contas e aparelhos reais. Esta publicação é uma etapa técnica, não a homologação do portal.

### 03/12/2026 UTC — requisitos recentes no candidato integrado

- [PR #5, commit `19a1412`](https://github.com/fonufal/tl1/commit/19a141203ef99d1d24afd4ea2468feaa1c003579): uma única turma ativa por oferta é determinada pelo e-mail Google verificado e pelo índice privado. Endereço explicitamente autorizado fora do domínio institucional é aceito; turma a partir de URL não substitui vínculo. Administração individual e em lote com prévia, histórico, transferência e revogação auditados; nomes/matrículas opcionais. O candidato atualizado dispensa escolha de turma nos fluxos discentes; históricos autorizados permanecem separados.
- Curso e leituras ganhou rascunho versionado, edição por turma ou TODAS, registro da aula ministrada e publicação após término; variante específica não é sobrescrita pela referência comum. O PDF restrito aparece logo abaixo da descrição. Nenhum PDF real foi publicado: download, controle real de permissões/retirada no Drive e entrada completa pelo ChatGPT permanecem a confirmar. A importação privada de metadados pelo painel é a alternativa candidata enquanto não houver escrita autenticada homologada pelo chat.
- Passaram 18 cenários Node (núcleo, cadastro e aulas), três perfis de teste Chromium no portal e três cenários de navegação em Em questão/Frequência (desktop e móvel emulado). O emulador aprovou a versão reconciliada com a regra V1 arquivada: e-mail externo autorizado sem nome, recusa de vínculos divergentes e escrita sem autorização, privacidade dos registros, Frequência, Apresentações, aulas com rascunhos/variantes/prazos/revogação e paridade V1. Não foram usados dados de estudantes, e esses testes não são teste físico ou teste de download real.
- As regras **atualmente publicadas** ainda são as da release aditiva anterior, com o portal desativado e sem configuração V2. Os novos requisitos do PR aguardam piloto controlado. Não houve alteração nas rotas produtivas ou nos QR.

### 03/12/2026 UTC — critérios do piloto com duas contas Google

O docente confirmou: duas contas de teste sem privilégios administrativos, sem contas de estudantes reais. Preparação e ensaios sintéticos seguem antes de qualquer pedido de autenticação. Critérios adicionais: vínculo automático, nenhum formulário/confirmação depois do login, sessão compartilhada, histórico individual após sair e entrar em outro dispositivo, cadastro administrativo a partir apenas de lista de e-mails, e isolamento por turma também por URL direta (conteúdos, PDFs e resultados). Verificar publicação, troca e download de PDFs distintos, com descrição efetivamente ministrada própria de cada turma.

Na saída do piloto, desativar os vínculos de teste e retirar materiais fictícios das interfaces reais, preservando evidências sanitizadas e o histórico dos ensaios. Não misturar configuração, dados ou permissões do piloto com turmas ativas. Nenhuma alteração em Firebase, Drive, SIGAA ou QR foi feita neste início do novo ciclo. Referência técnica: [cotas e faturamento do Firestore](https://firebase.google.com/docs/firestore/pricing): um banco adicional exigiria mudar o faturamento, portanto não é opção no Spark.

#### Preparação técnica, sem acesso às turmas reais

- No [PR #5, revisão `13fadb6`](https://github.com/fonufal/tl1/commit/13fadb648274ac62c5b24aa6ee853c7c7874f485), adicionados roteiro de aceite/revogação, pacote estático isolado e validação de oferta fictícia com prazo. O pacote não contém dados, PDFs ou configurações de turma. Nesta revisão, 43 testes Node passaram. A interface central passou em quatro perfis sintéticos no Chromium. O SDK real no emulador Auth/Firestore confirmou lote de 25 apenas e-mails, repetição idempotente, tentativa de dupla matrícula rejeitada, revogação e expiração. Foi corrigida uma leitura atrasada de resultados no Em questão que podia aparecer após troca de sessão.
- Nos ensaios de módulos com SDK real e duas identidades Google **sintéticas**, confirmou-se uma sessão para as cinco rotas e a persistência das avaliações de Apresentações e resultados de Em questão em contextos independentes. O teste de aulas no emulador confirmou variantes distintas, troca de versão mantendo a outra turma e negação cruzada. Isso não substitui OAuth real nem aparelhos físicos.
- Três PDFs fictícios foram conferidos (uma página, identificadores de versão e hashes distintos) e reservados em área restrita do Drive institucional. As permissões seguem apenas do proprietário e nenhum URL direto anônimo devolveu bytes do PDF. Falta provar download autorizado, bloqueio da outra conta e bloqueio após remoção nominal do leitor.
- Esta revisão acrescenta somente a rota técnica `_piloto-tl1/` ao pacote do GitHub Pages, além deste registro. O piloto continua desativado no Firebase, sem configuração V2 e sem contas de teste vinculadas; não declarar a prévia disponível antes de confirmação pelo próprio Pages. Não houve ativação dos QR nem alteração de ferramenta legada ou do SIGAA.

#### Prévia publicada e verificada, ainda sem habilitação

- Commit de prévia `9f6b699`: [entrada técnica isolada](https://fonufal.github.io/tl1/_piloto-tl1/portal/acesso/) retornou HTTP 200; o HTML, o módulo de cadastro e o módulo de Em questão comparados têm bytes idênticos aos arquivos preparados. Raiz, Apresentações legadas, quiz legado, Teoria em Voz Alta e os dois endereços fixos de QR responderam 200. Não houve substituição. Os QR continuam desativados para registro automático.
- O rerun integrado (SDK/Auth/Firestore emulados, dados fictícios) concluiu com código 0: sessão nas cinco interfaces; persistência de Apresentações em navegador independente após reentrada; negação pelo Firestore e pela interface; resultados de Em questão, restrição de detalhes e ausência de vazamento ao alternar contas. A paridade V1 da candidata reconciliada e negação V2 sem configuração passaram novamente. Curso confirmou A-v2 no lugar de A-v1, versão B preservada, versão anterior privada e negação cruzada ao consultar conteúdo. A revisão de teste integrada está no [PR #5](https://github.com/fonufal/tl1/pull/5).
- Nova candidata de regras recomposta da cópia privada original, com expiração de piloto, armazenada apenas no Drive institucional restrito e conferida por SHA-256. Não publicada: o Chrome autorizado no Mac estava indisponível na reconexão. Última release ativa verificada conserva V1 e permanece sem configuração V2. Nenhuma conta, papel ou permissão discente foi criado; os três PDFs continuam privados. Próximo passo: retomar Chrome autorizado, validar/implantar regras sem ativação, cadastrar somente dois e-mails especificamente indicados e acompanhar autenticação Google e testes em perfis/aparelhos reais. Frequência geográfica continua à parte, bloqueada até validação transitória e teste físico.

### 03/12/2026 UTC — contas indicadas, conferência de acesso

Dois endereços Google foram indicados pelo docente em conversa privada; não são registrados neste repositório. Antes de vincular, conferir de forma individual se algum já atua no projeto como administrador ou equipe ou possui vínculo acadêmico; não substituir nem rebaixar permissões existentes para adaptar o piloto. As regras permanecem sem configuração de turma de teste até essa verificação. Revisão adicional aberta para isolar o histórico de Teoria em Voz Alta do piloto tanto no navegador quanto no Firestore, de modo que registros fictícios não apareçam mais tarde na interface real. Nenhum vínculo de conta, acesso a arquivo, histórico ou QR foi alterado nesta etapa.

- Chrome autorizado reconectado. O Firestore padrão continuava sem configuração V2 e a origem da release anterior coincidiu com o hash privado. A candidata testada, com prazo de piloto, foi publicada uma vez. Após abrir as regras em outra aba, releitura confirmou SHA-256 idêntico ao arquivo privado e nenhuma alteração pendente. As regras legadas foram preservadas. Nenhum documento, vínculo, flag, papel, arquivo ou QR foi alterado; o piloto continua fechado. A verificação nominal das contas e o isolamento adicional de Teoria em Voz Alta são pendências antes de habilitar.

- Conferência nominal concluída: as duas contas indicadas existem no Firebase Authentication, nenhuma tem o documento individual de administrador do portal e nenhuma aparece como principal IAM direto do projeto. Não havia coleção V2 de papéis. A conta separada já autorizada para operação tem o papel de proprietário do projeto e o registro ativo de administração no portal. Não foram usados acessos de estudantes nem alterados papéis, permissões, documentos ou vínculos. Sem publicação de e-mails/UIDs. Próximo: confirmar isolamento local e remoto de Teoria em Voz Alta, depois preparar a oferta fictícia para login assistido.

- [PR #9 integrado ao candidato](https://github.com/fonufal/tl1/commit/e3f6a346ba4051b3af74e075a50e7d00dae65d40): o histórico do piloto de Teoria em Voz Alta ganha armazenamento separado no navegador e no Firestore, por turma/conta, sem mover, copiar ou apagar os históricos normais. Testes de Chromium na mesma origem (duas rotas, sem autenticação real), regras em emulador (propriedade, turma, revogação, expiração e retorno após desativação) e regressão da release legada passaram. Somente os arquivos correspondentes da rota isolada foram atualizados neste commit, além deste registro. A publicação efetiva do frontend e a nova release ativa devem ser conferidas antes da habilitação. O Chrome institucional confirmou também que o PDF fictício de exemplo permanece restrito ao proprietário e que a sessão atual pode gerenciar compartilhamento. Nenhuma permissão de PDF foi concedida.

- Publicação técnica confirmada: o Pages devolveu HTTP 200, MIME JavaScript e bytes idênticos para os quatro módulos alterados somente na prévia (`35353dc`). Às 06h39 de 03/12, horário de Maceió, o Firestore passou a usar a release de isolamento: origem ativa antiga e candidata conferidas antes da publicação, nova versão relida em outra aba com SHA-256 idêntico e sem rascunho pendente. Nenhuma turma real, conta, permissão de PDF ou QR foi alterada. A oferta de teste ainda não está habilitada.

- As duas turmas fictícias foram criadas e conferidas nominalmente no Firestore, apenas com rótulo, identificador da oferta de teste e estado. A configuração V2 ainda não existia nesta verificação. Nenhum vínculo, conta autenticada, PDF liberado ou operação de turma real foi registrada.

- Configuração inicial de piloto persistida com `enabled=false`, limitada às duas turmas fictícias, e prazo lido do Firestore de 04/12/2026 às 07h30 em Maceió (10h30 UTC). O Chrome do Mac desconectou antes de qualquer habilitação ou gravação de matrícula. Não houve tentativa de login de estudante, alteração de arquivo ou permissão no Drive, ou liberação de QR. Conferir novamente a configuração e o prazo no console ao reconectar, antes de habilitar apenas o piloto e cadastrar os dois endereços pelo painel docente.

### 03/12/2026 UTC — retomada do piloto publicado

- Chrome autorizado reconectou. Conferida a regra ativa de isolamento, as duas turmas exclusivamente fictícias e o prazo de 04/12/2026 às 07h30 de Maceió (10h30 UTC). Alterado e relido apenas `enabled` da configuração isolada. Nenhuma rota acadêmica vigente, turma real, lançamento, avaliação ou QR foi alterado.
- Os dois PDFs iniciais fictícios receberam leitura nominal individual, apenas para a conta indicada à respectiva turma, sem notificações. Permissões relidas: só proprietário e o leitor esperado em cada arquivo, sem acesso público/domínio/grupo; versão de substituição ainda restrita ao proprietário. Os três hashes coincidem com os validados. Isto é verificação das permissões, ainda não teste de download ou negação em sessão real. Foi programada uma conferência de encerramento após o prazo para remover acessos remanescentes sem apagar evidências.
- Cadastro no painel e autenticações Google reais ainda em execução. Não declarar aceite ou conclusão até confirmar entrada, isolamento, troca de PDF e regresso do histórico em aparelhos distintos.
