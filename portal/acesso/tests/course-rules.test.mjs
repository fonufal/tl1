// Emulador isolado. Execute depois de integrar course.rules.fragment às regras candidatas.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDocFromServer,getDocsFromServer,collection,writeBatch,serverTimestamp,Timestamp,query,limit,runTransaction} from 'firebase/firestore';
import {validTerm,courseTermAllowed,courseClassAllowed,normalizeDraft,publicLesson,selectTargets,chronologically} from '../course-core.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulador obrigatório.');
const rules=readFileSync(process.env.TL1_RULESET||new URL('../../live/firestore.candidate.rules',import.meta.url),'utf8');
const env=await initializeTestEnvironment({projectId:'demo-tl1-portal',firestore:{rules}});
const email=uid=>uid+'@fale.ufal.br';
const isPilot=process.env.TL1_COURSE_PILOT_TERM==='1',term=isPilot?'piloto-20261203':'2026.2';
const classA=isPilot?term+'-a':'c1',classB=isPilot?term+'-b':'c2';
const who=uid=>env.authenticatedContext(uid,{email:email(uid),email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
const admin=who('admin'),a=who('a'),b=who('b'),outside=who('outside'),monitor=who('monitor'),old=who('old'),anon=env.unauthenticatedContext().firestore();
const cls=(db,c,...parts)=>doc(db,'portalV2Classes',c,...parts);
const lesson=(db,c,id='e1')=>cls(db,c,'courseLessons',id);
const draft=(db,scope,id='e1')=>doc(db,'portalV2CourseOffers',term,'drafts',scope+':'+id);
const fields={term,lessonId:'e1',date:'2026-12-01',state:'ministrada',unit:'Fictícia',title:'Encontro',description:'Descrição fictícia.',readings:[],pdfId:'fixture_pdf_1234567890'};
const draftData=(scope,extra={})=>({...fields,scope,revision:1,originalId:'',completedTime:'17:00',updatedBy:'admin',updatedAt:serverTimestamp(),...extra});
function draftBatch(scope,extra={}){
 const x=draftData(scope,extra),ref=draft(admin,scope,x.lessonId),batch=writeBatch(admin);
 batch.set(ref,x);batch.set(doc(ref,'versions',String(x.revision)),x);return batch.commit();
}
const published=(scope,extra={})=>({...fields,sourceScope:scope,revision:1,draftRevision:1,downloadVerified:true,availableAt:Timestamp.fromDate(new Date('2026-12-01T20:00:00Z')),publishedAt:serverTimestamp(),...extra});
function publicationBatch(entries,db=admin){
 const batch=writeBatch(db);
 for(const [classId,data] of entries){const p=lesson(db,classId,data.lessonId);batch.set(p,data);batch.set(doc(p,'versions',String(data.revision)),data)}
 return batch.commit();
}
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore(),b=writeBatch(db);
  b.set(doc(db,'admins','admin'),{active:true});
  b.set(doc(db,'portalV2Config','current'),{enabled:true,courseLessonsEnabled:true,activeTerm:term,classIds:isPilot?[classA,classB]:[classA,classB,'old'],...(isPilot?{pilotOnly:true,pilotUntil:Timestamp.fromMillis(Date.now()+3600000)}:{})});
  for(const [id,uid] of [[classA,'a'],[classB,'b']]){
   b.set(cls(db,id),{label:id,term,status:'active'});
   b.set(cls(db,id,'eligibleEmails',email(uid)),{name:uid,active:true,uid});
   b.set(cls(db,id,'members',uid),{name:uid,email:email(uid),boundAt:Timestamp.now()});
   b.set(doc(db,'portalV2Offers',term,'emailAssignments',email(uid)),{classId:id,active:true});
  }
  b.set(cls(db,classA,'roles','monitor'),{active:true,email:email('monitor'),role:'monitor',scopes:['presentations']});
  b.set(cls(db,'old'),{label:'archived',term:'2026.1',status:'archived'});
  b.set(cls(db,'old','members','old'),{email:email('old'),historicalAccess:true});
  b.set(lesson(db,'old'),{...published('old'),term:'2026.1'});
  await b.commit();
 });
 await assertFails(setDoc(draft(admin,'TODAS'),draftData('TODAS')));
 await assertSucceeds(draftBatch('TODAS'));
 if(isPilot){
  await assertFails(getDocFromServer(doc(admin,'portalV2CourseOffers','2026.2','drafts','TODAS:e1')));
  await assertFails(getDocFromServer(lesson(admin,'old')));
  await assertFails(getDocFromServer(lesson(old,'old')));
 }else await assertFails(getDocFromServer(doc(admin,'portalV2CourseOffers','piloto-20261203','drafts','TODAS:e1')));
 await assertFails(getDocFromServer(draft(a,'TODAS')));
 const before=await assertSucceeds(getDocFromServer(lesson(a,classA)));
 assert.equal(before.exists(),false);
 await assertFails(publicationBatch([[classA,published('TODAS')]],a));
 const nextDay=new Date(Date.now()+86400000).toISOString().slice(0,10);
 await assertSucceeds(draftBatch('TODAS',{lessonId:'future',date:nextDay}));
 await assertFails(publicationBatch([[classA,published('TODAS',{lessonId:'future',date:nextDay,
   availableAt:Timestamp.fromDate(new Date(nextDay+'T20:00:00Z'))})]]));
 await assertFails(publicationBatch([[classA,published('TODAS',{availableAt:Timestamp.fromMillis(1)})]]));
 await assertFails(publicationBatch([[classA,published('TODAS',{downloadVerified:false})]]));
 await assertFails(setDoc(lesson(admin,classA),published('TODAS')));
 // No service or explicit manual policy: even the teacher cannot publish a PDF.
 await assertFails(publicationBatch([[classA,published('TODAS')],[classB,published('TODAS')]]));
 const cfg=doc(admin,'portalV2Config','current');
 await setDoc(cfg,{courseManualAclAllowed:true,courseVerifyEnabled:true},{merge:true});
 // A manual flag cannot override the automated receipt requirement.
 await assertFails(publicationBatch([[classA,published('TODAS')],[classB,published('TODAS')]]));
 await setDoc(cfg,{courseVerifyEnabled:false},{merge:true});
 await assertSucceeds(publicationBatch([[classA,published('TODAS')],[classB,published('TODAS')]]));
 for(const user of [anon,outside,monitor,b])await assertFails(getDocFromServer(lesson(user,classA)));
 for(const [user,id] of [[a,classA],[b,classB],...(isPilot?[]:[[old,'old']])]){
  const x=await assertSucceeds(getDocsFromServer(collection(user,'portalV2Classes',id,'courseLessons')));
  assert.equal(x.size,1);
 }
 await assertFails(getDocFromServer(doc(lesson(a,classA),'versions','1')));
 await assertFails(getDocFromServer(lesson(a,'old')));
 await assertSucceeds(draftBatch(classA,{description:'Variante confirmada.'}));
 const v=published(classA,{revision:2,description:'Variante confirmada.'});
 await assertFails(publicationBatch([[classB,v]]));
 await assertSucceeds(publicationBatch([[classA,v]]));
 await assertFails(publicationBatch([[classA,published('TODAS',{revision:3})]]));
 const replacement='fixture_pdf_0987654321', classBPdf='fixture_pdf_ZYXWVUTSRQ';
 // The same lesson reference has different approved content and a different Drive ID in B.
 await assertSucceeds(draftBatch(classB,{description:'Turma B: conteudo diferente.',pdfId:classBPdf}));
 const bCopy=published(classB,{revision:2,description:'Turma B: conteudo diferente.',pdfId:classBPdf});
 await assertSucceeds(publicationBatch([[classB,bCopy]]));
 // Saving a new PDF changes only the private draft until an explicit publish.
 await assertSucceeds(draftBatch(classA,{revision:2,description:'Turma A: artigo atualizado.',pdfId:replacement}));
 assert.equal((await getDocFromServer(lesson(a,classA))).data().pdfId,fields.pdfId);
 await assertFails(publicationBatch([[classA,published(classA,{revision:3,draftRevision:2,pdfId:replacement,description:'Turma A: artigo atualizado.',downloadVerified:false})]]));
 const aV2=published(classA,{revision:3,draftRevision:2,pdfId:replacement,description:'Turma A: artigo atualizado.'});
 await assertSucceeds(publicationBatch([[classA,aV2]]));
 const views=await Promise.all([getDocFromServer(lesson(a,classA)),getDocFromServer(lesson(b,classB))]);
 assert.deepEqual(views.map(x=>x.data().pdfId),[replacement,classBPdf]);
 assert.deepEqual(views.map(x=>x.data().description),['Turma A: artigo atualizado.','Turma B: conteudo diferente.']);
 await assertFails(getDocFromServer(lesson(a,classB)));
 await assertFails(getDocFromServer(lesson(b,classA)));
 await assertFails(getDocFromServer(doc(lesson(a,classA),'versions','2')));
 assert.equal((await getDocFromServer(doc(lesson(admin,classA),'versions','2'))).data().pdfId,fields.pdfId);
 await assertFails(publicationBatch([[classA,published('TODAS',{revision:4})]]));
 const previous=await assertSucceeds(getDocFromServer(doc(lesson(admin,classA),'versions','1')));
 assert.equal(previous.data().sourceScope,'TODAS');
 assert.equal((await getDocFromServer(lesson(b,classB))).data().description,'Turma B: conteudo diferente.');
 // Exercise the actual browser publication function against the real Rules.
 await setDoc(cfg,{courseVerifyEnabled:true,courseManualAclAllowed:false},{merge:true});
 const source=readFileSync(new URL('../course-api.mjs',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');
 const profile={uid:'admin',admin:true,config:(await getDocFromServer(cfg)).data(),classes:[classA,classB].map(id=>({id,term,status:'active',role:'admin'}))};
 const publish=new Function('doc','collection','getDocFromServer','getDocsFromServer','query','limit','runTransaction','serverTimestamp','Timestamp','auth','db','context','validTerm','courseTermAllowed','courseClassAllowed','normalizeDraft','publicLesson','selectTargets','chronologically',source+'\nreturn publishCourseDraft;')(doc,collection,getDocFromServer,getDocsFromServer,query,limit,runTransaction,serverTimestamp,Timestamp,{currentUser:{uid:'admin'}},admin,async()=>profile,validTerm,courseTermAllowed,courseClassAllowed,normalizeDraft,publicLesson,selectTargets,chronologically);
 const id='auto-pdf',pdf='fixture_auto_pdf_1234567890';
 await assertSucceeds(draftBatch('TODAS',{lessonId:id,pdfId:pdf}));
 const autoDraft=(await getDocFromServer(draft(admin,'TODAS',id))).data();
 const input={draft:autoDraft,targetIds:[classA,classB],verified:true};
 const journal=db=>doc(db,'portalV2Offers',term,'fileAcl',pdf);
 const validReceipt={fileId:pdf,term,binding:{kind:'slides',lessonId:id,classes:[classA,classB]},publication:{lessonId:id,scope:'TODAS',draftRevision:1,rosterRevisions:{[classA]:0,[classB]:0}},publicationVerifiedAt:Timestamp.now()};
 const seedReceipt=fields=>env.withSecurityRulesDisabled(ctx=>setDoc(journal(ctx.firestore()),fields));
 await assert.rejects(()=>publish(profile,input),/Recibo/);
 await assertFails(setDoc(journal(admin),validReceipt));
 await seedReceipt({...validReceipt,publicationVerifiedAt:Timestamp.fromMillis(Date.now()-700000)});
 await assert.rejects(()=>publish(profile,input),/Recibo/);
 await seedReceipt({...validReceipt,publication:{...validReceipt.publication,draftRevision:2}});
 await assert.rejects(()=>publish(profile,input),/Recibo/);
 await seedReceipt(validReceipt);
 await assertFails(getDocFromServer(journal(a)));
 await assert.rejects(()=>publish(profile,{...input,verified:false,aclConfirmed:true}),/verificação/);
 await env.withSecurityRulesDisabled(ctx=>setDoc(cls(ctx.firestore(),classB),{rosterRevision:1},{merge:true}));
 await assert.rejects(()=>publish(profile,input),/Recibo/);
 await seedReceipt({...validReceipt,publication:{...validReceipt.publication,rosterRevisions:{[classA]:0,[classB]:1}}});
 assert.deepEqual((await publish(profile,input)).published,[classA,classB]);
 assert.equal((await getDocFromServer(lesson(a,classA,id))).data().pdfId,pdf);
 assert.equal((await getDocFromServer(lesson(b,classB,id))).data().pdfId,pdf);
 assert.deepEqual((await publish(profile,input)).published,[]);
 assert.equal((await getDocFromServer(lesson(admin,classA,id))).data().revision,1);
 // A replacement for A may not replace B or erase prior versions.
 const replacementAuto='fixture_auto_pdf_abcdefghijk';
 await assertSucceeds(draftBatch(classA,{lessonId:id,pdfId:replacementAuto,description:'Substituição conferida.'}));
 const variant=(await getDocFromServer(draft(admin,classA,id))).data();
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'portalV2Offers',term,'fileAcl',replacementAuto),{fileId:replacementAuto,term,binding:{kind:'slides',lessonId:id,classes:[classA]},publication:{lessonId:id,scope:classA,draftRevision:1,rosterRevisions:{[classA]:0}},publicationVerifiedAt:Timestamp.now()}));
 assert.deepEqual((await publish(profile,{draft:variant,targetIds:[classA],verified:true})).published,[classA]);
 assert.equal((await getDocFromServer(lesson(a,classA,id))).data().pdfId,replacementAuto);
 assert.equal((await getDocFromServer(lesson(b,classB,id))).data().pdfId,pdf);
 assert.equal((await getDocFromServer(doc(lesson(admin,classA,id),'versions','1'))).data().pdfId,pdf);
 console.log('Curso: SDK finaliza somente com recibo atual, preservando versões e isolamento entre turmas.');
 await env.withSecurityRulesDisabled(ctx=>setDoc(cls(ctx.firestore(),classA,'eligibleEmails',email('a')),{active:false},{merge:true}));
 await assertFails(getDocFromServer(lesson(a,classA)));
 console.log('Curso e leituras: autorização, rascunhos, prazo, ACL declarada, variantes, histórico e revogação conferidos no emulador.');
}finally{await env.cleanup()}
