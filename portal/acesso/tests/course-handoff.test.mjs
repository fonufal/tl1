import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeCourseHandoff} from '../course-core.mjs';

const current={term:'2026.2',scope:'class_b',lessonId:'encontro-09',date:'2026-11-20',completedTime:'10:30',state:'ministrada',unit:'Sintaxe',title:'Aula fictícia',description:'Apenas dados de teste.',readings:[{title:'Leitura de teste'}],pdfId:'fixture_pdf_1234567890',originalId:'fixture_pptx_1234567890'};
test('decodifica pacote de rascunho legado e v1 sem produzir publicação',()=>{
 const prior=decodeCourseHandoff(JSON.stringify(current));
 assert.deepEqual(decodeCourseHandoff(JSON.stringify({...current,version:1})),prior);
 assert.equal(prior.scope,'class_b');
 assert.equal(prior.pdfId,current.pdfId);
 assert.equal(prior.readings[0].href,'');
 assert.equal(prior.downloadVerified,undefined);
});
test('exige escopo explícito; não converte automaticamente dados ambíguos para TODAS',()=>{
 assert.throws(()=>decodeCourseHandoff(JSON.stringify({...current,scope:undefined})),/turma/);
 assert.equal(decodeCourseHandoff(JSON.stringify({...current,scope:'TODAS'})).scope,'TODAS');
});
test('não aceita campos de publicação, dados administrativos ou versão desconhecida',()=>{
 for(const extra of [{aclConfirmed:true},{publishedAt:1},{revision:99},{emails:['teste@example.invalid']},{version:2}])
  assert.throws(()=>decodeCourseHandoff(JSON.stringify({...current,...extra})),/sem dados de publicação/);
 assert.throws(()=>decodeCourseHandoff(JSON.stringify({...current,readings:[{title:'X',emails:[]}]})),/somente título e endereço/);
 for(const raw of ['null','[]','{',' '.repeat(26001)])assert.throws(()=>decodeCourseHandoff(raw));
});
