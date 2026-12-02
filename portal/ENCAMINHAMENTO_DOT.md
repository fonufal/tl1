# Portal TL1 — fase visual (02/12/2026)

A raiz passa a ser a entrada institucional do Portal TL1. Identidade aprovada: preto, branco natural, cinza e azul elétrico; título com recorte geométrico horizontal, metade inferior transladada lateralmente, intervalo vertical mínimo, uma linha azul. CSS compartilhado, sem bibliotecas de UI. A prévia pública é explícita e usa exclusivamente dados fictícios, não representa autenticação. As unidades exibidas provêm de data/conceitos.js; ainda não constituem programação oficial de aulas.

Teoria em Voz Alta permanece no mesmo diretório, em voz-alta.html; CSS, JS, dados e localStorage preservados. Âncoras antigas de raiz são encaminhadas. O endereço sem âncora agora abre o portal, por decisão do docente. Apresentações e quiz anterior não modificados. A antiga proposta editorial foi preservada em portal/estudo-editorial.html.

## Encaminhamento ao DOT (não implementado nesta fase)
- Autenticação Google compartilhada via Firebase existente, vínculo independente da reserva de tópico, autorização no backend por turma/semestre e papel; testar login, saída, retorno ao QR e acesso indevido. Não publicar dados estudantis no GitHub.
- Configuração semestral sem editar código; calendário opcional; validar classificação das leituras com programa oficial e permissões dos textos no Drive.
- Apresentações configuráveis: individual/grupo, duração, tópicos ou DOI de artigos de Cadernos de Linguística, transações para exclusividade, cronômetro e avaliação por pares opcionais; preservar dados e URLs existentes.
- Frequência: duas chamadas por encontro de quatro tempos, QR temporário validado no servidor, confirmação após gravação, idempotência, correções auditadas, histórico individual, matriz e exportação conforme SIGAA (não presumir importação direta).
- Em questão: hipótese, evidência, aplicação, reconsideração e confiança opcional; resultados agregados apenas após encerramento da resposta; sem ranking, bônus por velocidade ou nota automática. Discussão oral não obrigatória. Revisar questões com docente.
- Avisos por turma, cópia para SIGAA; painel docente com autorização real; segregação por oferta, retenção e acessibilidade. Homologar regras combinadas existentes antes de produção.
- Aplicar a mesma identidade a módulos após aprovação visual; testar 320–1440px, zoom, teclado, leitores de tela, contraste, fluxo completo, console, regressões e publicação.


### Padrão tipográfico definitivo — aprovado em 02/12/2026

A versão 6 da entrada foi aprovada expressamente pelo docente como referência para todos os títulos principais do Portal TL1, inclusive nos módulos a integrar e na área administrativa. Usar caixa alta, sans-serif pesada, recorte horizontal geométrico da palavra e deslocamento lateral da metade inferior. Preservar o intervalo vertical perceptível e uma única linha azul fina no recorte, sem duplicação visual de palavras. Valores canônicos do componente CSS `.cut`: desktop `--gap: .10em`, `--shift: .19em`; mobile `--gap: .09em`, `--shift: .16em`. Manter a proporção em relação ao tamanho da letra e a legibilidade; títulos de mais de uma linha seguem a composição aprovada (recorte na linha final). Não aplicar o efeito a subtítulos correntes ou itens de navegação. Não alterar a identidade sem autorização expressa. Reutilizar o componente compartilhado e validar visualmente em desktop e mobile.


### Página inicial do estudante — 02/12/2026

A rota `?preview=1#home` apresenta a composição pós-login: título INÍCIO com `.cut` canônico, último aviso em destaque, índice de seis módulos e acesso ao SIGAA, sem duplicar o menu nessa tela. Desktop em duas colunas centralizadas na área útil; mobile em coluna única compacta. O período e o aviso são exemplos públicos; na autenticação definitiva, carregar apenas dados autorizados da oferta e ocultar controles de prévia/docente para estudantes. A entrada pública segue sem links de prévia ou de Teoria em Voz Alta.


### Apresentações — novo módulo aprovado para avaliação visual (02/12/2026)

Prévia independente em `portal/apresentacoes/`, com CSS canônico compartilhado. O índice do portal encaminha a esta prévia, e o sistema legado em `apresentacoes/` permanece intacto. As telas são demonstrativas e não autenticadas; não inserir nomes, notas, links ou arquivos reais. Estado em memória de uma aba, sem sincronização entre dispositivos. Professor cria atividades em rascunho e disponibiliza/retira da página; estado vazio exibe "Não há nenhuma atividade prevista no momento". Seleção exclusiva POR ATIVIDADE, individual ou em grupo, com confirmação e tópicos determinados pelo professor (referência, título, DOI; livro, níveis de análise ou artigo). Separar matrícula autorizada de reserva. Em produção, transações atômicas para reserva e associação de participantes, grupo composto apenas de estudantes elegíveis, consentimento/confirmação dos membros e impedimento de duplicidade por atividade. Não expor nomes dos demais estudantes na lista pública de tópicos.

Modalidade presencial: reaproveitar sorteio, estado da sessão, projeção em tela cheia, duração configurável e avaliação opcional por pares; nota 0–10, uma avaliação válida por avaliador/apresentação, sem autoavaliação nem avaliação de membro do próprio grupo. Preservar a média aritmética do sistema anterior, apresentar contagem esperada/recebida, sem converter ausência de avaliações em zero; média em aberto até conferência. Sincronização em tempo real e validação de janelas no servidor. Projeção restrita a sessão docente; nada de matrículas, e-mails ou notas projetadas.

Modalidade entrega: PDF e/ou link, instruções, prazo, confirmação server-side, controle de revisões conforme política docente, armazenamento privado. Professor gera planilha por atividade com identificação, matrícula dos integrantes, tópico, link autorizado de download, links complementares, data/status e nota editável; monitoria autorizada com acesso estritamente necessário, devolução ao professor e conferência antes de lançamento oficial no SIGAA. CSV demonstrativo disponível; PDF local não possui URL persistente. Avaliar Google Drive com permissões restritas, sem habilitar plano Firebase pago; nunca usar links públicos para documentos estudantis. A nota e a avaliação não são publicadas automaticamente. Validar fluxo completo, autorizações, concorrência, acesso aos arquivos, ausência de dados públicos, exportação, compatibilidade e migração antes da implantação.
