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
