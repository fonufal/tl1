# Autorização restrita de Arquivos e Frequência (candidato fechado)

A autenticação interativa do Portal TL1 continua exclusivamente Google. As duas identidades de operação são diferentes, com claims diferentes, sem papéis administrativos, sem IAM de dados e sem chaves de assinatura nos Apps Scripts. O token de atualização fica apenas em propriedades privadas e gera ID tokens Firebase submetidos às regras. A desativação da concessão live corta as operações mesmo antes da expiração dos tokens já emitidos. Nenhum cliente recebe a credencial do serviço.

- **Arquivos:** [readme operacional](arquivos/README.md). Manifesto `drive.file`, seleção explícita de PDF individual, diário e recibos sujeitos a grant próprio. O Apps Script automático precisa de vinculação controlada a um projeto Cloud administrável existente para o Picker; o aceite móvel, consentimento `drive.file`, validação da conta proprietária institucional e teste real de revogação são etapas distintas.
- **Frequência:** [readme operacional](frequencia/service/README.md). Identidade própria restringe o acesso ao local autorizado e grava presença inicial mais auditoria num único commit. Correções de docente continuam versionadas. A aplicação não grava coordenadas de estudantes. É indispensável validar a troca de credencial e a chamada completa em homologação com dados sintéticos antes da liberação.
- **Bootstrap:** para cada serviço, o administrador usa somente um emissor/teste administrativo já autorizado, temporário e externo ao Apps Script para provisionar e trocar o token custom. Nenhum papel de assinatura ou IAM deve ser concedido aos Apps Scripts nem à identidade operacional. Se não houver emissor autorizado e seguro, manter os módulos fechados.
- **Produção:** nenhuma troca de aplicação, provider, credencial, URL/QR ou regra ativa faz parte deste candidato. Não alterar SIGAA ou liberar a oferta.

## Ensaios locais de escopo

Com as dependências Firebase do repositório e o Firestore Emulator local (projeto `demo-*`), executar em série para não compartilhar limpeza concorrente de fixtures:
```sh
node --test portal/frequencia/qr-auth.test.mjs
node --test --test-concurrency=1 portal/frequencia/qr-rules.test.mjs portal/frequencia/firestore.test.mjs
node portal/tests/file-service.rules.test.mjs
node --test portal/tests/services-auth-emulator.test.mjs # requer também o Auth Emulator local
```
O ensaio Auth + Firestore local obtém ID tokens do Auth Emulator, via bootstrap e renovação com identidades sintéticas distintas, e verifica o REST do Firestore para pares atômicos, acesso ao diário, negações cruzadas e revogação eficaz. O CI focado executa somente essas suítes e não implanta. O teste não certifica consentimento Google, emissão por um administrador real nem a cadeia operacional do Apps Script.
