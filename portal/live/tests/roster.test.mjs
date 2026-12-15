import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoster,previewRoster,normalizeEmail,classifyRosterRow,commitRosterChunks,ROSTER_INPUT_LIMIT,ROSTER_TRANSACTION_ROWS} from '../roster.mjs';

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

const address=i=>'teste'+i+'@example.test';
const addresses=n=>Array.from({length:n},(_,i)=>address(i)).join('\n');
test('uma única lista no limite existente é dividida só em transações internas',async()=>{
 const raw=addresses(ROSTER_INPUT_LIMIT), rows=parseRoster(raw);
 assert.equal(rows.length,250);
 assert.throws(()=>parseRoster(addresses(ROSTER_INPUT_LIMIT+1)),/250 linhas/);
 const received=[],progress=[];
 const out=await commitRosterChunks(rows,async chunk=>{assert.ok(chunk.length<=ROSTER_TRANSACTION_ROWS);received.push(...chunk);return {added:chunk.length,indexed:0,unchanged:0}},snap=>progress.push(snap));
 assert.deepEqual(received,rows);assert.deepEqual(out,{added:250,indexed:0,unchanged:0});
 assert.equal(progress.length,125);assert.deepEqual(progress.at(-1),{...out,confirmed:250,total:250});
 assert.equal(progress[0].confirmed,2);
});
test('interrupção e confirmação perdida permitem repetir a mesma lista sem duplicar',async()=>{
 const rows=parseRoster(addresses(53)),stored=new Set(),audits=[];
 let calls=0;
 const write=async(chunk)=>{
  const added=chunk.filter(row=>!stored.has(row.email));
  for(const row of added){stored.add(row.email);audits.push(row.email)}
  return {added:added.length,indexed:0,unchanged:chunk.length-added.length};
 };
 await assert.rejects(commitRosterChunks(rows,async chunk=>{
  const out=await write(chunk);
  if(++calls===13)throw Error('Conexão interrompida após gravação');
  return out;
 }),e=>e.progress?.added===24&&e.progress?.confirmed===24&&e.progress?.total===53&&/Confira a mesma lista na mesma turma/.test(e.message));
 assert.equal(calls,13);assert.equal(stored.size,26);
 assert.deepEqual(await commitRosterChunks(rows,write),{added:27,indexed:0,unchanged:26});
 assert.equal(stored.size,53);assert.equal(audits.length,53);
});
test('falha no primeiro lote não afirma que o servidor não gravou',async()=>{
 const rows=parseRoster(addresses(4));
 await assert.rejects(commitRosterChunks(rows,async()=>{throw Error('sem resposta')}),e=>e.progress?.confirmed===0&&/pode ter sido gravado/.test(e.message));
});
