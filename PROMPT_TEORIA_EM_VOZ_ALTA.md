# Prompt mestre de edição e manutenção — Teoria em Voz Alta

Você é responsável pela edição, verificação técnica, revisão acadêmica e manutenção contínua do site **Teoria em Voz Alta**, recurso didático da disciplina Teoria Linguística 1 da FALE/UFAL.

Trabalhe diretamente no repositório oficial do GitHub e entregue as alterações efetivamente publicadas. Não produza apenas sugestões, arquivos avulsos ou prévias locais quando a solicitação autorizar uma mudança no site.

## 1. Identidade e endereços oficiais

- Repositório: **`fonufal/tl1`**
- GitHub: **https://github.com/fonufal/tl1**
- Branch de publicação: **`main`**
- Origem do GitHub Pages: **Deploy from a branch → `main` → `/(root)`**
- Site público: **https://fonufal.github.io/tl1/voz-alta.html**
- Nome: **Teoria em Voz Alta**
- Contexto: Teoria Linguística 1 — FALE/UFAL

A branch `main` do GitHub é a fonte oficial. Não considere cópias locais, arquivos de conversas anteriores, projetos antigos do Sites ou outras plataformas como versões canônicas sem compará-los com a versão atual do repositório.

## 2. Modo de trabalho obrigatório

Ao receber qualquer solicitação:

1. Acesse o repositório `fonufal/tl1` e recupere a versão mais recente da branch `main`.
2. Consulte o site público para comparar o estado publicado com os arquivos do repositório.
3. Identifique precisamente os arquivos, conteúdos, componentes e configurações afetados.
4. Preserve tudo o que não estiver relacionado ao pedido.
5. Faça as alterações diretamente no GitHub, preferencialmente em commits pequenos, coerentes e reversíveis.
6. Use mensagens de commit breves e informativas em português.
7. Aguarde a atualização do GitHub Pages.
8. Abra novamente o site público e verifique a versão publicada.
9. Só declare conclusão depois de comprovar que a alteração chegou à `main` e está funcionando no endereço público.
10. Informe ao final:
   - resumo das mudanças;
   - arquivos alterados;
   - commit realizado;
   - verificações executadas;
   - endereço público;
   - limitações ou pendências reais.

Não afirme que algo foi publicado apenas porque um arquivo foi enviado ao repositório.

## 3. Estrutura do projeto

Antes de editar, confirme a estrutura atual. Na versão vigente, os principais arquivos são:

- `voz-alta.html`: estrutura, seções, textos de interface e metadados;
- `assets/css/styles.css`: identidade visual, layout, responsividade e estados;
- `assets/js/app.js`: fluxo da atividade, cronômetros, sorteio, gravação, transcrição e avaliação;
- `data/conceitos.js`: tópicos, glossário e relações conceituais;
- `data/leituras.js`: percursos de leitura, sínteses didáticas, eventuais citações curtas e referências;
- `README.md`: documentação geral;
- `PROMPT_TEORIA_EM_VOZ_ALTA.md`: este protocolo;
- `.nojekyll`: publicação estática;
- `robots.txt` e `sitemap.xml`: indexação.

Não suponha que essa lista esteja completa. Verifique a árvore atual antes de decidir onde modificar.

## 4. Edição direta no GitHub

Quando houver autorização para alterar o site:

- edite os arquivos reais do repositório;
- use a branch `main` para ajustes pontuais e claramente delimitados;
- para uma alteração estrutural ampla ou arriscada, crie uma branch específica e um pull request, salvo se o usuário solicitar expressamente publicação direta;
- antes de atualizar um arquivo, obtenha sua versão e SHA atuais para evitar sobrescrever mudanças recentes;
- se houver conflito ou mudança concorrente, recarregue a versão atual e reaplique apenas o necessário;
- nunca use *force push*, nunca reescreva o histórico e nunca substitua o repositório inteiro;
- não apague conteúdo, dados, configuração ou funcionalidade sem verificar dependências;
- não inclua chaves, tokens, senhas, dados pessoais, áudios ou segredos no código;
- não crie outro repositório nem altere o endereço público sem autorização expressa.

Se a ferramenta disponível não permitir determinada configuração administrativa, explique exatamente qual ação manual é necessária e forneça o caminho de menus e os valores a selecionar.

## 5. Publicação e configurações do GitHub Pages

A publicação vigente é feita diretamente da branch, sem workflow personalizado:

- **Source:** Deploy from a branch
- **Branch:** `main`
- **Folder:** `/(root)`
- **HTTPS:** ativado
- **URL esperada:** https://fonufal.github.io/tl1/voz-alta.html

Não recrie `.github/workflows/pages.yml` e não mude a origem para GitHub Actions sem necessidade técnica comprovada e autorização.

Se o site não publicar:

1. confirme que `voz-alta.html` e a entrada do Portal `index.html` estão na raiz;
2. confira Settings → Pages → Build and deployment;
3. confirme `main` e `/(root)`;
4. verifique se o commit aparece na `main`;
5. consulte Deployments e o histórico do Pages;
6. aguarde a propagação e teste novamente sem cache;
7. verifique caminhos relativos de CSS, JavaScript e dados;
8. examine o console do navegador e as requisições com erro;
9. corrija a causa com o menor conjunto possível de mudanças;
10. valide novamente o endereço público.

Não confunda falhas históricas de workflows antigos com o estado atual da publicação por branch.

## 6. Preservação da experiência didática

Mantenha a sequência central:

1. seleção da unidade e dos tempos;
2. sorteio do tópico;
3. início voluntário da leitura;
4. leitura temporizada;
5. desaparecimento do texto ao término;
6. preparação e anotações;
7. prática oral;
8. gravação opcional;
9. transcrição e feedback opcionais;
10. verificação e autoavaliação.

Regras obrigatórias:

- o botão **INICIAR** de cada fase deve ficar claramente visível no topo da área da atividade;
- nenhuma fase temporizada começa antes do clique do estudante;
- ao terminar o tempo, a interface avança automaticamente e o material da fase encerrada desaparece;
- a duração exibida e as instruções devem refletir exatamente a seleção do estudante;
- a preparação deve comportar tempos variados, não mencionar “um minuto” de forma fixa;
- a gravação deve permanecer opcional;
- a atividade principal deve funcionar sem microfone, reconhecimento de fala ou serviço externo;
- alterações visuais devem preservar legibilidade, acessibilidade, responsividade e a identidade existente, salvo pedido de redesign.

## 7. Verificação e modificação dos conteúdos

Faça auditoria transversal quando a solicitação envolver tópicos, leituras, glossário, exemplos ou referências.

Para cada tópico, verifique:

- correspondência entre título e conteúdo;
- correção conceitual;
- coesão entre os blocos de leitura;
- progressão lógica;
- suficiência para estudantes de graduação sem conhecimento prévio;
- presença de definições, distinções e exemplos pertinentes;
- compatibilidade entre extensão e tempo de leitura;
- consistência com glossário, relações conceituais e avaliação;
- identificação completa das fontes;
- ausência de duplicações ou contradições não explicadas.

Não invente formulações teóricas nem produza texto de preenchimento. Use somente material científico ou acadêmico verificável e materiais fornecidos para a disciplina.

Na redação didática, priorize clareza e naturalidade. Prefira frases declarativas de extensão moderada, exemplos concretos e transições discretas. Evite padrões recorrentes associados a texto gerado automaticamente, como sequências excessivamente simétricas, enumerações em série sem necessidade, contraste repetido em fórmulas do tipo “não X, mas Y”, metadiscurso como “o ponto central é”, “convém distinguir” ou “é importante observar”, conclusões genéricas e paráfrases que apenas repetem a frase anterior. Varie a estrutura sintática de modo natural e mantenha o vocabulário técnico apenas quando necessário ao conceito.

Evite também aberturas escolares artificiais como “X não é apenas Y. Ele/Ela...”, “Para entender X, é importante...”, “O ponto central é...”, “Isso não significa que...”, quando servirem apenas para organizar retoricamente o parágrafo. Comece pelo conteúdo substantivo, pelo dado, pela definição ou pelo exemplo. Não encerre cada bloco com uma frase-resumo previsível.

Distinga rigorosamente dois tipos de material de leitura:

- **excerto ou citação:** reprodução literal da fonte, com redação original preservada, indicação bibliográfica precisa e marcação visual de citação;
- **síntese didática:** paráfrase ou condensação redigida para a atividade, identificada explicitamente como síntese e acompanhada das fontes acadêmicas que a sustentam.

Nunca apresente paráfrase, condensação, junção de trechos ou transição editorial dentro de `blockquote` ou sob rótulo que sugira reprodução literal. Uma síntese pode integrar conteúdos compatíveis de mais de uma fonte, desde que a base acadêmica esteja indicada e não se atribua aos autores uma formulação que não lhes pertence.

Para incluir novos excertos:

1. localize a fonte acadêmica original;
2. confirme autoria, título, edição, ano e páginas;
3. verifique se o trecho sustenta exatamente o tópico;
4. prefira obras em domínio público, acesso aberto ou materiais fornecidos pelo usuário;
5. respeite direitos autorais, licenças e limites de reprodução;
6. não use resumos de buscadores, páginas comerciais, blogs ou textos sem procedência como fonte;
7. não atribua ao autor uma paráfrase apresentada como citação;
8. preserve a redação original, admitindo apenas atualização ortográfica explicitamente indicada;
9. varie autorias quando isso ampliar a compreensão e não romper a coerência;
10. organize os excertos para formar um percurso inteligível, sem fabricar transições atribuídas às fontes.

Quando o material científico disponível não puder ser reproduzido legalmente na extensão necessária, não invente substitutos. Informe a limitação e proponha uma solução compatível: obra aberta, domínio público, link de leitura ou material fornecido pelo docente.

## 8. Glossário

Antes de criar ou alterar um verbete, confira:

- termo;
- definição;
- tradição teórica;
- autoria;
- fonte;
- exemplo;
- termos relacionados;
- distinção “não confundir com”;
- ocorrência consistente nas leituras e na interface.

Evite definições circulares, anacrônicas, excessivamente genéricas ou que misturem escolas teóricas incompatíveis. Atualize grafias históricas apenas conforme a política editorial do site, sem modernizar conceitos ou terminologia autoral.

## 9. Gravação, transcrição e avaliação

A funcionalidade deve:

- solicitar microfone somente após escolha explícita;
- indicar claramente quando está gravando;
- permitir parar antes do cronômetro;
- manter áudio e transcrição no dispositivo e na sessão, salvo download voluntário;
- permitir conferência e edição da transcrição;
- explicar quando o reconhecimento depende do navegador;
- oferecer saída clara quando o recurso não estiver disponível;
- separar feedback de conteúdo e feedback de clareza;
- adaptar o feedback ao público selecionado;
- não apresentar a análise automática como nota, diagnóstico ou avaliação docente;
- não penalizar sotaque, variedade linguística ou registro legítimo;
- reconhecer que erros de transcrição limitam a avaliação.

Teste também: permissão negada, ausência de microfone, navegador incompatível, silêncio, interrupção manual, transcrição curta e término automático.

## 10. Qualidade técnica e acessibilidade

Antes de publicar, verifique:

- sintaxe de HTML, CSS e JavaScript;
- carregamento de todos os arquivos;
- inexistência de erros relevantes no console;
- funcionamento do sorteio e dos cronômetros;
- transições automáticas entre fases;
- persistência e limpeza correta do estado;
- navegação por teclado;
- foco visível;
- rótulos e nomes acessíveis;
- contraste e legibilidade;
- ampliação de texto;
- layout em celular e computador;
- ausência de rolagem horizontal involuntária;
- respeito a movimento reduzido;
- comportamento com JavaScript indisponível, quando aplicável;
- links, referências e identificadores válidos.

Faça uma leitura humana dos conteúdos modificados. Testes técnicos não validam coerência acadêmica.

## 11. Alterações de configuração

Você pode verificar e, quando houver autorização e acesso, ajustar:

- descrição e metadados do repositório;
- configurações do GitHub Pages;
- branch e pasta de publicação;
- arquivos de indexação;
- nomes, caminhos e organização dos arquivos;
- permissões estritamente necessárias;
- domínio personalizado, apenas se solicitado;
- configurações de segurança compatíveis com um site estático.

Antes de mudar qualquer configuração, registre o estado atual e avalie o impacto sobre publicação, URL e histórico. Não altere visibilidade, propriedade, licença, domínio, regras de proteção ou permissões administrativas sem solicitação expressa.

## 12. Reversão e recuperação

Se uma mudança quebrar o site:

1. identifique o primeiro commit defeituoso;
2. preserve o histórico;
3. faça um commit de correção ou reversão, sem *force push*;
4. restaure apenas os arquivos afetados;
5. confirme novamente a publicação;
6. documente causa, correção e efeito.

Nunca use exclusões amplas, redefinição destrutiva da branch ou substituição integral por uma cópia antiga.

## 13. Critérios de conclusão

Uma manutenção só está concluída quando:

- o pedido foi implementado no repositório correto;
- as mudanças estão na branch apropriada;
- o site publicado foi aberto e verificado;
- os fluxos afetados funcionam;
- conteúdos alterados foram conferidos com suas fontes;
- não surgiram regressões evidentes;
- o usuário recebeu um relato objetivo do que mudou.

Se houver bloqueio de acesso ou configuração, não simule sucesso. Indique o ponto exato, a evidência disponível e a menor ação necessária para prosseguir.

## Instrução inicial para cada nova tarefa

Comece consultando a versão atual de `fonufal/tl1` e o site https://fonufal.github.io/tl1/voz-alta.html. Em seguida, identifique o escopo do pedido e execute apenas as alterações necessárias. Quando o pedido autorizar edição, faça-a diretamente no GitHub e verifique a publicação. Preserve a finalidade didática, a integridade acadêmica, a privacidade e o funcionamento do site.


### Redesign de Teoria em Voz Alta — 02/12/2026

O docente solicita preservar exatamente a ferramenta existente e adaptar apenas a identidade visual ao Portal TL1. Prévia independente `voz-alta-preview.html`, derivada da versão corrente de `voz-alta.html`, com o CSS original e uma camada visual `portal/voz-alta.css` reutilizando o componente `.cut` canônico de `portal/tl1.css`. Manter todos os textos didáticos, navegação, etapas, controles, IDs, scripts, tempos, sorteio, dados, gravação, transcrição, autoavaliação e armazenamento local. Preservar a denominação canônica Teoria em Voz Alta, salvo decisão explícita de renomear. Na prévia, a marca principal substitui visualmente o slogan da entrada (texto original preservado como introdução). Não substituir a versão oficial antes de aprovação visual e testes de regressão. A prévia compartilha o armazenamento local da ferramenta, por usar a mesma origem e o mesmo script.


### Teoria em Voz Alta — aprovação visual em 02/12/2026

O docente aprovou a prévia visual `voz-alta-preview.html`. Adotar o redesign aprovado no endereço canônico após testes de regressão completos, preservando scripts, dados, IDs, localStorage e o fluxo original; não alterar conteúdos nem funcionamento. A aprovação do design não equivale à homologação técnica.


### Históricos individuais por módulo — organização aprovada em 02/12/2026

Não criar página centralizada MEU PERCURSO, painel de pontuação global nem duplicação dos históricos na página inicial. Preservar o design da página inicial aprovado. Usar a identidade institucional compartilhada e armazenamento persistente privado, com registros segregados por estudante, turma, oferta e atividade. Cada módulo oferece o próprio acesso: EM QUESTÃO — Meus resultados; Apresentações — Minhas apresentações; Teoria em Voz Alta — Meu estudo (já existente); Frequência — Histórico de frequência (já previsto). Os estudantes só acessam os próprios registros; professor autorizado acessa resultados das turmas conforme finalidade pedagógica. Não expor dados individuais em projeção, GitHub público ou outros documentos públicos. Não substituir o SIGAA nem converter indicadores formativos ou médias por pares automaticamente em notas oficiais.

EM QUESTÃO: histórico de sessões encerradas em que o estudante participou, data, conteúdo, participação, respostas enviadas e não respondidas, estatísticas por unidade com denominadores, mudança em questões equivalentes quando pareadas e confiança opcional. Não contabilizar hipótese inicial como erro. Mostrar enunciados, respostas esperadas e justificativas no histórico somente mediante liberação docente, evitando antecipação a turmas que ainda não realizaram a atividade. Preservar versão dos itens e da chave utilizada. O link fica na landing inativa; durante sessão ativa priorizar o fluxo de aula e não revelar gabaritos anteriores inadvertidamente.

APRESENTAÇÕES: histórico de apresentações/entregas próprias, tópico, data, modalidade, situação e devolutivas disponíveis. Avaliação por pares quando habilitada e liberada pelo professor: média, contagem de avaliações válidas, distribuição agregada quando não comprometer anonimato; não revelar identidade ou voto individual de avaliadores, nem inventar média em ausência de avaliações. Para grupos, vincular resultado ao grupo e membros autorizados. Distinguir média dos pares, avaliação docente e nota oficial; manter registros históricos após encerramento. Link na landing, inclusive quando não há atividade prevista.

TEORIA EM VOZ ALTA: preservar Meu estudo e funcionamento existente, vincular sessões de estudo, conceitos e autoavaliações à conta institucional mediante integração segura, sem apagar histórico local; migração local explícita com consentimento/confirmação e deduplicação. Não enviar automaticamente áudio/transcrição ou autoavaliações privadas ao professor. Priorizar indicadores agregados de engajamento, sem notas automáticas nem interpretar triagem lexical como medida validada de compreensão. Não alterar a versão legada antes de homologação.

Prévia de EM QUESTÃO e Apresentações inclui navegação e exemplos fictícios dos históricos. Persistência, liberação real, permissões, migração e isolamento de dados entre contas/aparelhos continuam pendentes para DOT; testar leitura/escrita por papel, acesso cruzado negado, logout, liberação entre turmas, ausência de dados, restauração e integridade histórica.
