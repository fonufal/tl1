import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {reconcileProductionRules} from '../reconcile-production-rules.mjs';
const active="rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /regraAtiva/{doc} { allow read: if false; }\n  }\n}";
const marker='    // CANDIDATO: namespace isolado. Não publicar sem emulador e revisão.';
const candidate=active.replace('    match /regraAtiva/{doc} { allow read: if false; }', '    match /legadoInativo/{doc} { allow read: if false; }\n'+marker+'\n    match /portalV2Config/{doc} { allow read: if false; }');
const sha=s=>createHash('sha256').update(s).digest('hex');
test('preserva a regra ativa e incorpora apenas o segmento V2',()=>{
 const combined=reconcileProductionRules(Buffer.from(active),candidate,sha(active));
 assert.ok(combined.includes('    match /regraAtiva/{doc} { allow read: if false; }'));
 assert.ok(combined.includes('match /portalV2Config'));
 assert.ok(!combined.includes('legadoInativo'));
});
test('não aceita origem modificada ou já com V2 nem marcador ausente',()=>{
 assert.throws(()=>reconcileProductionRules(Buffer.from(active+'\n'),candidate,sha(active)),/SHA/);
 assert.throws(()=>reconcileProductionRules(Buffer.from(candidate),candidate,sha(candidate)),/já contém V2/);
 assert.throws(()=>reconcileProductionRules(Buffer.from(active),active,sha(active)),/Marcador/);
});
