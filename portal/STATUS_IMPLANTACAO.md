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
