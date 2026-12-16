import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

function runRevisionTests(read, check, Encoder){
 const load=(path,names,extras={})=>new Function(...Object.keys(extras),read(path).replace(/^import .*?;\s*$/gm,'').replace(/^export /gm,'')+'\nreturn {'+names.join(',')+'};')(...Object.values(extras));
 const core=load('portal/live/core.mjs',['aggregate','paired','validateActivity','PHASES','summarizeOwn']);
 const m=load('portal/em-questao/model.mjs',['validatePackage','validateBatch','pairedSafe','safePublicStep','normalizedActivityTitle','controllerWork'],{...core,TextEncoder:Encoder});
 const pres=load('portal/apresentacoes/presentation-core.mjs',['activityInput']);
 const f=load('portal/arquivos/FilesCore.gs',['exactReaders','pdfSignature','publicationTime']);
 const name=new Function(read('portal/live/firebase.js').match(/export function resolvedMemberName[\s\S]*?\n}/)[0].replace('export ','')+';return resolvedMemberName')();
 const ok=(n,x)=>check(n,!!x);
 const throws=fn=>{try{fn();return false}catch{return true}};
 ok('nome cadastrado prioritário',name('Nome cadastrado','Nome Google')==='Nome cadastrado');
 ok('nome Google quando cadastro contém apenas e-mail',name('','Nome Google')==='Nome Google');
 ok('fallback sem nome',name('',undefined)==='Estudante');
 const act={name:'Aula',instructions:'Instruções',kind:'oral',mode:'individual',format:'pdf',seconds:120,ratingSeconds:30,topics:['Tópico'],date:'2026-02-28'};
 ok('data civil válida',pres.activityInput(act).date===act.date);
 ok('data civil impossível rejeitada',throws(()=>pres.activityInput({...act,date:'2026-02-30'})));
 const q={id:'q1',topic:'Tópico',prompt:'Pergunta?',source:'Slide',explanation:'Explicação',options:['A','B','C','D'],correct:1};
 const pkg={version:1,title:'Atividade',unit:'Unidade',source:'Slide',questions:[q],steps:[{questionId:'q1',type:'hypothesis'},{questionId:'q1',type:'reconsider'}]};
 const [b,a]=m.validatePackage(pkg);
 ok('sequência opcional válida',a.type==='reconsider');
 ok('reconsideração órfã rejeitada',throws(()=>m.validatePackage({...pkg,steps:[pkg.steps[1]]})));
 ok('hipótese independente preservada',m.validatePackage({...pkg,steps:[pkg.steps[0]]}).length===1);
 ok('sem resposta no payload público',!('correct' in m.safePublicStep(b)));
 const pair=m.pairedSafe(b,a,[{uid:'u1',choice:0},{uid:'u2',choice:1}],[{uid:'u1',choice:1},{uid:'u2',choice:0}]);
 ok('mudança em ambas as direções',pair.n===2&&pair.toward===1&&pair.away===1&&pair.changed===2);
 const batch={format:'tl1-em-questao-batch-v1',scope:'TODAS',defaultSeconds:60,activities:[pkg]};
 ok('lote válido',m.validateBatch(batch)===batch);
 ok('título duplicado normalizado rejeitado',throws(()=>m.validateBatch({...batch,activities:[pkg,{...pkg,title:' ATIVIDADE '}]})));
 ok('expiração retomada',m.controllerWork({runId:'r',phase:'question',stepId:'s',openedAt:{toMillis:()=>1000},seconds:10},true,11000)?.action==='expiry');
 ok('apuração retomável',m.controllerWork({runId:'r',phase:'closed',stepId:'s'},true,0)?.action==='aggregate');
 const owner={type:'user',role:'owner',emailAddress:'owner@example.org'}, reader={type:'user',role:'reader',emailAddress:'student@example.org'};
 ok('ACL exata',f.exactReaders([owner,reader],'owner@example.org',['student@example.org']));
 ok('ACL pública rejeitada',!f.exactReaders([owner,reader,{type:'anyone',role:'reader'}],'owner@example.org',['student@example.org']));
 ok('ACL com estudante extra rejeitada',!f.exactReaders([owner,reader],'owner@example.org',[]));
 ok('ACL com estudante ausente rejeitada',!f.exactReaders([owner],'owner@example.org',['student@example.org']));
 ok('assinatura PDF',f.pdfSignature(Array.from('%PDF-1.4\n%%EOF',c=>c.charCodeAt(0))));
 ok('arquivo sem assinatura rejeitado',!f.pdfSignature(Array.from('arquivo sem PDF',c=>c.charCodeAt(0))));
 ok('publicação com horário de Maceió',f.publicationTime({date:'2026-12-15',state:'ministrada',completedTime:'14:00'})==='2026-12-15T17:00:00.000Z');
 const now=Date.parse('2026-12-15T17:00:00Z'), date='2026-12-15', cls='c1', uid='u1', email='student@example.org', term='2026.2', wid=date+'-start';
 class Clock extends Date {static now(){return now}}
 const config={projectId:'fixture',pilot:false,classIds:[cls],term}, who={uid,email};
 function scenario({previous=null,active=true,position={latitude:-9.5,longitude:-35.7,accuracy:3},end=now+10000}={}){
  const records=new Map(),writes=[];
  const prefix='projects/fixture/databases/(default)/documents/';
  const put=(p,v)=>records.set(prefix+p,v);
  const typed=v=>Array.isArray(v)?{arrayValue:{values:v.map(typed)}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{doubleValue:v}:{stringValue:v};
  put('portalV2Config/current',{enabled:true,attendanceCandidate:true,attendanceAutoEnabled:true,activeTerm:term,pilotOnly:false,classIds:[cls]});
  put('portalV2Offers/'+term+'/emailAssignments/'+email,{classId:cls,active});
  const p='portalV2Classes/'+cls+'/';
  put('portalV2Classes/'+cls,{term,status:'active'});
  put(p+'eligibleEmails/'+email,{active:true,uid});
  put(p+'members/'+uid,{email});
  put(p+'attendanceSchedule/'+wid,{date,phase:'start',cancelled:false,opensAt:new Date(now-10000).toISOString(),closesAt:new Date(end).toISOString(),locationId:'l',version:1});
  put(p+'locations/l',{latitude:-9.5,longitude:-35.7,accuracy:3,radius:50,version:1});
  if(previous)put(p+'histories/'+uid+'/attendance/'+wid,previous);
  const reply=x=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(x)});
  const fetch=(url,o)=>{const body=JSON.parse(o.payload||'{}');
   if(url.endsWith(':beginTransaction'))return reply({transaction:'fixture-tx'});
   if(url.endsWith(':batchGet'))return reply(body.documents.map(name=>records.has(name)?{found:{name,fields:Object.fromEntries(Object.entries(records.get(name)).map(([k,v])=>[k,typed(v)]))}}:{missing:name}));
   if(url.endsWith(':commit')){writes.push(...body.writes);return reply({commitTime:new Date(now).toISOString(),writeResults:[{},{}]})}
   if(url.endsWith(':rollback'))return reply({});
   throw Error('Unexpected request');
  };
  const code=read('portal/frequencia/service/AttendanceCore.gs')+'\n'+read('portal/frequencia/service/Code.gs');
  const mark=new Function('Date','UrlFetchApp','ScriptApp',code+'\nauthService_=()=>\'fixture-service\';return mark_;')(Clock,{fetch},{getOAuthToken:()=> 'fixture'});
  let result;try{result=mark(config,who,'fixture-student','start',position)}catch{result='denied'}
  return {result,writes};
 }
 const marked=scenario();
 ok('QR grava presença e auditoria juntas',marked.result==='confirmed'&&marked.writes.length===2&&marked.writes.every(w=>w.currentDocument.exists===false));
 ok('QR não persiste coordenadas',! /latitude|longitude|accuracy/.test(JSON.stringify(marked.writes)));
 const duplicate=scenario({previous:{state:'present',date,phase:'start'}});
 ok('QR repetido sem nova gravação',duplicate.result==='confirmed'&&duplicate.writes.length===0);
 const absent=scenario({previous:{state:'absent',date,phase:'start'}});
 ok('QR não sobrescreve falta administrativa',absent.result==='review'&&absent.writes.length===0);
 ok('QR vínculo revogado bloqueado',scenario({active:false}).result==='denied');
 ok('QR fora do perímetro não grava',scenario({position:{latitude:-9.6,longitude:-35.7,accuracy:3}}).result==='outside');
 ok('QR precisão insuficiente não grava',scenario({position:{latitude:-9.5,longitude:-35.7,accuracy:60}}).result==='uncertain');
 ok('QR limite final fechado',scenario({end:now}).result==='closed');
 function notice({state='pending',quota=1,mailFails=false,finalPatchFails=false}={}){
  let sends=0;
  const e={id:'fixture',start:{dateTime:new Date(now).toISOString()},extendedProperties:{private:{tl1Notice:state,tl1Mode:'online'}}};
  const fn=new Function('Calendar','MailApp','Utilities',read('portal/atendimento/Code.gs')+'\nreturn notifyOwner_;')({Events:{patch:(patch,calendar,id)=>{if(finalPatchFails&&patch.extendedProperties.private.tl1Notice==='sent')throw Error('network');return {...e,...patch}}}},{getRemainingDailyQuota:()=>quota,sendEmail:()=>{sends++;if(mailFails)throw Error('mail')}},{formatDate:()=> 'fixture'});
  const r=fn({ownerEmail:'owner@example.org',calendarId:'fixture'},e);return {state:r.extendedProperties.private.tl1Notice,sends};
 }
 const sent=notice();
 ok('aviso confirmado e persistido',sent.state==='sent'&&sent.sends===1);
 const pending=notice({quota:0});
 ok('quota insuficiente deixa aviso pendente',pending.state==='pending'&&pending.sends===0);
 const uncertain=notice({mailFails:true});
 ok('falha ambígua marcada',uncertain.state==='uncertain'&&uncertain.sends===1);
 ok('aviso ambíguo não reenviado',notice({state:'uncertain'}).sends===0);
 ok('aviso enviado não reenviado',notice({state:'sent'}).sends===0);
 const half=notice({finalPatchFails:true});
 ok('falha ao persistir confirmação não gera reenvio',half.state==='sending'&&half.sends===1&&notice({state:'sending'}).sends===0);
}

runRevisionTests(p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8'),(name,result)=>test(name,()=>assert.ok(result)),TextEncoder);


// Test the actual configuration loaders of each independent Apps Script deployment.
const pilotServices=[
 ['Arquivos','portal/arquivos/Code.gs','config_','TL1_FILES_CONFIG'],
 ['Atendimento','portal/atendimento/Code.gs','cfg_','TL1_BOOKING_CONFIG'],
 ['Frequência','portal/frequencia/service/Code.gs','config_','TL1_ATTENDANCE_CONFIG']
];
const pilotFixture={
 enabled:true,pilot:true,term:'piloto-20261215',classIds:['piloto-20261215-a','piloto-20261215-b'],
 ownerEmail:'admin@example.test',testEmails:['a@example.test','b@example.test','c@example.test'],
 apiKey:'fixture',projectId:'fixture',deliveryFolderId:'folder1',courseFolderId:'folder2',
 firebaseApiKey:'fixture',calendarAccess:'app-created',externalConflictsPolicy:'manual-confirmed',calendarId:'c_fixture@group.calendar.google.com',primaryCalendarId:'official-calendar',
 conflictCalendarIds:['c_fixture@group.calendar.google.com'],room:'fixture',meetUrl:'https://meet.google.com/abc-defg-hij'
};
for(const [label,path,loader,property] of pilotServices){
 const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
 const load=new Function('PropertiesService','validKey','bookingSlots',source+'\nreturn '+loader+'();');
 const read=overrides=>load({getScriptProperties:()=>({getProperty:key=>{
   if(label==='Atendimento'&&key==='TL1_BOOKING_APP_CALENDAR_ID')return pilotFixture.calendarId;
   if(label==='Atendimento'&&key==='TL1_BOOKING_APP_CALENDAR_MODE')return overrides.pilot===false?'production':null;
   assert.equal(key,property);return JSON.stringify({...pilotFixture,...overrides});
 }})},x=>typeof x==='string'&&/^[A-Za-z0-9_-]+$/.test(x),()=>[]);
 test(label+': piloto aceita dois ou três estudantes distintos e normaliza lista',()=>{
   assert.deepEqual(read({testEmails:[' A@example.test ','B@example.test']}).testEmails,['a@example.test','b@example.test']);
   assert.deepEqual(read({}).testEmails,pilotFixture.testEmails);
 });
 test(label+': piloto rejeita lista vazia, excessiva, inválida, repetida ou com administrador',()=>{
   for(const testEmails of [[],['a@example.test'],[...pilotFixture.testEmails,'d@example.test'],['a@example.test',' A@example.test '],['a@example.test',' ADMIN@example.test '],['a@example.test','x/y@example.test'],['a@example.test',null]])assert.throws(()=>read({testEmails}));
   assert.throws(()=>read({ownerEmail:''}));
 });
 test(label+': piloto exige duas turmas fictícias distintas da oferta isolada',()=>{
   for(const classIds of [[],['piloto-20261215-a'],['piloto-20261215-a','piloto-20261215-a'],['piloto-20261215-a','turma-real'],['piloto-20261215-a','piloto-20261216-b']])assert.throws(()=>read({classIds}));
   assert.throws(()=>read({term:'2026.2'}));
 });
 test(label+': produção desabilitada e configuração válida de produção preservadas',()=>{
   assert.throws(()=>read({enabled:false}));
   assert.equal(read({pilot:false,term:'2026.2',classIds:['turma-real'],testEmails:undefined}).pilot,false);
 });
}
test('Atendimento: piloto não aceita calendário institucional principal',()=>{
 const source=readFileSync(new URL('../../portal/atendimento/Code.gs',import.meta.url),'utf8');
 const load=new Function('PropertiesService','bookingSlots',source+'\nreturn cfg_();');
 assert.throws(()=>load({getScriptProperties:()=>({getProperty:()=>JSON.stringify({...pilotFixture,calendarId:pilotFixture.primaryCalendarId})})},()=>[]));
});


// Actual service authorization and media delivery with in-memory Drive/Firestore adapters.
function privatePdfFixture(){
 const source=['portal/arquivos/FilesCore.gs','portal/arquivos/Code.gs','portal/arquivos/Acl.gs'].map(p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8')).join('\n');
 const c={term:'piloto-20261215',pilot:true,ownerEmail:'teacher@example.test',classIds:['piloto-20261215-a','piloto-20261215-b'],testEmails:['reviewer@example.test','author@example.test','outside@example.test'],deliveryFolderId:'deliveries',aclWorkerEnabled:true};
 const cls=c.classIds[0],act='activity',topic='assigned',uid='author',id='managedpdf',reviewer='reviewer@example.test',author='author@example.test',now=Date.now(),deadline=new Date(now+600000).toISOString(),hash='a'.repeat(64);
 const root=['portalV2Classes',cls,'presentationActivities',act],rec=new Map(),put=(p,v)=>rec.set(p.join('/'),v),get=p=>rec.get(p.join('/'))??null;
 const portal={enabled:true,activeTerm:c.term,pilotOnly:true,pilotUntil:deadline,classIds:c.classIds,peerDeliveryEnabled:true,presentationsEnabled:true,peerPrivateViewerEnabled:true};
 put(['portalV2Config','current'],portal);put(['portalV2Classes',cls],{term:c.term,status:'active'});
 for(const [user,email] of [['reviewer',reviewer],[uid,author]]){
  put(['portalV2Offers',c.term,'emailAssignments',email],{active:true,classId:cls});
  put(['portalV2Classes',cls,'eligibleEmails',email],{active:true,uid:user});
  put(['portalV2Classes',cls,'members',user],{email});
 }
 put(root,{published:true,kind:'delivery',mode:'individual',peerReviewCount:2,peerDeadline:deadline});
 put([...root,'peerState','current'],{phase:'open',accessVerified:true,generation:1});
 put([...root,'peerAssignments','reviewer'],{ownTopic:'own',targets:[topic,'another']});
 put([...root,'submissions',topic],{destination:'drive',format:'pdf',link:'https://drive.google.com/file/d/'+id+'/view',submittedBy:uid});
 put([...root,'peerAccessReceipts','current'],{kind:'open',deliveryMode:'private-viewer',generation:1,deadline});
 put(['portalV2Offers',c.term,'fileAcl',id],{fileId:id,term:c.term,binding:{kind:'delivery',cls,act,topic,uid,author},grants:{}});
 const key=x=>'k:'+x,bytes=Array.from('%PDF-1.4\n%%EOF',x=>x.charCodeAt(0));
 const meta={id,mimeType:'application/pdf',size:bytes.length,parents:[c.deliveryFolderId],owners:[{emailAddress:c.ownerEmail}],appProperties:{tl1SubmissionKey:key([c.term,cls,act,topic].join('\n')),tl1Uploader:key(uid),tl1Hash:hash}};
 const perms=[{type:'user',role:'owner',emailAddress:c.ownerEmail},{type:'user',role:'reader',emailAddress:author}];
 let onFetch=()=>{},fetches=0,payload=bytes,who={uid:'reviewer',email:reviewer},responseCode=200;
 const adapter={get:(config,token,p)=>get(p),config:()=>c,identify:(config,token)=>{if(token!=='student-token')throw Error('Invalid');return who},perms:()=>perms,key,hash:b=>JSON.stringify(b)===JSON.stringify(bytes)?hash:'b'.repeat(64)};
 const run=new Function('adapter','Drive','UrlFetchApp','ScriptApp','Utilities',source+'\nget_=adapter.get;config_=adapter.config;identify_=adapter.identify;perms_=adapter.perms;key_=adapter.key;hash_=adapter.hash;aclToken_=()=>\'firebase-journal-token\';return {readPeerPdf,peerPdfContext_,aclDesired_};')(adapter,{Files:{get:()=>meta}},{fetch:(url,opts)=>{assert.equal(opts.headers.Authorization,'Bearer owner-token');fetches++;onFetch();return {getResponseCode:()=>responseCode,getBlob:()=>({getBytes:()=>payload})}}},{getOAuthToken:()=>'owner-token'},{base64Encode:b=>Buffer.from(b).toString('base64')});
 return {c,root,topic,cls,act,id,portal,put,get,meta,perms,run,fetches:()=>fetches,fetchHook:f=>onFetch=f,setPayload:x=>payload=x,setWho:x=>who=x,setResponse:x=>responseCode=x,read:(t=topic,token='student-token')=>run.readPeerPdf(token,cls,act,t)};
}
test('PDF privado: leitor atribuído recebe bytes sem compartilhar o arquivo',()=>{
 const f=privatePdfFixture(),r=f.read();assert.equal(r.confirmed,true);assert.match(Buffer.from(r.pdf,'base64').toString(),/^%PDF-/);assert.equal(f.fetches(),1);assert.equal(f.perms.length,2);
});
test('PDF privado: conta inválida, alvo próprio e alvo não atribuído são negados antes da leitura',()=>{
 const f=privatePdfFixture();assert.equal(f.read('assigned','wrong-token').confirmed,false);assert.equal(f.read('own').confirmed,false);assert.equal(f.read('not-assigned').confirmed,false);assert.equal(f.fetches(),0);
});
test('PDF privado: turma alheia, prazo, encerramento, flag e recibo antigo bloqueiam leitura',()=>{
 for(const alter of [
  f=>f.put(['portalV2Offers',f.c.term,'emailAssignments','reviewer@example.test'],{active:true,classId:f.c.classIds[1]}),
  f=>f.put(f.root,{published:true,kind:'delivery',mode:'individual',peerReviewCount:2,peerDeadline:new Date(Date.now()-1000).toISOString()}),
  f=>f.put([...f.root,'peerState','current'],{phase:'closed',generation:1,accessVerified:true}),
  f=>{f.portal.peerPrivateViewerEnabled=false},
  f=>f.put([...f.root,'peerAccessReceipts','current'],{kind:'open',generation:1,deadline:f.portal.pilotUntil})
 ]){const f=privatePdfFixture();alter(f);assert.equal(f.read().confirmed,false);assert.equal(f.fetches(),0)}
});
test('PDF privado: arquivo incorreto, ACL extra, autor revogado e tamanho inválido bloqueiam leitura',()=>{
 for(const alter of [
  f=>{f.meta.parents=['unrelated']},
  f=>{f.meta.appProperties.tl1Uploader='different'},
  f=>{f.meta.owners=[{emailAddress:'outside@example.test'}]},
  f=>{f.meta.size=11*1024*1024},
  f=>f.perms.push({type:'user',role:'reader',emailAddress:'reviewer@example.test'}),
  f=>f.put(['portalV2Offers',f.c.term,'emailAssignments','author@example.test'],{active:false,classId:f.cls})
 ]){const f=privatePdfFixture();alter(f);assert.equal(f.read().confirmed,false);assert.equal(f.fetches(),0)}
});
test('PDF privado: falha de rede, conteúdo modificado e revogação durante leitura não retornam bytes',()=>{
 for(const alter of [
  f=>f.setResponse(403),
  f=>f.setPayload(Array.from('%PDF-1.4\nMODIFICADO\n%%EOF',x=>x.charCodeAt(0))),
  f=>f.fetchHook(()=>f.put([...f.root,'peerState','current'],{phase:'closed',generation:1,accessVerified:true}))
 ]){const f=privatePdfFixture();alter(f);const r=f.read();assert.equal(r.confirmed,false);assert.equal(r.pdf,undefined);assert.equal(f.fetches(),1)}
});
test('Reconciliação de arquivos de pares não oferece concessões diretas',()=>{
 const f=privatePdfFixture(),row=f.get(['portalV2Offers',f.c.term,'fileAcl',f.id]);
 row.peerReaders=[{uid:'reviewer',email:'reviewer@example.test'}];
 assert.deepEqual(f.run.aclDesired_(f.c,'owner-token',row,f.portal),{base:[f.c.ownerEmail,'author@example.test'],desired:[]});
});

test('Atendimento: exige agenda criada e confirmada e não permite ampliar o escopo ou usar agenda principal',()=>{
 const source=readFileSync(new URL('../../portal/atendimento/Code.gs',import.meta.url),'utf8');
 const load=new Function('PropertiesService','bookingSlots',source+'\nreturn cfg_();');
 const run=(overrides={},marker=pilotFixture.calendarId)=>load({getScriptProperties:()=>({getProperty:k=>k==='TL1_BOOKING_APP_CALENDAR_ID'?marker:JSON.stringify({...pilotFixture,...overrides})})},()=>[]);
 assert.equal(run().calendarId,pilotFixture.calendarId);
 for(const [overrides,marker] of [[{calendarAccess:'broad'}],[{conflictCalendarIds:[pilotFixture.calendarId,'other']}],[{},'different@group.calendar.google.com'],[{pilot:false,term:'2026.2',externalConflictsPolicy:undefined}]])assert.throws(()=>run(overrides,marker));
});


// Exercise the deployed Apps Script QR code, not just the generic browser model.
function qrServiceFixture(){
 const source=['portal/frequencia/service/AttendanceCore.gs','portal/frequencia/service/Code.gs'].map(p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8')).join('\n');
 const term='piloto-20261215',cls=term+'-a',other=term+'-b',uid='student',email='student@example.test';
 let now=Date.parse('2026-12-15T20:10:00Z'),writes=[],rollbacks=0,commits=0;
 class Clock extends Date{static now(){return now}}
 const c={pilot:true,term,projectId:'demo-fixture',classIds:[cls,other],testEmails:[email,'other@example.test'],ownerEmail:'teacher@example.test'};
 const name=(...p)=>'projects/'+c.projectId+'/databases/(default)/documents/'+p.join('/');
 const p=['portalV2Classes',cls],data=new Map(),put=(path,value)=>data.set(name(...path),value);
 const cfg={enabled:true,attendanceCandidate:true,attendanceAutoEnabled:true,activeTerm:term,pilotOnly:true,classIds:c.classIds,pilotUntil:'2026-12-15T22:00:00Z'};
 put(['portalV2Config','current'],cfg);put(['portalV2Offers',term,'emailAssignments',email],{active:true,classId:cls});
 put(p,{term,status:'active'});put([...p,'eligibleEmails',email],{active:true,uid});put([...p,'members',uid],{email});
 const windows={};for(const phase of ['start','end']){const wid='2026-12-15-'+phase;windows[phase]={date:'2026-12-15',phase,opensAt:phase==='start'?'2026-12-15T20:00:00Z':'2026-12-15T21:00:00Z',closesAt:phase==='start'?'2026-12-15T20:20:00Z':'2026-12-15T21:20:00Z',cancelled:false,locationId:'loc',version:1};put([...p,'attendanceSchedule',wid],windows[phase])}
 put([...p,'locations','loc'],{latitude:-9.6,longitude:-35.7,accuracy:5,radius:50,version:1});
 let failCommit=false;
 const adapter={
  request:(url,token,body)=>{
   assert.equal(token,'fixture-service');
   if(url.endsWith(':beginTransaction'))return {transaction:'fixture-tx'};
   if(url.endsWith(':rollback')){rollbacks++;return {}}
   if(!url.endsWith(':commit'))throw Error('Unexpected');
   assert.equal(body.transaction,undefined);assert.equal(body.writes.length,2);
   if(failCommit)throw Error('commit failed');
   for(const w of body.writes){assert.equal(w.currentDocument.exists,false);if(data.has(w.update.name))throw Error('exists');assert.ok(w.updateTransforms.length===1)}
   commits++;writes.push(...body.writes);
   for(const w of body.writes)data.set(w.update.name,Object.fromEntries(Object.entries(w.update.fields).map(([k,v])=>[k,v.integerValue!==undefined?Number(v.integerValue):v.stringValue??v.booleanValue])));
   return {commitTime:new Date(now).toISOString(),writeResults:[{},{}]};
  },
  read:(config,token,paths)=>{assert.ok(['fixture-service','fixture-student'].includes(token));return paths.map(path=>data.get(path)??null)}
 };
 const fn=new Function('Date','ScriptApp','adapter',source+'\nrequest_=adapter.request;read_=adapter.read;authService_=()=>\'fixture-service\';return mark_;')(Clock,{getOAuthToken:()=>'fixture-owner-oauth'},adapter);
 const who={uid,email},point={latitude:-9.6,longitude:-35.7,accuracy:5};
 return {cfg,c,who,point,windows,put,p,mark:(phase,position=point)=>fn(c,who,'fixture-student',phase,position),setNow:t=>now=Date.parse(t),commits:()=>commits,rollbacks:()=>rollbacks,writes:()=>writes,fail:()=>failCommit=true};
}
test('QR Apps Script: duas etapas independentes, recibos atômicos e idempotência, sem persistir GPS',()=>{
 const f=qrServiceFixture();assert.equal(f.mark('start'),'confirmed');assert.equal(f.mark('start'),'confirmed');
 assert.equal(f.commits(),1);assert.equal(f.mark('end'),'closed');
 f.setNow('2026-12-15T21:10:00Z');assert.equal(f.mark('end'),'confirmed');assert.equal(f.commits(),2);
 const writes=f.writes();assert.equal(writes.length,4);
 assert.ok(writes.every(x=>!JSON.stringify(x).match(/latitude|longitude|accuracy|35\.7|9\.6/)));
 assert.ok(writes.some(x=>x.update.name.endsWith('2026-12-15-start')));assert.ok(writes.some(x=>x.update.name.endsWith('2026-12-15-end')));
});
test('QR Apps Script: fecha quando vínculo, flags, prazo ou escopo divergem',()=>{
 for(const change of [f=>f.cfg.attendanceAutoEnabled=false,f=>f.cfg.classIds=[...f.cfg.classIds,'unexpected'],f=>f.cfg.pilotUntil='2026-12-15T19:00:00Z',f=>f.put([...f.p,'eligibleEmails',f.who.email],{active:false,uid:f.who.uid}),f=>f.put([...f.p,'members',f.who.uid],{email:'different@example.test'})]){
  const f=qrServiceFixture();change(f);assert.throws(()=>f.mark('start'));assert.equal(f.commits(),0);assert.equal(f.rollbacks(),0);
 }
});
test('QR Apps Script: não sobrescreve falta administrativa; GPS incerto ou fora não grava',()=>{
 const f=qrServiceFixture();assert.equal(f.mark('start',{...f.point,accuracy:100}),'uncertain');
 assert.equal(f.mark('start',{latitude:0,longitude:0,accuracy:1}),'outside');
 f.put([...f.p,'histories',f.who.uid,'attendance','2026-12-15-start'],{state:'absent',origin:'admin',version:2});
 assert.equal(f.mark('start'),'review');assert.equal(f.commits(),0);
});
test('QR Apps Script: falha de commit nunca produz confirmação',()=>{
 const f=qrServiceFixture();f.fail();assert.throws(()=>f.mark('start'));assert.equal(f.commits(),0);assert.equal(f.rollbacks(),0);
});


// The actual portal context function, with synthetic SDK snapshots only.
function contextStageFixture(){
 const code=readFileSync(new URL('../live/firebase.js',import.meta.url),'utf8');
 const begin=code.indexOf('export async function context('),end=code.indexOf('export function watchLive',begin);
 assert.ok(begin>=0&&end>begin);
 const source=code.slice(begin,end).replace(/^export /,'');
 const email='fixture@example.test',uid='fixture',token={claims:{email,email_verified:true,name:'Fixture'},signInProvider:'google.com'};
 const auth={currentUser:{uid,emailVerified:true,displayName:'Fixture',getIdTokenResult:async force=>{assert.equal(force,true);return token}}};
 const map=new Map([['admins/fixture',{active:false}],['portalV2Config/current',{enabled:true,classIds:['a','b'],activeTerm:'2026.2'}],['portalV2Offers/2026.2/emailAssignments/'+email,{active:true,classId:'a'}],['portalV2Classes/a',{term:'2026.2',status:'active'}],['portalV2Classes/a/eligibleEmails/'+email,{active:true,uid,name:'Fixture'}],['portalV2Classes/a/members/'+uid,{email,name:'Fixture'}]]);
 const path=(...p)=>p.join('/'),read=async key=>({data:()=>map.get(key),exists:()=>map.has(key)});
 let writes=0;
 const f=new Function('auth','user','normalizeEmail','db','doc','getDocFromServer','cls','member','rosterIndex','validKey','activeClass','noAccess','runTransaction','serverTimestamp','resolvedMemberName',source+'\nreturn context;')(auth,()=>auth.currentUser,x=>x.toLowerCase(),{},(_, ...p)=>path(...p),read,(id,...p)=>path('portalV2Classes',id,...p),(id,u)=>path('portalV2Classes',id,'members',u),(term,e)=>path('portalV2Offers',term,'emailAssignments',e),x=>typeof x==='string'&&!!x,c=>c.status==='active',()=>Error('Denied'),async(_,fn)=>fn({get:read,update:()=>writes++,set:()=>writes++}),()=> 'server-time',(a,b)=>a||b);
 return {auth,f,map,writes:()=>writes,email,uid};
}
test('Entrada: progresso discrimina fases do servidor sem divulgar identidade ou credenciais',async()=>{
 const x=contextStageFixture(),stages=[];
 const ctx=await x.f({onStage:(...args)=>{assert.equal(args.length,1);stages.push(args[0])}});
 assert.deepEqual(stages,['token','config','assignment','roles','binding','confirmation','ready']);
 assert.equal(ctx.isStudent,true);assert.equal(ctx.activeClassId,'a');assert.equal(x.writes(),0);
});
test('Entrada: troca de sessão durante confirmação impede acesso ao contexto anterior',async()=>{
 const x=contextStageFixture(),stages=[];
 await assert.rejects(()=>x.f({onStage:stage=>{stages.push(stage);if(stage==='binding')x.auth.currentUser={uid:'other'}}}),/sessão mudou/);
 assert.ok(!stages.includes('ready'));assert.equal(x.writes(),0);
});

test('Atendimento: configuração de produção exige marcador de agenda de produção e política de disponibilidade explícita',()=>{
 const source=readFileSync(new URL('../../portal/atendimento/Code.gs',import.meta.url),'utf8');
 const load=new Function('PropertiesService','bookingSlots',source+'\nreturn cfg_();');
 const run=(mode,overrides={})=>load({getScriptProperties:()=>({getProperty:k=>k==='TL1_BOOKING_APP_CALENDAR_ID'?pilotFixture.calendarId:k==='TL1_BOOKING_APP_CALENDAR_MODE'?mode:JSON.stringify({...pilotFixture,pilot:false,term:'2027.1',primaryCalendarId:'owner@example.test',availabilityCalendarIds:['owner@example.test'],externalConflictsPolicy:'freebusy-confirmed',...overrides})})},()=>[]);
 assert.equal(run('production').pilot,false);
 assert.throws(()=>run(null));assert.throws(()=>run('pilot'));
 assert.throws(()=>run('production',{availabilityCalendarIds:[]}));
 assert.throws(()=>run('production',{availabilityCalendarIds:['other@example.test']}));
});
