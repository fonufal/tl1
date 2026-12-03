# Piloto de aceitação com duas contas Google

Complementa o roteiro e não autoriza corte em produção. Não cadastrar contas de alunos, administradores ou pessoas comuns como substitutas. Usar duas identidades de teste especificamente indicadas para o piloto; não coletar senha, código MFA, cookies ou tokens. A sessão de operador/docente deve permanecer em outro perfil. Aparência móvel emulada não substitui aparelhos reais.

## Preparação anterior à autenticação

- Repetir as suítes somente nos emuladores. Cadastro completo pelo SDK: `firebase emulators:exec --project demo-tl1-roster --config portal/live/firebase.roster-emulator.json --only firestore,auth 'node portal/live/tests/roster-sdk.test.mjs'`. Usa apenas loopback, Google sintético, lista de 25 endereços fictícios sem metadados, escrita auditada, repetição idempotente, duas turmas, negação cruzada e revogação.
- Verificar em outro perfil que o Firebase existente continua Spark, que o domínio do Pages está autorizado e que as regras publicadas não mudaram em relação ao backup. Não criar projeto, banco adicional, serviço pago ou infraestrutura local. A versão de piloto deve usar rotas exclusivas de homologação, sem entrada nas páginas das turmas reais, mantendo raiz, ferramentas legadas e QR atuais. Só ativar o Portal V2 com oferta exclusivamente fictícia, em janela combinada, após examinar e validar as regras atuais; se houver V2 real, não sobrescrever o documento de configuração. Nenhuma lista de testes, URL de PDF ou dado de produção no GitHub.
- Produzir a prévia por lista explícita de arquivos com `node portal/live/build-pilot-pages.mjs /tmp/tl1-pages/_piloto-tl1` (criar a pasta pai antes). Publicar somente na subpasta `_piloto-tl1/` do Pages existente, depois de verificar que a mudança não altera caminhos anteriores. A prévia recusa uma configuração sem `pilotOnly`. A configuração do piloto deve listar somente duas turmas com prefixo `piloto-`, definir oferta com o mesmo prefixo e fixar um prazo `pilotUntil` curto; as regras negam acesso depois desse prazo mesmo se a limpeza manual atrasar. Resolver o horário do piloto antes de colocar o prazo e manter acesso do operador para revogação.
- Preparar dois encontros equivalentes de turmas fictícias distintas e três PDFs privados: A-v1, A-v2 e B-v1. Validar fabricante do PDF, texto, número de páginas, hash e acl somente para o proprietário. Não publicar, compartilhar ou criar permissões de pasta antes de identificar as duas contas de teste.
- Para a primeira sessão real, listar somente os dois endereços (canal privado) e confirmar, por metadados/escopo, que não possuem função administrativa nem vínculo com turma real. No painel docente, selecionar a turma A e colar somente o respectivo e-mail; repetir para B. Somente então preparar o ingresso Google. O titular deve entrar e completar a autenticação de cada conta, quando necessário, em perfis de navegador separados, sem mandar credenciais pelo chat.

## Registro de aceite (sem identificadores pessoais)

| ID | Verificação | Prova esperada |
|---|---|---|
| A1 | Login A/B em perfis independentes, incluindo URL com turma inversa | Uma autenticação Google, turma correta sem formulário, confirmação ou seletor adicional, ambas sem poderes administrativos |
| A2 | Portal → Apresentações, Frequência, Em questão e Teoria em Voz Alta | Mesma sessão, ao navegar e ao abrir módulos em aba nova da mesma origem e perfil; fechamento da sessão testado |
| A3 | URLs diretas portal/Firestore/Drive do outro lado | A e B recebem negação recíproca para conteúdo, histórico individual e arquivo; abrir incógnito não devolve bytes de PDF |
| A4 | Após registrar um histórico individual, sair, fechar o perfil, entrar da segunda máquina/aparelho | Mesmo histórico, do mesmo titular, carregado do servidor; a outra conta nunca recebe o resultado |
| A5 | Importação, tentativa repetida e tentativa de duplicação em outra turma | Somente e-mails; confirmação de gravação, repetição sem duplicata e impossibilidade de associação ativa conflitante |
| A6 | Publicar A-v1 e B-v1, baixar ambas, trocar A-v1 por A-v2 | Cada versão aparece imediatamente abaixo da descrição certa; assinatura PDF, hash esperado e variante B inalterada; A-v1 deixa de aparecer e o acesso direto fica negado após revogação no Drive |
| A7 | Chrome desktop, Safari iOS e Chrome Android físicos | Registro por dispositivo e navegador; capturas sem e-mail, nome de perfil ou identificadores de documentos privados |

No download, HTTP 200 com HTML de login/bloqueio **não** equivale a arquivo. Verificar os bytes no próprio navegador e comparar SHA-256, sem enviar o PDF a serviço externo.

## Encerramento obrigatório

1. Arquivar matriz sanitizada, versões testadas e hashes no Drive restrito; preservar dados originais e trilha de auditoria.
2. No painel, revogar os dois vínculos de teste e verificar que não ingressam em sessão nova. Manter o histórico fictício isolado e desativar as funcionalidades do piloto; não conceder acesso histórico. Nenhum teste entra no SIGAA.
3. Drive: arquivo por arquivo, revogar o acesso dos leitores de teste, não mexer nas permissões herdadas de outros itens. Conferir a ACL e repetir os downloads em nova sessão. Manter os PDFs em arquivo institucional privado, sem vínculos na interface real. Cópias já baixadas não podem ser revogadas.
4. Retirar a publicação de homologação ou confirmar que sua entrada ficou desativada no Pages; nenhuma amostra, material ou vínculo de teste nas turmas reais. Conferir novamente os URLs atuais e confirmar que os QR não foram ativados pelo piloto.
