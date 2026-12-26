/* Conteúdo didático complementar de Teoria em Voz Alta — revisão de 26/12/2026.
 * Os IDs originais são preservados. Não contém atividades, alternativas, respostas ou dados do EM QUESTÃO.
 * Fontes: apresentações docentes vigentes TL1 01,02,03,05,06,07,08,09,10; leituras do portal. */
(function(){
'use strict';
const lessons=[
  [
    "ciencia",
    "01",
    "Aula 01 — Introdução à Linguística",
    "A investigação empírica da linguagem, suas relações com a sociedade, a cognição e os dados de fala.",
    "Aula 01, slides 7–50",
    "Uma diferença de pronúncia não é por si só deficiência: descrevê-la implica reconhecer regularidades, comparar contextos e distinguir evidência de juízo social. A Linguística também dialoga com a psicologia, a antropologia e a computação; diferentes perguntas exigem métodos diferentes.",
    "Descreva um fenômeno observado numa conversa. Delimite o dado, formule uma pergunta, proponha como registrá-lo e explicite o que o registro não permite concluir."
  ],
  [
    "comunicacao",
    "02",
    "Aula 02 — Linguagem, mitos e ciência da comunicação humana",
    "Método científico, sistemas de comunicação animal, propriedades da linguagem e os mitos sobre sua origem.",
    "Aula 02, slides 6–67",
    "A existência de comunicação sofisticada em outras espécies não resolve, sozinha, a questão de quais capacidades permitem linguagem humana. Experimentos com animais pedem controles sobre treinamento, pistas do pesquisador e generalização. Narrativas de origem têm valor cultural, mas uma hipótese científica exige condições de teste.",
    "Reconstrua uma investigação hipotética, distinguindo observação, inferência, interpretação cultural e hipótese testável. Explique o que faria você rever sua hipótese."
  ],
  [
    "historia",
    "03",
    "Aula 03 — Histórias das reflexões sobre a linguagem",
    "Tradições orais e escritas, reflexão metalinguística plural, gramática, retórica, preservação e política linguística.",
    "Aula 03, slides 4–111",
    "Uma história plural distingue as práticas de reflexão sobre a linguagem das instituições que conservaram seus vestígios. Índia, China, Grécia, tradições árabes e ameríndias não são meros degraus de uma trajetória europeia. Fontes escritas ajudam a reconstruir práticas, mas a ausência de escrita não demonstra ausência de reflexão.",
    "Explique a um colega como dois problemas históricos diferentes — transmissão de saber e regulação social — podem motivar formas distintas de reflexão linguística."
  ],
  [
    "seculo-xix",
    "05",
    "Aula 05 — A Linguística do século XIX",
    "Comparação sistemática, reconstrução histórica, mudança, difusão e diversidade geográfica.",
    "Aula 05, slides 4–95",
    "Semelhanças isoladas não demonstram parentesco. O método comparativo exige séries de correspondências em vocabulário e morfologia e permite formular reconstruções. Modelos arbóreos e ondulatórios representam dimensões diferentes de transmissão e difusão; mapas de distribuição ajudam a examinar a variação.",
    "Conte a história de uma hipótese de parentesco: quais dados reuniria, que alternativas investigaria e como defenderia uma conclusão provisória?"
  ],
  [
    "saussure",
    "06",
    "Aula 06 — Estruturalismo saussureano",
    "Língua e fala, signo, sistema, valor, relações e perspectivas sincrônica e diacrônica.",
    "Aula 06, slides 3–69",
    "No recorte saussureano, uma unidade não se define apenas por sua substância, mas por sua posição no sistema de diferenças. Signo, valor e relações devem ser explicados conjuntamente. Sincronia e diacronia são recortes de análise, não a oposição entre línguas imóveis e línguas que mudam.",
    "Explique a metáfora de um sistema de relações recorrendo a um exemplo diferente do xadrez, e indique onde a analogia deixa de funcionar."
  ],
  [
    "desdobramentos",
    "07",
    "Aula 07 — Desdobramentos do Estruturalismo",
    "Praga, Copenhague, enunciação, descrição norte-americana e a tradição brasileira.",
    "Aula 07, slides 3–134",
    "O estruturalismo não constituiu uma escola homogênea. A Escola de Praga investigou funções e oposições; outras tradições desenvolveram instrumentos formais de análise ou métodos descritivos. Para comparar abordagens, observe o objeto privilegiado, a unidade de descrição, o tipo de dado e a pergunta que cada modelo torna possível.",
    "Compare dois programas estruturalistas sem reduzi-los a uma lista de autores: escolha um dado e mostre o que muda na análise."
  ],
  [
    "gerativismo",
    "08",
    "Aula 08 — Gerativismo",
    "Conhecimento linguístico, aquisição, produtividade, estrutura sintática e controvérsias empíricas.",
    "Aula 08, slides 3–76",
    "O programa gerativista investiga o conhecimento que possibilita compreender e produzir enunciados inéditos. Diferenças entre conhecimento, processamento e uso não podem ser inferidas de um único julgamento. Hipóteses sobre aquisição e universalidade são discutidas em confronto com dados e modelos alternativos.",
    "Prepare uma explicação para alguém que nunca estudou linguística: como uma frase nova pode ser compreendida, e que evidência distinguiria conhecimento de dificuldade de processamento?"
  ],
  [
    "funcionalismo",
    "09",
    "Aula 09 — Funcionalismos europeus e norte-americanos",
    "Estrutura e uso, funções, organização da informação, princípios discursivos e mudança.",
    "Aula 09, slides 3–89",
    "As abordagens funcionalistas relacionam escolhas gramaticais a condições comunicativas, sem pressupor que todas as formas sejam explicadas do mesmo modo. Os modelos europeus e norte-americanos privilegiam objetos e métodos diversos. Contexto, informação compartilhada, frequência e planos discursivos ajudam a formular hipóteses que precisam ser testadas.",
    "Escolha um trecho breve de interação inventada, conte seu contexto e explique como duas escolhas de forma podem realizar funções diferentes sem alterar todos os elementos do conteúdo."
  ],
  [
    "niveis",
    "10",
    "Aula 10 — Níveis de Análise Linguística",
    "Fonética, fonologia e morfologia; propriedades físicas, contrastes e unidades da palavra.",
    "Aula 10, slides 3–74; Viotti (2008), Unidade 4, pp. 45–56",
    "Os níveis não são caixas isoladas. Fonética examina propriedades físicas e articulatórias; fonologia investiga padrões e contrastes de uma língua; morfologia trata da estrutura e das relações entre formas de palavras. Uma ocorrência pode exigir dados diferentes para perguntas de níveis diferentes.",
    "Explique a um estudante como três pesquisadores poderiam estudar uma mesma palavra falada, diferenciando a pergunta, os dados e a conclusão possível em cada nível."
  ],
  [
    "complementos",
    "+",
    "Complemento — Sintaxe, sentido e discurso",
    "Leituras de aprofundamento já existentes no portal, não uma aula separada no conjunto atual de slides.",
    "Leituras complementares de Linguística II",
    "Sintaxe, semântica, pragmática, textualidade e conversação recortam aspectos associados da linguagem. Uma análise estrutural não substitui a interpretação em contexto, e uma descrição do contexto não elimina as regularidades da estrutura.",
    "Escolha um enunciado e apresente duas análises possíveis, com objeto e evidência distintos. Não é necessário reproduzir respostas do EM QUESTÃO."
  ]
];
const additions=[
  [
    "variacao",
    "Variação linguística",
    "ciencia",
    "Regularidade das diferenças de uso entre falantes e situações, incluindo dimensões regionais, sociais e estilísticas.",
    [
      "A variação é sistemática e pode ser investigada.",
      "A descrição não equivale a prescrição.",
      "Diferenças de uso não implicam ausência de gramática."
    ],
    "Confundir variedade com erro ou incapacidade.",
    "Compare a escolha entre “pra” e “para” em contextos distintos, sem atribuir uma fala a qualquer grupo sem dados.",
    [
      "descricao",
      "dado",
      "metodo"
    ],
    "Explique como você distinguiria variação individual de uma regularidade de uso coletivo, propondo dois contextos de observação."
  ],
  [
    "corpus",
    "Corpus linguístico",
    "ciencia",
    "Conjunto organizado de dados linguísticos coletados com critérios explícitos para uma investigação.",
    [
      "Registro, seleção e metadados condicionam a interpretação.",
      "A transcrição é uma representação, não a fala em si.",
      "Um corpus tem limites de representatividade."
    ],
    "Tratar toda coleção de frases como representativa de uma língua.",
    "Um conjunto de entrevistas anotadas permite examinar marcadores conversacionais; não garante cobertura de todos os gêneros.",
    [
      "dado",
      "metodo",
      "evidencia"
    ],
    "Imagine que dois corpora dão resultados diferentes. Explique como avaliaria coleta, transcrição e amostragem antes de concluir."
  ],
  [
    "prosodia",
    "Prosódia",
    "ciencia",
    "Aspectos da organização sonora que incluem, entre outros, duração, acento, ritmo, entoação e fraseamento.",
    [
      "Depende de vários parâmetros acústicos e padrões linguísticos.",
      "A prosódia participa da interpretação e organização da fala.",
      "Não se reduz à pontuação da escrita."
    ],
    "Confundir a variação melódica de uma voz com uma marca universal de significado.",
    "Duas realizações de “você chegou” podem diferir na melodia e no contexto de interpretação.",
    [
      "fonetica",
      "fonologia",
      "fala"
    ],
    "Explique por que uma transcrição ortográfica pode ser insuficiente para estudar uma interação oral e como a completaria."
  ],
  [
    "comunicacao-animal",
    "Comunicação animal",
    "comunicacao",
    "Sistemas de sinais que transmitem informação em outras espécies e que devem ser estudados pelos seus próprios mecanismos e funções.",
    [
      "Sofisticação comunicativa não implica equivalência com a linguagem humana.",
      "Compare propriedades operacionais em vez de hierarquizar espécies.",
      "A interpretação exige evidências e controles."
    ],
    "Equiparar qualquer resposta a um estímulo verbal à compreensão de uma língua.",
    "Uma espécie pode emitir sinal de alerta em circunstâncias regulares sem formar enunciados por composição produtiva.",
    [
      "evidencia",
      "metodo",
      "produtividade-humana"
    ],
    "Apresente dois tipos de evidência que distinguiriam uma rotina comunicativa de uso produtivo de símbolos, sem recorrer a juízos de inteligência."
  ],
  [
    "deslocamento",
    "Deslocamento",
    "comunicacao",
    "Possibilidade de comunicar sobre entidades, situações ou momentos que não estão presentes no contexto imediato.",
    [
      "O deslocamento é uma propriedade analítica, não uma prova isolada de linguagem humana.",
      "Sistemas distintos podem apresentar formas de deslocamento.",
      "A interpretação depende do contexto e do tipo de informação."
    ],
    "Tomar a presença de deslocamento como critério único de linguagem.",
    "Explicar um evento ocorrido na semana anterior a quem não o presenciou.",
    [
      "comunicacao-animal",
      "produtividade-humana"
    ],
    "Descreva dois exemplos próprios de deslocamento e explique como essa propriedade se distingue de produtividade."
  ],
  [
    "produtividade-humana",
    "Produtividade e composição",
    "comunicacao",
    "Capacidade de combinar recursos linguísticos limitados para construir e compreender expressões novas.",
    [
      "A novidade pode ser produzida por combinações estruturadas.",
      "Memorização de itens e produtividade não são equivalentes.",
      "Reconhecer padrões exige verificar generalização."
    ],
    "Confundir quantidade de sinais aprendidos com capacidade de gerar combinações novas.",
    "Uma expressão inédita pode ser interpretada a partir da composição de elementos familiares.",
    [
      "criatividade",
      "comunicacao-animal",
      "deslocamento"
    ],
    "Dê um exemplo original de combinação que nunca ouviu antes; explique por que é interpretável e como testaria a generalização."
  ],
  [
    "mito-metodo",
    "Mitos de origem e método científico",
    "comunicacao",
    "Narrativas culturais sobre a origem e a diversidade das línguas e explicações científicas que se apoiam em hipóteses confrontáveis com dados.",
    [
      "Mitos têm funções culturais e maneiras próprias de produzir sentido.",
      "A ciência não se ocupa de medir o valor cultural de um mito.",
      "Hipóteses empíricas exigem critérios de observação e possibilidade de revisão."
    ],
    "Tratar uma narrativa simbólica como demonstração empírica ou desqualificá-la por não ser científica.",
    "Narrativas de criação pela palavra podem ser analisadas culturalmente; uma hipótese de mudança linguística requer dados.",
    [
      "metodo",
      "historiografia",
      "evidencia"
    ],
    "Explique a diferença entre uma pergunta cultural sobre um mito e uma pergunta empírica sobre linguagem, com seus respectivos métodos."
  ],
  [
    "antropomorfizacao",
    "Antropomorfização",
    "comunicacao",
    "Atribuição a outros animais ou sistemas de intenções e capacidades humanas a partir de comportamentos cuja interpretação pode admitir alternativas.",
    [
      "Evite confundir observação e inferência.",
      "Treinamento, pistas involuntárias e contexto são variáveis relevantes.",
      "Não negar capacidades animais sem evidência, nem atribuí-las automaticamente."
    ],
    "Interpretar todo comportamento semelhante ao humano como prova de processos idênticos.",
    "Uma resposta treinada pode depender de uma pista visual em vez de compreender o enunciado.",
    [
      "metodo",
      "evidencia",
      "comunicacao-animal"
    ],
    "Proponha um controle experimental que distinga duas explicações para o mesmo comportamento, e diga o resultado esperado para cada uma."
  ],
  [
    "oralidade-escrita",
    "Oralidade, escrita e reflexão",
    "historia",
    "Tradições de transmissão, ensino e registro de saber linguístico por práticas orais e escritas, com evidências de natureza diferente.",
    [
      "Reflexão metalinguística não pressupõe escrita.",
      "Documentos não registram todo o conhecimento de uma sociedade.",
      "Os tipos de fonte exigem critérios diferentes de análise."
    ],
    "Tomar a ausência de texto escrito como ausência de pensamento linguístico.",
    "Uma prática de recitação corrigida e explicada pode oferecer evidências de reflexão sobre forma e uso.",
    [
      "historiografia",
      "gramatica",
      "panini"
    ],
    "Explique como um historiador poderia estudar a reflexão sobre a linguagem em uma sociedade com tradição predominantemente oral."
  ],
  [
    "tradicoes-gramaticais",
    "Tradições gramaticais e seus problemas",
    "historia",
    "Práticas de sistematização linguística que respondem a questões históricas particulares, como preservação, ensino, interpretação, filosofia ou normatização.",
    [
      "Tradições da Índia, China, Grécia e do mundo árabe não compartilham necessariamente os mesmos objetivos.",
      "A gramática pode articular práticas sociais e categorias formais.",
      "Comparações históricas exigem contextualização."
    ],
    "Tratar tradições diversas como etapas de uma única genealogia europeia.",
    "A preservação de uma recitação e a interpretação de textos antigos motivam técnicas diferentes, embora ambas demandem reflexão sobre formas.",
    [
      "panini",
      "gramatica",
      "historiografia"
    ],
    "Escolha duas tradições discutidas na aula e explique como seus objetivos históricos orientam as categorias que empregam."
  ],
  [
    "filologia",
    "Filologia e transmissão textual",
    "historia",
    "Estudo de textos e suas variantes, tradições de transmissão e contextos históricos de produção e leitura.",
    [
      "Variantes podem fornecer evidências de transmissão e mudança.",
      "Restaurar ou interpretar textos requer critérios explícitos.",
      "Filologia e gramática dialogam, mas não são idênticas."
    ],
    "Supor que a versão mais antiga sempre é automaticamente a correta.",
    "Duas cópias manuscritas divergem; a comparação demanda contexto, relação entre testemunhos e plausibilidade textual.",
    [
      "historiografia",
      "gramatica",
      "oralidade-escrita"
    ],
    "Explique quais evidências poderiam orientar a escolha entre duas variantes manuscritas e quando a incerteza precisa ser mantida."
  ],
  [
    "vernaculos",
    "Vernáculos e política linguística",
    "historia",
    "Valorização e descrição de línguas usadas por comunidades em contextos de ensino, administração, produção cultural e disputas de legitimidade.",
    [
      "O reconhecimento institucional de uma língua é historicamente situado.",
      "Gramática pode participar de ensino e política.",
      "Descrição e valorização não são sinônimos de uniformização."
    ],
    "Atribuir diferenças de prestígio a suposta superioridade intrínseca de uma língua.",
    "A adoção de uma língua de uso local na escola altera quem participa das práticas de leitura e escrita.",
    [
      "gramatica",
      "descricao",
      "historiografia"
    ],
    "Explique por que uma mudança no prestígio de um vernáculo pode modificar as perguntas feitas pelos gramáticos."
  ],
  [
    "arvores-ondas",
    "Árvores e ondas",
    "seculo-xix",
    "Modelos que representam, respectivamente, relações de descendência entre línguas e a difusão de inovações por contato ou continuidade geográfica.",
    [
      "Descendência comum e difusão não se excluem.",
      "Modelos representam aspectos distintos da mudança.",
      "Mapas e correspondências históricas são evidências diferentes."
    ],
    "Supor que uma árvore descreve todos os contatos entre línguas.",
    "Uma inovação pode circular entre variedades vizinhas sem reproduzir exatamente os ramos de uma genealogia.",
    [
      "parentesco",
      "mudanca",
      "reconstrucao"
    ],
    "Use uma metáfora espacial diferente da árvore para explicar difusão, e indique a pergunta histórica para a qual a árvore continua útil."
  ],
  [
    "isoglossa",
    "Isoglossa e geografia linguística",
    "seculo-xix",
    "Linha analítica que representa uma distribuição geográfica de traços linguísticos observados em dados de fala.",
    [
      "Os mapas dependem de amostra e critérios de delimitação.",
      "Traços distintos podem apresentar limites diferentes.",
      "Uma isoglossa não equivale automaticamente a uma fronteira entre línguas."
    ],
    "Transformar qualquer linha cartográfica em limite rígido de uma variedade.",
    "A distribuição de duas variantes de um som pode cruzar limites administrativos.",
    [
      "mudanca",
      "variacao",
      "arvores-ondas"
    ],
    "Explique a diferença entre desenhar uma isoglossa e demarcar uma fronteira dialetal, usando um exemplo hipotético."
  ],
  [
    "recursividade",
    "Recursividade e encaixe",
    "gerativismo",
    "Possibilidade de uma operação ou categoria estrutural reaparecer dentro de uma estrutura do mesmo tipo; investigada em relação à produtividade.",
    [
      "Não equivale a repetição linear qualquer.",
      "A estrutura e o processamento são diferentes níveis de explicação.",
      "A existência e distribuição de encaixes requerem dados adequados."
    ],
    "Tratar a ausência de um tipo de encaixe num pequeno corpus como evidência definitiva de impossibilidade.",
    "“A aluna que conhece o professor que trabalha aqui chegou” apresenta encaixe de orações.",
    [
      "criatividade",
      "competencia",
      "gramaticalidade"
    ],
    "Crie uma cadeia de encaixe original, explique seu mecanismo e diferencie limitação de processamento de restrição estrutural."
  ],
  [
    "ambiguidade-estrutural",
    "Ambiguidade estrutural",
    "gerativismo",
    "Mais de uma interpretação associada a diferentes agrupamentos ou relações sintáticas de uma sequência.",
    [
      "A ordem linear não determina sozinha a estrutura.",
      "Uma mesma sequência pode admitir agrupamentos diferentes.",
      "Contexto e conhecimento linguístico ajudam a interpretar."
    ],
    "Confundir sentidos lexicais distintos com diferentes agrupamentos sintáticos.",
    "“Encontrei a amiga da menina de chapéu” permite discutir a associação de “de chapéu” a grupos diferentes.",
    [
      "sintaxe",
      "competencia",
      "gramaticalidade"
    ],
    "Explique duas leituras de uma frase que você invente, mostre os agrupamentos e descreva como o contexto poderia favorecer uma delas."
  ],
  [
    "piraha-debate",
    "Pirahã e hipóteses universais",
    "gerativismo",
    "Controvérsia empírica sobre a análise de propriedades estruturais do Pirahã e suas consequências para formulações de universalidade linguística.",
    [
      "A discussão envolve descrições concorrentes dos dados.",
      "Ausência em corpus não é automaticamente impossibilidade gramatical.",
      "Uma hipótese universal precisa especificar o que prevê e que evidência a refutaria."
    ],
    "Reduzir o debate a uma prova definitiva de uma posição teórica.",
    "Duas análises podem divergir sobre se um exemplo constitui encaixe sintático; verificar critérios e comparabilidade.",
    [
      "recursividade",
      "gramatica-universal",
      "evidencia"
    ],
    "Explique por que uma controvérsia sobre uma língua não pode ser resolvida por uma afirmação sem dados, e que investigação poderia ajudar."
  ],
  [
    "tema-rema",
    "Tema, rema e organização da informação",
    "funcionalismo",
    "Recortes da organização informacional do enunciado, relacionados ao ponto de partida da mensagem e ao desenvolvimento que se apresenta a partir dele.",
    [
      "Tema não se identifica necessariamente com sujeito.",
      "A distribuição informacional depende do contexto.",
      "Diferentes modelos empregam conceitos parcialmente distintos."
    ],
    "Tratar tema/rema como equivalentes automáticos de informação velha/nova ou sujeito/predicado.",
    "O mesmo acontecimento pode ser introduzido em resposta a perguntas distintas, com alteração da organização informacional.",
    [
      "uso",
      "frequencia",
      "informatividade"
    ],
    "Invente uma pequena troca de perguntas e respostas, mostre como a organização informacional se altera e explique por que não basta identificar sujeito e predicado."
  ],
  [
    "funcoes-linguagem",
    "Funções da linguagem",
    "funcionalismo",
    "Dimensões da comunicação descritas em modelos como Bühler e Jakobson, associadas a componentes e orientações predominantes do ato comunicativo.",
    [
      "Um enunciado pode mobilizar várias funções simultaneamente.",
      "Predominância depende do contexto e da finalidade.",
      "Modelos de Bühler e Jakobson têm recortes distintos."
    ],
    "Classificar mecanicamente uma frase por uma única função sem contexto.",
    "Um cumprimento pode manter contato e simultaneamente expressar uma atitude.",
    [
      "uso",
      "enunciacao"
    ],
    "Apresente um mesmo enunciado em dois contextos e explique como mudam suas funções predominantes, sem transformá-lo em lista de respostas."
  ],
  [
    "halliday-dik",
    "Halliday e Dik",
    "funcionalismo",
    "Duas tradições de descrição funcional que articulam a estrutura gramatical a funções, mas organizam a análise com categorias teóricas próprias.",
    [
      "Halliday distingue metafunções ideacional, interpessoal e textual.",
      "Dik distingue funções semânticas, sintáticas e pragmáticas.",
      "Não há correspondência mecânica entre as categorias dos dois modelos."
    ],
    "Identificar metafunções e funções de Dik como uma taxonomia única.",
    "Uma oração pode ser analisada pelo conteúdo experiencial, pela negociação interpessoal ou por funções atribuídas a seus constituintes.",
    [
      "uso",
      "tema-rema",
      "sintaxe"
    ],
    "Escolha um enunciado e explique o que duas descrições funcionais diferentes procurariam explicar; explicite o que não é equivalente."
  ],
  [
    "informatividade",
    "Informatividade",
    "funcionalismo",
    "Organização de referentes e conteúdos em relação ao conhecimento disponível ou presumido entre interlocutores, incluindo estatutos de informação no discurso.",
    [
      "O estatuto informacional depende da interação.",
      "Referentes novos, acessíveis e dados pedem análise contextual.",
      "Formas de expressão e frequência não são regras categóricas universais."
    ],
    "Confundir informação nova com novidade no mundo, e não no discurso.",
    "Após introduzir um referente, um falante pode retomá-lo por expressão mais econômica se o contexto permitir.",
    [
      "tema-rema",
      "uso",
      "frequencia"
    ],
    "Construa um relato curto com introdução e retomada de referente; explique suas escolhas e como mudariam para um interlocutor diferente."
  ],
  [
    "marcacao",
    "Marcação",
    "funcionalismo",
    "Assimetria entre alternativas linguísticas de acordo com critérios como distribuição, frequência, complexidade e contexto de uso, que podem não coincidir.",
    [
      "Marcação é relativa a comparação e critério.",
      "Frequência não basta para provar causa ou estrutura.",
      "Os diagnósticos podem divergir."
    ],
    "Tomar o termo marcado como sinônimo de incorreto ou raro em todos os contextos.",
    "Uma alternativa pode ser menos frequente no conjunto dos dados e, mesmo assim, comum em um gênero específico.",
    [
      "frequencia",
      "iconicidade",
      "uso"
    ],
    "Apresente duas alternativas e formule um modo de comparar sua distribuição, explicitando por que frequência e complexidade podem divergir."
  ],
  [
    "figura-fundo",
    "Figura e fundo discursivos",
    "funcionalismo",
    "Distinção entre eventos que estruturam o avanço principal de um relato e informações que os contextualizam, circunstanciam ou avaliam.",
    [
      "A classificação depende da função no texto.",
      "Tempo, aspecto e transitividade podem contribuir como tendências.",
      "Não se reduz a uma classe verbal fixa."
    ],
    "Associar automaticamente todo verbo de ação à figura e todo estado ao fundo.",
    "Num relato, uma ação faz a história avançar enquanto outra informação explica a situação anterior.",
    [
      "uso",
      "informatividade",
      "tema-rema"
    ],
    "Conte em voz alta um pequeno episódio original e depois explique como distribuiu os eventos centrais e as informações de contexto."
  ],
  [
    "vozeamento",
    "Vozeamento",
    "niveis",
    "Vibração das pregas vocais em condições articulatórias e aerodinâmicas apropriadas durante a produção de um som.",
    [
      "O fenômeno é laríngeo.",
      "Pode ser examinado articulatória e acusticamente.",
      "Sons contrastantes em vozeamento podem compartilhar lugar e modo."
    ],
    "Confundir vozeamento com intensidade ou com presença de vogal.",
    "Sustente [f] e [v] e observe a diferença laríngea.",
    [
      "fonetica",
      "fonologia",
      "prosodia"
    ],
    "Explique como demonstraria vozeamento com um exemplo próprio e que propriedades manteria constantes ao comparar sons."
  ],
  [
    "articulacao",
    "Lugar e modo de articulação",
    "niveis",
    "Lugar descreve onde se configura a constrição; modo, como se configura a passagem de ar na produção de segmentos orais.",
    [
      "Lugar, modo e vozeamento são dimensões separáveis.",
      "A nasalidade exige atenção à passagem de ar.",
      "Línguas de sinais também permitem analisar configuração, localização e movimento, sem reduzi-las à fala."
    ],
    "Tratar letras como descrições diretas dos gestos articulatórios.",
    "[k] e [p] têm constrição em lugares diferentes; comparação pode controlar o modo e vozeamento.",
    [
      "fonetica",
      "vozeamento"
    ],
    "Explique a produção de dois segmentos de sua escolha, distinguindo lugar, modo e vozeamento; depois explique por que esse recorte não se transfere literalmente a sinais."
  ],
  [
    "fonema",
    "Fonema",
    "niveis",
    "Unidade fonológica cuja oposição a outra pode distinguir formas lexicais ou gramaticais em uma língua.",
    [
      "Fonema se define por oposição no sistema.",
      "Realização física e unidade fonológica são recortes distintos.",
      "A identificação depende de evidência da língua e variedade analisadas."
    ],
    "Confundir letra, fone e fonema.",
    "Em português, o contraste /f/ e /v/ distingue “faca” e “vaca”.",
    [
      "fonologia",
      "oposicao",
      "alofonia",
      "valor"
    ],
    "Explique por que identificar um som fisicamente e identificar uma unidade contrastiva são operações diferentes; proponha seu próprio exemplo."
  ],
  [
    "alofonia",
    "Alofonia e distribuição",
    "niveis",
    "Variação nas realizações de uma unidade fonológica; pode envolver condicionamento contextual e variação dentro de certos ambientes.",
    [
      "A distribuição é uma pista relevante, não um critério isolado infalível.",
      "Variantes podem depender de variedade ou contexto.",
      "Contraste lexical deve ser investigado."
    ],
    "Supor que toda diferença fonética equivale a um fonema distinto.",
    "Uma língua hipotética realiza um som de modo diferente antes de uma vogal alta, sem contraste lexical no mesmo ambiente.",
    [
      "fonologia",
      "fonema",
      "variacao"
    ],
    "Imagine um pequeno conjunto de dados de uma língua fictícia e explique como distinguiria alofonia de uma oposição fonológica."
  ],
  [
    "morfema",
    "Morfema e estrutura da palavra",
    "niveis",
    "Unidade de análise da estrutura morfológica que associa forma a uma função ou conteúdo, não necessariamente uma palavra autônoma.",
    [
      "Análise de morfemas exige recorrência e relações entre formas.",
      "Nem todo morfema é livre.",
      "Fonemas não possuem o mesmo tipo de função semântica ou gramatical inerente."
    ],
    "Confundir sílaba, letra ou segmento sonoro com morfema.",
    "Em “desleal”, a comparação com outras formas ajuda a reconhecer des- e leal.",
    [
      "morfologia",
      "fonema",
      "flexao-derivacao"
    ],
    "Escolha uma família de palavras diferente da apresentada na aula e demonstre a evidência de recorrência de dois componentes morfológicos."
  ],
  [
    "flexao-derivacao",
    "Flexão e derivação",
    "niveis",
    "Flexão diferencia formas gramaticais relacionadas a um lexema; derivação participa da formação de novos lexemas.",
    [
      "A distinção envolve funções gramaticais e relações lexicais.",
      "Sufixos podem desempenhar funções diferentes conforme análise.",
      "Os padrões são específicos às línguas."
    ],
    "Achar que toda terminação diferente constitui novo lexema.",
    "“estudo/estudos” contrasta número; “estudar/estudioso” mostra relação lexical de formação, não apenas número.",
    [
      "morfologia",
      "morfema"
    ],
    "Construa dois conjuntos de palavras, um de formas flexionadas e outro derivacional; explique a evidência que sustenta cada classificação."
  ],
  [
    "polissintese",
    "Polissíntese e critérios de palavra",
    "niveis",
    "Configuração morfológica em que uma palavra pode integrar muitos elementos e expressar conteúdo correspondente a uma sequência maior em outra língua.",
    [
      "A extensão de uma palavra varia entre sistemas.",
      "O conceito exige análise da estrutura, não apenas contagem de letras.",
      "Critérios de palavra devem ser definidos em relação às línguas."
    ],
    "Pressupor que a correspondência de uma forma a várias palavras na tradução demonstra falta de gramática ou simplicidade.",
    "O exemplo de Kadiwéu discutido na aula ilustra por que critérios de palavra exigem atenção à estrutura e à tradução.",
    [
      "morfologia",
      "morfema",
      "descricao"
    ],
    "Explique por que o número de palavras numa tradução não estabelece o número de palavras na língua de origem e quais dados seriam necessários."
  ]
];
const sourceFor=Object.fromEntries(lessons.map(r=>[r[0],r[4]]));
const lessonMap=Object.fromEntries(lessons.map(r=>[r[0],r]));
window.TL1_UNITS=lessons.map(([id,n,title,intro])=>({id,n,title,intro}));
const concepts=window.TL1_CONCEPTS;
for(const c of concepts){
 if(['sintaxe','semantica','pragmatica','texto','conversacao'].includes(c.id))c.unit='complementos';
 c.lessonSource=sourceFor[c.unit];
}
const existingIds=new Set(concepts.map(c=>c.id));
for(const [id,title,unit,definition,essential,error,example,connections,oralPrompt] of additions){
 if(existingIds.has(id))throw new Error('Verbete duplicado: '+id);
 existingIds.add(id);
 concepts.push({id,title,unit,definition,essential,error,example,connections,oralPrompt,source:sourceFor[unit],lessonSource:sourceFor[unit],author:''});
}
// Link original concepts to their lecture-specific context while preserving historical sources.
for(const c of concepts){
 if(!c.oralPrompt)c.oralPrompt='Explique “'+c.title+'” com suas próprias palavras. Use um exemplo seu, justifique a análise e indique um limite ou uma pergunta que permanece em aberto.';
 if(c.lessonSource&&!c.source.includes(c.lessonSource))c.source=c.lessonSource+'; '+c.source;
}
const R=window.TL1_READINGS;
for(const c of concepts){
 const lesson=lessonMap[c.unit];
 const intro=c.definition+' '+c.essential.join(' ');
 const example='Exemplo para análise: '+c.example+' Atenção à distinção: '+c.error;
 if(!R[c.id])R[c.id]={blocks:[{t:120,source:c.source,p:intro},{t:180,source:c.source,p:example},{t:300,source:lesson[4],p:lesson[5]},{t:420,source:lesson[4],p:'Para a sua explicação oral: '+lesson[6]}]};
 else {
  // Keep existing cited readings intact and add the course context at longer durations.
  R[c.id].blocks.push({t:420,source:lesson[4],p:lesson[5]});
 }
}
// Pairs within each aula and a few deliberate bridges, using independent oral comparison prompts.
const pairs=[['linguistica','descricao'],['dado','evidencia'],['variacao','corpus'],['prosodia','corpus'],['comunicacao-animal','produtividade-humana'],['deslocamento','produtividade-humana'],['antropomorfizacao','comunicacao-animal'],['mito-metodo','antropomorfizacao'],['oralidade-escrita','filologia'],['tradicoes-gramaticais','panini'],['vernaculos','historiografia'],['comparativismo','reconstrucao'],['parentesco','mudanca'],['arvores-ondas','isoglossa'],['regularidade','mudanca'],['significante','significado'],['sintagma','paradigma'],['sincronia','diacronia'],['praga','copenhague'],['enunciacao','distribucionalismo'],['mattoso','oposicao'],['ambiguidade-estrutural','gramaticalidade'],['recursividade','criatividade'],['piraha-debate','gramatica-universal'],['aquisicao','pobreza-estimulo'],['tema-rema','informatividade'],['funcoes-linguagem','halliday-dik'],['marcacao','iconicidade'],['figura-fundo','informatividade'],['fonetica','fonologia'],['vozeamento','articulacao'],['fonema','alofonia'],['morfema','fonema'],['flexao-derivacao','polissintese'],['semantica','pragmatica'],['texto','conversacao']];
const seen=new Set(window.TL1_COMPARISONS.map(p=>p.join('|')));
window.TL1_COMPARISONS.push(...pairs.filter(p=>!seen.has(p.join('|'))));
})();
