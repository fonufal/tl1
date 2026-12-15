import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function runAclTests(source,test,assert){
 function fixture(){
  const c={term:'2026.2',pilot:false,ownerEmail:'teacher@example.test',classIds:['c1']},owner='fixture',author='author@example.test',reader='reviewer@example.test';
  const row={fileId:'pdf123',term:c.term,binding:{kind:'delivery',cls:'c1',act:'a',topic:'t',uid:'u',author},grants:{}};
  const actual=[{id:'owner',type:'user',role:'owner',emailAddress:c.ownerEmail},{id:'author',type:'user',role:'reader',emailAddress:author}];
  const keys=x=>'k:'+x;
  let next=0,failAfterCreate=false,saves=0,removed=[];
  const perms=()=>JSON.parse(JSON.stringify(actual));
  const drive={Permissions:{create:(x)=>{const p={...x,id:'p'+(++next)};actual.push(p);if(failAfterCreate){failAfterCreate=false;throw Error('lost response')}return p},remove:(id,pid)=>{const at=actual.findIndex(x=>x.id===pid);if(at<0)throw Error('not found');removed.push(pid);actual.splice(at,1)}}};
  const api=new Function('Drive','perms_','key_','aclSave_',source.replace(/function aclSave_\([\s\S]*?\n}/,'')+'\nreturn {aclReconcile_,aclLease_,aclSameLease_,aclStable_,aclDesired_}') (drive,perms,keys,()=>saves++);
  const grant=api.aclLease_(reader,'peer',Date.now()+3600000),base=[c.ownerEmail,author];
  const run=(desired=[grant],opts={})=>api.aclReconcile_(c,owner,row,desired,base,opts);
  return {api,c,row,reader,actual,grant,run,keys,removed,lose:()=>{failAfterCreate=true},saves:()=>saves};
 }
 test('concede e revoga somente a permissão gerida',()=>{const x=fixture();assert.equal(x.run().done,true);assert.equal(x.row.grants[x.keys(x.reader)].state,'managed');assert.equal(x.actual.length,3);assert.equal(x.run([]).done,true);assert.equal(x.actual.length,2);assert.equal(x.removed.length,1)});
 test('retoma criação cujo recibo foi perdido',()=>{const x=fixture();x.lose();assert.throws(()=>x.run());assert.equal(x.row.grants[x.keys(x.reader)].state,'intent');assert.equal(x.run().done,true);assert.equal(x.actual.length,3);assert.equal(x.row.grants[x.keys(x.reader)].state,'managed')});
 test('não adota nem remove leitor preexistente',()=>{const x=fixture();x.actual.push({id:'manual',type:'user',role:'reader',emailAddress:x.reader});assert.throws(()=>x.run());assert.equal(x.removed.length,0);assert.equal(x.actual.length,3)});
 test('não remove permissão alterada fora do portal',()=>{const x=fixture();x.run();x.actual[2].role='writer';assert.throws(()=>x.run([]));assert.equal(x.removed.length,0)});
 test('bloqueia ACL pública',()=>{const x=fixture();x.actual.push({id:'public',type:'anyone',role:'reader'});assert.throws(()=>x.run());assert.equal(x.actual.length,3)});
 test('lotes respeitam limite e retomam',()=>{const x=fixture(),desired=Array.from({length:25},(_,i)=>x.api.aclLease_('u'+i+'@example.test','peer',Date.now()+3600000));assert.equal(x.run(desired,{maxChanges:20}).done,false);assert.equal(x.actual.length,22);assert.equal(x.run(desired,{maxChanges:20}).done,true);assert.equal(x.actual.length,27)});
 test('lease de par não permanece ao mudar prazo',()=>{const x=fixture();x.run();const renewed=x.api.aclLease_(x.reader,'peer',Date.now()+7200000);assert.equal(x.run([renewed]).done,true);assert.equal(x.actual.length,3);assert.equal(x.removed.length,1);assert.equal(x.row.grants[x.keys(x.reader)].expiresAt,renewed.expiresAt)});
 test('serviço fechado revoga leitores geridos sem consultar turma ou lista antiga',()=>{const x=fixture();x.run();const plan=x.api.aclDesired_(x.c,'fixture',x.row,null);assert.deepEqual(plan.desired,[]);assert.equal(x.run(plan.desired,{allowAdd:false}).done,true);assert.equal(x.actual.length,2);assert.equal(x.removed.length,1)});
 test('turma retirada revoga concessões sem consultar documentos fora do escopo',()=>{const x=fixture();x.run();const plan=x.api.aclDesired_({...x.c,classIds:['c2']},'fixture',x.row,{presentationsEnabled:true});assert.deepEqual(plan.desired,[]);assert.equal(x.run(plan.desired,{allowAdd:false}).done,true);assert.equal(x.actual.length,2)});
 test('slides fechados não exigem acesso a lista ou aula',()=>{const x=fixture();const plan=x.api.aclDesired_(x.c,'fixture',{binding:{kind:'slides',lessonId:'a',classes:['old']}},null);assert.deepEqual(plan,{base:[x.c.ownerEmail],desired:[]})});
 test('estabilidade de mapas no diário',()=>{const x=fixture();assert.equal(x.api.aclStable_({a:1,b:['a']}),x.api.aclStable_({b:['a'],a:1}))});
}

runAclTests(readFileSync(new URL('../arquivos/Acl.gs',import.meta.url),'utf8'),test,assert);
