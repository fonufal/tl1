import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePackage,safePublicStep,aggregateSafe,pairedSafe,privateDetail,moveStep,csv,controllerWork} from '../model.mjs';
const p={version:1,title:'Atividade de teste',unit:'Unidade',source:'Fonte fictícia',questions:[{id:'q1',topic:'Tópico',prompt:'Enunciado?',options:['A','B','C'],correct:0,explanation:'Explicação privada',source:'Referência'}],steps:[{questionId:'q1',type:'hypothesis',seconds:90,confidence:true},{questionId:'q1',type:'reconsider',confidence:true}]};
test('Validação de estrutura, controle de confiança, etapas independentes e chave privada',()=>{
 const [a,b]=validatePackage(p);
 assert.notEqual(a.id,b.id);assert.equal(a.questionId,b.questionId);
 assert.deepEqual(Object.keys(safePublicStep(a)).sort(),['confidenceEnabled','options','prompt','stepId','topic','type']);
 assert.throws(()=>validatePackage({...p,steps:[{...p.steps[0],confidence:'yes'}]}));
 assert.throws(()=>validatePackage({...p,steps:[{...p.steps[0],seconds:601}]}));
 assert.throws(()=>validatePackage({...p,questions:[{...p.questions[0],correct:3}]}));
});
test('Histórico de hipótese não contém gabarito e etapa avaliável é individual',()=>{
 const [a,b]=validatePackage(p);
 assert.equal(Object.hasOwn(privateDetail(a,{choice:1}),'correct'),false);
 assert.deepEqual(privateDetail(b,null),{stepId:b.id,type:b.type,prompt:b.prompt,options:b.options,choice:null,confidence:'',correct:0,explanation:'Explicação privada',source:'Referência'});
});
test('Agregação não publica UID, desconsidera duplicata e usa denominadores corretos',()=>{
 const [,b]=validatePackage(p);
 const {rows,aggregate}=aggregateSafe(b,[{uid:'a',choice:1,confidence:'high'},{uid:'a',choice:0,confidence:'low'},{uid:'b',choice:0,confidence:'mid'},{uid:'outsider',choice:0,confidence:'low'}],['a','b','c']);
 assert.equal(rows.length,2);assert.deepEqual(aggregate.counts,[1,1,0]);assert.equal(aggregate.participants,3);assert.equal(aggregate.missing,1);assert.equal(aggregate.correct,1);
 assert.deepEqual(aggregate.confidence,{low:{n:0,correct:0},mid:{n:1,correct:1},high:{n:1,correct:0}});
 assert.doesNotMatch(JSON.stringify(aggregate),/uid|outsider/);
});
test('Pareamento exige conteúdo idêntico e os mesmos respondentes; não pontua hipótese',()=>{
 const [a,b]=validatePackage(p),before=[{uid:'a',choice:1},{uid:'b',choice:1}],after=[{uid:'a',choice:0},{uid:'c',choice:0}];
 assert.deepEqual(pairedSafe(a,b,before,after),{n:1,initial:0,final:1,toward:1,away:0,unchanged:0,other:0,changed:1,hypothesisComparison:true});
 assert.equal(pairedSafe(a,{...b,prompt:'Outro enunciado'},before,after),null);
 assert.equal(aggregateSafe(a,before,['a','b']).aggregate.confidence,null);
});
test('Ordem de etapas sem alterar origem e CSV neutraliza fórmulas',()=>{
 const r=[1,2,3];assert.deepEqual(moveStep(r,0,2),[2,3,1]);assert.deepEqual(r,[1,2,3]);
 assert.equal(csv([['Turma','=cmd','a"b']]),'\ufeff"Turma";"\'=cmd";"a""b"');
});

test('Controle usa horário confirmado, retoma estados persistidos e não reabre resultados',()=>{
 const v={runId:'r',stepId:'s1',phase:'question',seconds:10,openedAt:{toMillis:()=>100000}};
 assert.equal(controllerWork(v,true,109999),null);
 assert.equal(controllerWork(v,true,NaN),null);
 assert.equal(controllerWork(v,false,110000),null);
 assert.equal(controllerWork({...v,openedAt:null},true,110000),null);
 assert.deepEqual(controllerWork(v,true,110000),{key:'r/s1/expiry',action:'expiry'});
 assert.deepEqual(controllerWork({...v,phase:'closed'},false,NaN),{key:'r/s1/closed',action:'aggregate'});
 assert.deepEqual(controllerWork({...v,phase:'finalizing'},false,NaN),{key:'r/finalizing',action:'finish'});
 assert.equal(controllerWork({...v,phase:'result'},true,120000),null);
});
