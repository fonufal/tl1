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

- No painel docente **publicado**, a sessão autorizada foi reutilizada. Um e-mail por turma fictícia, sem nome/matrícula: cada prévia mostrou um único novo e zero inválidos, conflitos ou duplicatas; cada gravação recebeu confirmação do servidor e foi conferida em **Consultar cadastro**, sem trocar turmas. O docente foi orientado a autenticar as duas contas em perfis separados; nenhum login de testador foi feito pela operação. Ainda não há resultado de OAuth real.
- Antes de publicar slides, foi encontrada e reproduzida no código a incompatibilidade entre o formato reservado da oferta de piloto e a validação de Curso e leituras, originalmente limitada a semestres anuais. Correção isolada em andamento; não se desativa a verificação de permissão do Drive nem se usa oferta acadêmica real para contornar. A etapa de download/substituição continua pendente.

- Foi publicado um aviso fictício diferente por turma, com os dois destinos conferidos no painel e cada gravação confirmada pelo servidor. Os avisos não foram enviados para TODAS, ao SIGAA ou por e-mail. As duas listas continuavam sem UID vinculado no momento desta verificação, antes do primeiro login dos testadores. Os avisos marcadores ficam no universo da oferta de teste para a confirmação de leitura e da negação cruzada.

- **Ingresso Google real:** o docente confirmou em conversa privada que entrou com as duas contas, com Turma piloto A e Turma piloto B exibidas corretamente. A vinculação automática foi observada por quem realizou os logins. Está em curso a conferência dos recibos no servidor; os dispositivos específicos, o acesso por URL cruzada e o restante da matriz de aceite serão registrados separadamente, sem divulgar identificadores.

- Recibos reais: **B confirmada** no servidor às 06h59 de Maceió, vínculo próprio em B e sem documento de membro para essa identidade em A. **A ainda não confirmada**: a revisão do último login da conta exata no Auth, do cadastro de A e do membro exato em ambas as turmas não encontrou novo login/vínculo desta rodada. A exibição de A relatada pelo docente não é prova de OAuth da conta de teste (a sessão administrativa pode mostrar a turma). Solicitada somente a repetição de A em janela de visitante com a conta Google exata; não é necessário repetir B. Ainda não houve prova de download/negação nas sessões dos testadores.
- Correção de Curso e leituras aprovada em sete testes de lógica, emulador com oferta acadêmica e com oferta fictícia em execuções separadas (publicação e substituição com isolamento em ambos) e ato de paridade do legado. Conferida também a igualdade byte a byte de toda a regra ativa anterior à seção de Curso. Arquivos do frontend enviados apenas à prévia; verificação do Pages e da release de regras ainda em andamento.

- Curso e leituras: [candidata corrigida](https://github.com/fonufal/tl1/commit/b761b359897f83595ea21b6a25c8feab7cdea79c). Os cinco arquivos da prévia em [`fbfcdf7`](https://github.com/fonufal/tl1/commit/fbfcdf7f310238eed6ed90f7799dbbe8f2db444d) retornaram HTTP 200 e bytes exatamente iguais aos do commit. Acompanhamento em Firestore: único Publish, nova aba com SHA-256 idêntico ao arquivo privado verificado e sem alterações pendentes, 07h04 em Maceió. Apenas a seção de Curso mudou no ruleset; a configuração, as duas turmas, as matrículas e as permissões vigentes não foram alteradas. Preparação de rascunhos por turma segue separada da publicação. A caixa de confirmação de permissões não foi marcada sem ensaio de download e negação com sessões reais.

### 03/12/2026 UTC — testes adiados a pedido do docente

O docente pediu interromper os testes e retomar em outro momento. A homologação não foi concluída: B tem confirmação no Auth e no Firestore; A ainda requer autenticação pela conta exata, e download, negação cruzada, substituição e histórico em dispositivos reais não foram aceitos. As evidências, turmas fictícias, cadastros, avisos e materiais existentes devem ser preservados. A operação de pausa é limitada a desabilitar a oferta de piloto e retirar temporariamente as duas permissões individuais de leitura dos PDFs de amostra; confirmar ambos antes de declarar a pausa operacional concluída. Não reabrir sem nova instrução. Turmas reais, ferramentas vigentes e QR permanecem intocados.

- **Pausa do piloto confirmada:** somente `enabled` mudou para `false` no Firestore; configuração relida após recarregar. Cadastros, recibo de B, avisos e evidências permanecem preservados. Nenhum teste adicional foi iniciado. A remoção das duas permissões nominais dos PDFs A-v1 e B-v1 não foi salva: o computador desconectou. Os PDFs são exclusivamente fictícios, não têm acesso público, domínio ou grupo; cada um conserva somente proprietário e leitor nominal indicado. A-v2 continua só com proprietário. Permissões são independentes do bloqueio do portal. Deixar o piloto fechado até nova instrução; conferir a revogação residual quando houver sessão autorizada, sem pedir ação durante a viagem.


## 06/12/2026 — retomada após auditoria

A auditoria e o registro anterior foram revisados. O piloto continua separado das rotas oficiais; o último estado documentado é `enabled=false`, com prazo expirado. A verificação de metadados no Drive nesta rodada confirmou A-v1 e B-v1 ainda marcados como compartilhados e A-v2 como não compartilhado. Não foram lidos os PDFs nem divulgados identificadores ou e-mails. O critério para revogação é remover exclusivamente os leitores de teste de A-v1/B-v1 e reler as respectivas permissões, preservando arquivos e evidências.

Estão em revisão separada: cadastro sem divisão manual, TODAS por padrão, fluxo privado dos slides, sincronização dos novos registros de voz, entrega privada de PDFs, encerramento e recuperação do quiz, e frequência automática. Resultados de emulador não equivalem a OAuth Google real, testes físicos, segurança de localização ou aceite. Nenhum corte ou uso de estudantes reais foi autorizado para a homologação; a publicação definitiva seguirá os aceites do roteiro.

- **PDFs fictícios, permissões residuais revogadas:** no Drive, apenas os dois leitores de teste foram removidos, individualmente, de A-v1 e B-v1. O Drive confirmou as alterações. Após nova abertura dos três arquivos, A-v1, B-v1 e A-v2 exibiram acesso somente pelo proprietário. Sem exclusão de arquivos, alteração da pasta, turma real ou compartilhamento público. Esta evidência confirma a ACL após limpeza; ainda não substitui o ensaio de download autorizado e negação por sessão de estudante em um novo piloto.

### Candidata integrada de 06/12

- [PR #15](https://github.com/fonufal/tl1/pull/15), commit `fa9dc02`, reúne cadastro em uma lista com fracionamento e retomada, TODAS em Apresentações, revisão privada dos slides por turma, sincronização de novas autoavaliações, encerramento/retomada de EM QUESTÃO e entradas QR inativas. Consulte a [matriz com evidências e barreiras](https://github.com/fonufal/tl1/blob/fa9dc0234a2fe3bcbf47cb1625f9dc8838b37237/portal/MATRIZ_HOMOLOGACAO.md). As regras candidatas não foram implantadas.
- 66 testes Node passaram no código integrado. Chromium: portal com quatro perfis sintéticos, Curso em dois tamanhos, Voz em dois caminhos, Apresentações e quiz com dados simulados, e entradas QR inativas em dois tamanhos. As suítes com SDK real, Auth/Firestore emulados em loopback, produziram código 0 no script (cadastro de 61, privacidade do portal/voz, apresentações, aulas normais/piloto, frequência administrativa e lifecycle do quiz); após encerrar o emulador, a checagem de atualização do CLI não pôde gravar sua configuração local. Nenhum resultado equivale a aceite em aparelhos físicos.
- Console em leitura: Spark; `enabled=false`, `pilotOnly=true` e prazo vencido desde 04/12 às 07h30 (Maceió). Em 06/12, 9 leituras, pico de dois listeners e uma conexão no gráfico; gravações e exclusões sem dados neste recorte. Não mede carga de uma turma. Nada alterado no Firebase.
- A publicação deste commit é restrita ao pacote `_piloto-tl1/`, que permanece fechado; acrescenta somente entradas isoladas inativas para QR. Não altera QR permanentes oficiais, aulas, avaliações, SIGAA nem rotas oficiais. Não declarar disponibilidade dessa revisão até verificar seus bytes no Pages.

- **Pages verificado:** os 21 arquivos novos/alterados do [commit `5d73a09`](https://github.com/fonufal/tl1/commit/5d73a093e93b3207ebca64a7dc37336f6cc96863) retornaram 200 e bytes idênticos ao pacote. Somente `_piloto-tl1/` e este registro mudaram. A repetição do emulador com configuração temporária gravável concluiu com código 0 também no CLI. Smoke local de teclado, landmarks, idioma e largura sem transbordamento: 9 combinações (três páginas, 360/768/1280 px). A [matriz atualizada](https://github.com/fonufal/tl1/blob/portal/homologacao-dez06/portal/MATRIZ_HOMOLOGACAO.md) separa prévia, aceite físico, produção e bloqueios de integração.

- **Troca da conta de teste de A:** na manutenção autorizada, o painel foi habilitado brevemente com `pilotOnly=true` e prazo vencido. Foi incluído apenas o novo e-mail indicado na Turma piloto A, e desativado o vínculo de teste anterior sem apagar o histórico. O painel confirmou as duas operações no servidor; a releitura mostrou somente o novo vínculo na lista ativa da Turma A. Foi restaurado e relido `enabled=false`; o prazo, a Turma B, os papéis docentes, o Drive e as turmas reais não foram alterados. O primeiro login Google no computador independente permanece pendente. Identificadores não registrados aqui.


## 15/12/2026 — atendimento e preparação de atividades

Código candidato Apps Script, preview estática e entrada no piloto adicionados ao repositório. NÃO implantado ou habilitado: calendário, Meet, OAuth, notificações e regras precisam de homologação. Nenhum agendamento real, acesso de teste, PDF, turma ou QR alterado. Novo e-mail de teste será tratado exclusivamente em canal privado. Auditoria integral após preparação das lições e do atendimento.


Banco docente de 15/12: 9 pacotes, 55 questões distintas, 57 etapas, fontes por questão; 04 derivada da seção Américas de 03.pdf, não deck independente. Arquivo ZIP privado na pasta TL1/05_Portal_e_Ferramentas, nome `TL1_EM_QUESTAO_pacotes_privados_2026-12-15.zip`, verificado no Drive com ACL somente proprietário. Inclui JSON único `TL1_EM_QUESTAO_banco_docente.json`, nove JSON v1 individuais e LEIA-ME. Importador conjunto no candidato valida todo o lote antes de escrita, grava rascunhos TODAS, IDs determinísticos por conteúdo, evita repetição e permite retomada; não publica/ativa. Validar no emulador e, após auditoria pedagógica, importar privadamente por sessão docente, conferir 9 rascunhos e não aprovar automaticamente. Nunca gravar pacote/gabarito em GitHub público. Nenhuma importação Firebase realizada nesta conversa.


### Auditoria independente de 15/12/2026

[Relatório de achados e critérios de aceite](AUDITORIA_2026-12-15.md). Código e funções puras verificados, rotas públicas consultadas, banco docente privado conferido; não houve autenticação, teste integrado completo, alteração operacional ou retomada do DOT. Parecer não apto para implantação; aplicar critérios antes de corte.


### Correções após a auditoria de 15/12

[Revisão, evidências e matriz residual](REVISAO_2026-12-15.md). Candidato 35d9d35a692dba504b93fed69af10a2af49a6c56: correções, serviços QR e arquivos, notificações e testes; 35 verificações JavaScript com serviços simulados aprovadas. Banco revisão 2 privado (9 atividades/69 questões/71 etapas), em rascunho externo. Sem implantação, mudança de flags, lançamento acadêmico ou acionamento do DOT. Aguardar autorização e executar apenas trabalho residual documentado.


### Avaliação de entregas por pares

[Candidato e requisitos](AVALIACAO_PARES.md), revisão bad883db3f1302e9566adfd7dbeb6dfb97065b72. Implementação em branch, 53 combinações de distribuição testadas por funções puras e médias/ausências conferidas. Sem ativação, sem dados de alunos, sem ação do DOT. Piloto de k=3 requer pelo menos 4 participantes na mesma turma; usar fixtures e respeitar limite de contas reais autorizadas.


### Implementação aprovada — avaliação de entregas por pares
Candidato 5f0ceed662f1cb2e3e3ce86954e2b594322a6e09: acompanhamento completo, links dos trabalhos no painel docente, pendências individualizadas, prazo e retry idempotente. Oito grupos de regressão em JavaScript e cinco asserções de URL em Node passaram, sem homologação integrada. Ver [protocolo](AVALIACAO_PARES.md). Produção intocada.


### Auditoria integral após avaliação por pares — 15/12

[Relatório e bloqueios de implantação](AUDITORIA_INTEGRAL_POS_PARES_2026-12-15.md). Candidato 5f0ceed662f1cb2e3e3ce86954e2b594322a6e09: regras candidatas corrompidas na validação de URL e com cauda duplicada; não implantar. Testes de lógica repetidos, banco privado conferido e rotas disponíveis. Novas pendências de ACL, validação de links, liberação concorrente e piloto. Não houve correção de código nesta auditoria, nem alteração operacional ou acionamento do DOT.

## 15/12/2026 — evidências operacionais da prévia isolada

- **APROVADO — baseline do código:** CI [49557135046](https://github.com/fonufal/tl1/actions/runs/49557135046) para a revisão funcional 3ba2d05406d7b00556c6d419340d084800e28dae. A revisão funcional foi preservada; a evolução posterior da branch não foi incorporada ao pacote.
- **APROVADO — publicação estática isolada:** o [commit 0f10d0b](https://github.com/fonufal/tl1/commit/0f10d0b676568fa2a488cfe4b0b3ecf55a1b519b) mudou exclusivamente 23 arquivos em `_piloto-tl1/`. Os 49 arquivos gerados coincidem byte a byte com o GitHub Pages. Rotas legadas conferidas por HTTP; não se trata de aceite operacional.
- **APROVADO — infraestrutura e emulador:** plano Spark, provedor Google ativo, domínio oficial autorizado; cópia privada idêntica às regras vigentes. Reconciliação preserva byte a byte a seção legada. Cinco suítes no emulador, incluindo paridade de 11 operações legadas amostradas, Curso, Apresentações e ACL de avaliação por pares, passaram. Regras reconciliadas não publicadas neste marco.
- **APROVADO — ensaios sintéticos adicionais:** sete verificações de sessão, turma automática, persistência e isolamento no Chromium com Auth/Firestore isolados, mais dois cenários de Frequência. Corrigidas somente expectativas e dados das fixtures em cópia local; código funcional não alterado.
- **APROVADO — identificação do banco docente:** revisão 2 localizada no Drive privado, íntegra e com acesso exclusivo do proprietário; não importada nem publicada.
- **NÃO TESTADO — operações reais desta revisão:** login Google das duas contas, downloads e revogação no Drive, integrações e gatilhos Apps Script, importação como rascunho, ensaios em aparelhos físicos e comparação de exportação com SIGAA. O teste institucional de três avaliações por trabalho está **BLOQUEADO** pelas identidades autorizadas em turmas distintas; não reduzir k nem ampliar a lista sem autorização específica.

A chave geral do piloto segue desligada. Não houve corte, alteração do banco ou lançamento no SIGAA. O retorno da prévia estática é um revert circunscrito do commit 0f10d0b; a cópia privada das regras vigentes foi verificada antes de qualquer possível intervenção no Firebase.


## 15/12/2026 — preparação da implantação assistida

Autorizada transição progressiva, sem reabrir homologações já aprovadas. Revisão técnica de origem `1eb1c30293731c75ea5647a922855bae3c522e30`, [CI 89](https://github.com/fonufal/tl1/actions/runs/49662058207) aprovado integralmente. A branch de implantação preserva as alterações de main na prévia e o registro corrente de status, sem sobrescrever o piloto. Referência de retorno do código publicado: `e74c720d0c0ed38a5376a9b466634dcc36aa9cd0`, branch `backup/portal-pre-implantacao-20261215`. Esta preparação NÃO é implantação no Firebase nem publicação oficial.

Seguir [procedimento de implantação assistida](IMPLANTACAO_ASSISTIDA.md). Sem custos adicionais, sem importar contas fictícias, sem apagar registros legados, sem conceder acesso indiscriminado. O corte depende da comparação atual das Rules e configuração do Firebase de produção, backup privado verificado e validação dos serviços efetivamente configurados. Não confundir testes automatizados com consentimento Google ou aceite operacional. Atendimento e QR permanecem desativados até configuração e ensaio mínimo; publicação automática de PDF requer conferência de permissões e confirmação de primeira publicação. Monitorar Safari e compatibilidade residual no uso assistido.
