# Autorização restrita de Arquivos e Frequência (candidato fechado)

A autenticação interativa do Portal TL1 continua exclusivamente Google. As três identidades técnicas são diferentes e usam a mesma classe de claim assinada, mas UID, e-mail sintético, sessão e concessão de cada papel são distintos, sem papéis administrativos, sem IAM de dados e sem chaves de assinatura nos Apps Scripts. O token de atualização fica apenas em propriedades privadas e gera ID tokens Firebase submetidos às regras. A desativação da concessão live corta as operações mesmo antes da expiração dos tokens já emitidos. Nenhum cliente recebe a credencial do serviço.

- **Arquivos:** [readme operacional](arquivos/README.md). Manifesto `drive.file`, seleção explícita de PDF individual, diário e recibos sujeitos a grant próprio. O Apps Script automático precisa de vinculação controlada a um projeto Cloud administrável existente para o Picker; o aceite móvel, consentimento `drive.file`, validação da conta proprietária institucional e teste real de revogação são etapas distintas.
- **Frequência:** [readme operacional](frequencia/service/README.md). Identidade própria restringe o acesso ao local autorizado e grava presença inicial mais auditoria num único commit. Correções de docente continuam versionadas. A aplicação não grava coordenadas de estudantes. É indispensável validar a troca de credencial e a chamada completa em homologação com dados sintéticos antes da liberação.
- **Verificador de entregas públicas:** [protocolo](ENTREGA_DRIVE_INTEGRIDADE.md). O seu token Firebase não grava o diário privado nem a frequência; a consulta do PDF público ao Drive não usa OAuth de usuário.
- **Bootstrap restrito:** em homologação, comprovar o bloqueio de autocadastro antes de abrir Password temporariamente; um operador já autorizado cria os UIDs técnicos no Firebase e faz um login inicial por papel. Desativar Password novamente, validar a renovação sem Password habilitado e manter somente os refresh tokens separados nas propriedades privadas. Não criar Gmail, chave de conta de serviço, novo projeto, faturamento ou papel IAM. Não vincular um perfil humano. Desativar a concessão antes de revogar credenciais.
- **Produção:** nenhuma troca de aplicação, provider, credencial, URL/QR ou regra ativa faz parte deste candidato. Não alterar SIGAA ou liberar a oferta.

## Ensaios locais de escopo

Com as dependências Firebase do repositório e o Firestore Emulator local (projeto `demo-*`), executar em série para não compartilhar limpeza concorrente de fixtures:
```sh
node --test portal/frequencia/qr-auth.test.mjs portal/tests/file-service-refresh.test.mjs
node --test --test-concurrency=1 portal/frequencia/qr-rules.test.mjs portal/frequencia/firestore.test.mjs
node portal/tests/file-service.rules.test.mjs
node --test portal/tests/services-auth-emulator.test.mjs # requer também o Auth Emulator local
```
O ensaio Auth + Firestore local obtém ID tokens do Auth Emulator, via bootstrap e renovação com identidades sintéticas distintas, e verifica o REST do Firestore para pares atômicos, acesso ao diário, recibo público, negações cruzadas e revogação eficaz. O CI focado executa somente essas suítes e não implanta. O teste não certifica consentimento Google, emissão por um administrador real nem a cadeia operacional do Apps Script.
