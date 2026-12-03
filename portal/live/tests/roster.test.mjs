import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoster,previewRoster,normalizeEmail,classifyRosterRow} from '../roster.mjs';

test('listas autorizadas aceitam Google externo sem exigir nome, matrícula ou domínio UFAL',()=>{
 const json=JSON.stringify([{email:' Ficticio.Mais+Alias@EXAMPLE.test '}]);
 assert.deepEqual(parseRoster(json),[{email:'ficticio.mais+alias@example.test',name:'',registration:''}]);
 assert.notEqual(normalizeEmail('a.b@example.test'),normalizeEmail('ab@example.test'));
 assert.notEqual(normalizeEmail('a@example.test'),normalizeEmail('a+x@example.test'));
 assert.equal(normalizeEmail('x/y@ufal.br'),null);
 assert.equal(normalizeEmail('a@invalid'),null);
});
test('texto, CSV com metadados opcionais, BOM e aspas duplas',()=>{
 assert.deepEqual(parseRoster('one@example.test\ntwo@example.test').map(x=>x.email),['one@example.test','two@example.test']);
 assert.deepEqual(parseRoster('\uFEFFnome;e-mail;matrícula\n"Nome; Fictício";a@example.test;0012'),[{email:'a@example.test',name:'Nome; Fictício',registration:'0012'}]);
 assert.deepEqual(parseRoster('email,name\na@example.test,"Nome ""Fictício"""'),[{email:'a@example.test',name:'Nome "Fictício"',registration:''}]);
});
test('prévia distingue duplicatas exatas, divergências e entradas inválidas',()=>{
 const {rows,duplicates,invalid,conflicts}=previewRoster('email,name\na@example.test,Fictício\n A@example.test ,\na@example.test,Outro\nsem-email,Outro');
 assert.equal(rows.length,1);assert.deepEqual(duplicates,[3]);assert.deepEqual(invalid,[5]);assert.deepEqual(conflicts,[{line:4,withLine:2}]);
 assert.throws(()=>parseRoster('email,name\na@example.test,Fictício\na@example.test,Outro'));
 assert.equal(parseRoster('a@example.test\nA@example.test').length,1);
});
test('índice exige vínculo exato e fim da ambiguidade antes da primeira autenticação',()=>{
 const row={email:'pessoa@example.test',name:'',registration:''}, active={name:'',active:true,uid:''}, A='a', B='b';
 assert.equal(classifyRosterRow(row,A,null,new Map()).state,'add');
 assert.equal(classifyRosterRow(row,A,null,new Map([[A,active]])).state,'index');
 assert.equal(classifyRosterRow(row,A,{active:true,classId:A},new Map([[A,active]])).state,'same');
 assert.equal(classifyRosterRow(row,A,{active:true,classId:A},new Map([[A,active],[B,active]])).state,'conflict');
 assert.deepEqual(classifyRosterRow(row,A,null,new Map([[B,active]])).classIds,[B]);
 assert.equal(classifyRosterRow(row,A,{active:true,classId:A},new Map()).state,'conflict');
 assert.equal(classifyRosterRow(row,A,{active:false,classId:A},new Map([[A,{...active,active:false}]])).state,'conflict');
});
test('metadados divergentes não alteram o cadastro em lote e omissão não os apaga',()=>{
 const existing=new Map([['a',{active:true,name:'Nome existente',registration:'001'}]]);
 assert.equal(classifyRosterRow({name:'',registration:''},'a',{classId:'a',active:true},existing).state,'same');
 assert.equal(classifyRosterRow({name:'Outro',registration:'001'},'a',{classId:'a',active:true},existing).state,'conflict');
});
