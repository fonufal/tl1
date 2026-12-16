import {auth,db,context} from '../live/firebase.js';
import {doc,collection,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,writeBatch} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {allocatePeers,peerProgress,peerResults,pendingPeerReviews} from './peer-core.mjs';
import {validGrade,validId} from './presentation-core.mjs';
import {deliveryRows} from './presentation-firebase.js';
const path=(c,a,...p)=>{if(!validId(c)||!validId(a))throw Error('Identificador inválido.');return ['portalV2Classes',c,'presentationActivities',a,...p]};
const ref=(c,a,...p)=>doc(db,...path(c,a,...p)),col=(c,a,...p)=>collection(db,...path(c,a,...p));
const state=(c,a)=>ref(c,a,'peerState','current');
const read=async r=>{const s=await getDocFromServer(r);return s.exists()?{id:s.id,...s.data()}:null};
const list=async r=>(await getDocsFromServer(r)).docs.map(s=>({id:s.id,...s.data()}));
async function gate(c,admin=false){
 const p=await context();
 if(p.config?.peerDeliveryEnabled!==true||p.config?.presentationsEnabled!==true||!p.classes.some(x=>x.id===c&&(admin?x.role==='admin':x.role==='student'))||(admin&&!p.admin))throw Error('Avaliação de entregas indisponível.');
 return p;
}
export async function preparePeers(c,a){
 const p=await gate(c,true),[activity,classBefore]=await Promise.all([read(ref(c,a)),read(doc(db,'portalV2Classes',c))]),k=activity?.peerReviewCount;
 if(!activity?.published||activity.kind!=='delivery'||activity.mode!=='individual'||!Number.isInteger(k)||k<1||!activity.peerDeadline||Date.now()<activity.deadline?.toMillis()||Date.now()>=activity.peerDeadline.toMillis())throw Error('Aguarde o fim do prazo de entrega e confira o prazo de avaliação.');
 const [rows,en]=await Promise.all([deliveryRows(c,a),list(collection(db,'portalV2Classes',c,'eligibleEmails'))]);
 const active=new Set(en.filter(x=>x.active===true&&x.uid).map(x=>x.uid));
 const items=rows.filter(r=>r.submission&&r.participants.length===1&&r.participants[0].id===r.reservation.owner&&r.submission.submittedBy===r.reservation.owner&&active.has(r.reservation.owner));
 if(items.some(r=>!r.submission.link||r.submission.destination==='sigaa'))throw Error('Há entrega sem arquivo/link acessível no portal. Resolva antes de distribuir.');
 const assignments=allocatePeers(items.map(r=>({uid:r.reservation.owner,topicId:r.reservation.id})),k);
 await runTransaction(db,async tx=>{
  if(auth.currentUser?.uid!==p.uid)throw Error('Sessão alterada.');
  const [act,old,currentClass]=await Promise.all([tx.get(ref(c,a)),tx.get(state(c,a)),tx.get(doc(db,'portalV2Classes',c))]);
  if((currentClass.data()?.rosterRevision??0)!==(classBefore?.rosterRevision??0))throw Error('A lista da turma mudou. Atualize antes de distribuir.');
  if(old.exists()||act.data()?.locked||act.data()?.peerReviewCount!==k||act.data()?.deadline?.toMillis()!==activity.deadline.toMillis()||act.data()?.peerDeadline?.toMillis()!==activity.peerDeadline.toMillis())throw Error('Configuração alterada ou distribuição já existente.');
  // Submissions are immutable and server deadline has passed; one atomic allocation.
  tx.set(state(c,a),{phase:'prepared',required:k,participants:assignments.length,generation:1,preparedAt:serverTimestamp()});
  tx.update(ref(c,a),{locked:true,updatedAt:serverTimestamp()});
  for(const row of assignments)tx.set(ref(c,a,'peerAssignments',row.uid),{ownTopic:row.ownTopic,targets:row.targets,createdAt:serverTimestamp()});
 });
 return read(state(c,a));
}
export async function peerState(c,a){await gate(c);return read(state(c,a))}
// Report the logical stage only: never expose paths, tokens or personal data.
async function peerReadStage(label,operation){
 try{return await operation()}catch(e){
  if(e?.code==='permission-denied'){const error=Error('Acesso recusado na etapa: '+label+'. Procure o docente.');error.code='peer-read-denied';throw error}
  throw e;
 }
}
export async function ownPeers(c,a){
 const p=await gate(c),[s,activity]=await Promise.all([peerReadStage('fase da avaliação',()=>read(state(c,a))),peerReadStage('atividade',()=>read(ref(c,a)))]);
 if(!activity?.peerReviewCount)throw Error('Atividade sem avaliação por pares.');
 const active=s?.phase==='open'&&Date.now()<activity.peerDeadline?.toMillis();
 const claim=await peerReadStage('vínculo com a entrega',()=>read(ref(c,a,'claims',p.uid)));
 const delivered=!!(claim&&await peerReadStage('comprovante da entrega',()=>read(ref(c,a,'submissions',claim.topicId))));
 const empty={state:s,activity,delivered,active,assignment:null,items:[],progress:null};
 if(!s||!['open','closed','released'].includes(s.phase))return empty;
 const assignment=await peerReadStage('distribuição individual',()=>read(ref(c,a,'peerAssignments',p.uid)));
 if(!assignment)return empty;
 const scores=Object.fromEntries((await peerReadStage('comprovantes de avaliação',()=>list(col(c,a,'peerScores',p.uid,'items')))).map(x=>[x.id,x]));
 const items=await Promise.all(assignment.targets.map(async t=>({id:t,submission:active?await peerReadStage('trabalho atribuído',()=>read(ref(c,a,'submissions',t))):null,score:scores[t]})));
 if(auth.currentUser?.uid!==p.uid)throw Error('Sessão alterada.');
 return {state:s,activity,delivered,active,assignment,items,progress:peerProgress(assignment,scores)};
}
export async function scorePeer(c,a,t,grade,note=''){
 const p=await gate(c);
 if(!validId(t)||!validGrade(grade)||typeof note!=='string'||note.length>1500)throw Error('Avaliação inválida.');
 const target=ref(c,a,'peerScores',p.uid,'items',t);
 await runTransaction(db,async tx=>{
  if(auth.currentUser?.uid!==p.uid)throw Error('Sessão alterada.');
  const old=await tx.get(target);
  if(old.exists()){if(old.data().grade===grade&&old.data().note===note.trim())return;throw Error('Avaliação já registrada.');}
  tx.set(target,{grade,note:note.trim(),submittedAt:serverTimestamp()});
 });
 const confirmed=await read(target);if(auth.currentUser?.uid!==p.uid||!confirmed||confirmed.grade!==grade||confirmed.note!==note.trim()||!confirmed.submittedAt?.toDate?.())throw Error('Avaliação não confirmada. Confira o histórico antes de repetir.');
 return confirmed;
}
export async function peerOffice(c,a){
 const p=await gate(c,true),classBefore=await read(doc(db,'portalV2Classes',c)),[s,activity,rows,en,members]=await Promise.all([read(state(c,a)),read(ref(c,a)),deliveryRows(c,a),list(collection(db,'portalV2Classes',c,'eligibleEmails')),list(collection(db,'portalV2Classes',c,'members'))]);
 if(!activity?.peerReviewCount)throw Error('Atividade sem avaliação por pares.');
 const roster=en.filter(x=>x.active===true),names=new Map(members.map(x=>[x.id,x.name]));
 const namesByUid=new Map(roster.filter(x=>x.uid).map(x=>[x.uid,x.name||names.get(x.uid)||x.id]));
 const deliveryByUid=new Map(rows.filter(r=>r.submission).map(r=>[r.reservation.owner,r]));
 const assignments=s?(await list(col(c,a,'peerAssignments'))).map(x=>({...x,uid:x.id})):[];
 const by=Object.fromEntries(await Promise.all(assignments.map(async x=>[x.uid,Object.fromEntries((await list(col(c,a,'peerScores',x.uid,'items'))).map(y=>[y.id,y]))])));
 const completed=s?peerResults(assignments,by,s.required):[];
 const registered=new Map(completed.map(x=>[x.uid,x]));
 const histories=await Promise.all(completed.map(x=>read(doc(db,'portalV2Classes',c,'histories',x.uid,'presentations',a))));
 const assigned=completed.map((x,i)=>({...x,delivered:true,assigned:true,released:!!histories[i],active:namesByUid.has(x.uid),name:namesByUid.get(x.uid)||names.get(x.uid)||'Estudante desvinculado',topic:deliveryByUid.get(x.uid)?.reservation.topic||'',topicId:deliveryByUid.get(x.uid)?.reservation.id||'',destination:deliveryByUid.get(x.uid)?.submission?.destination||'',material:deliveryByUid.get(x.uid)?.submission?.link||''}));
 const unassigned=roster.filter(x=>!registered.has(x.uid)).map(x=>({uid:x.uid||null,name:x.name||names.get(x.uid)||x.id,topic:deliveryByUid.get(x.uid)?.reservation.topic||'',topicId:deliveryByUid.get(x.uid)?.reservation.id||'',destination:deliveryByUid.get(x.uid)?.submission?.destination||'',material:deliveryByUid.get(x.uid)?.submission?.link||'',delivered:!!deliveryByUid.get(x.uid),assigned:false,active:true,released:false,given:0,required:activity.peerReviewCount,received:0,expected:activity.peerReviewCount,mean:null,complete:false}));
 if(auth.currentUser?.uid!==p.uid)throw Error('Sessão alterada.');
 return {state:s,rosterRevision:classBefore?.rosterRevision??0,rows:[...assigned,...unassigned],pending:pendingPeerReviews(assignments,by).map(x=>({...x,reviewerName:namesByUid.get(x.reviewer)||names.get(x.reviewer)||'Estudante desvinculado',authorName:namesByUid.get(x.author)||names.get(x.author)||'Estudante desvinculado'}))};
}
export async function closePeers(c,a){
 const p=await gate(c,true);
 await runTransaction(db,async tx=>{const [s,act]=await Promise.all([tx.get(state(c,a)),tx.get(ref(c,a))]);if(auth.currentUser?.uid!==p.uid||s.data()?.phase!=='open'||Date.now()<act.data()?.peerDeadline?.toMillis())throw Error('Aguarde o fim do prazo de avaliação.');tx.update(state(c,a),{phase:'closed',closedAt:serverTimestamp()})});
}
export async function releasePeers(c,a){
 const p=await gate(c,true),[office,act]=await Promise.all([peerOffice(c,a),read(ref(c,a))]);
 if(office.state?.phase!=='closed')throw Error('Encerre a fase de avaliação antes de liberar.');
 // No provisional mean with missing evaluations and no automatic zero/penalty.
 // A complete reviewer with insufficient received scores remains pending for teacher resolution.
 const eligible=office.rows.filter(r=>r.assigned&&r.active&&r.complete&&r.mean!==null&&!r.released);
 if(!eligible.length)throw Error('Nenhum resultado completo. Trate pendências antes de liberar.');
 await runTransaction(db,async tx=>{
  const [s,currentClass]=await Promise.all([tx.get(state(c,a)),tx.get(doc(db,'portalV2Classes',c))]);
  if((currentClass.data()?.rosterRevision??0)!==office.rosterRevision)throw Error('A lista da turma mudou. Atualize.');
  if(auth.currentUser?.uid!==p.uid||s.data()?.phase!=='closed'||!office.state.closedAt||!s.data().closedAt?.isEqual(office.state.closedAt))throw Error('O fechamento mudou. Atualize e recalcule os resultados.');
  const histories=await Promise.all(eligible.map(r=>tx.get(doc(db,'portalV2Classes',c,'histories',r.uid,'presentations',a))));
  const fresh=eligible.filter((r,i)=>!histories[i].exists());
  if(!fresh.length)throw Error('Os resultados completos já foram liberados; trate as pendências separadamente.');
  for(const row of fresh)tx.set(doc(db,'portalV2Classes',c,'histories',row.uid,'presentations',a),{activityId:a,title:act.name,topic:row.topic,kind:'delivery',grade:row.mean,peerReviews:row.reviews,received:row.received,expected:row.expected,given:row.given,detailsReleased:false,releasedAt:serverTimestamp()});
  const count=(s.data().releasedCount||0)+fresh.length;
  tx.update(state(c,a),{phase:count===s.data().participants?'released':'closed',releasedAt:serverTimestamp(),releasedCount:count});
 });
}

export async function extendPeerDeadline(c,a,date){
 const p=await gate(c,true);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('Data inválida.');
 const end=Date.parse(date+'T23:59:59.999-03:00')+1;
 const {Timestamp}=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js');
 await runTransaction(db,async tx=>{
  const [s,act]=await Promise.all([tx.get(state(c,a)),tx.get(ref(c,a))]);
  if(auth.currentUser?.uid!==p.uid||!['prepared','open','closed'].includes(s.data()?.phase)||end<=Date.now()||end<=act.data()?.peerDeadline?.toMillis())throw Error('Escolha um prazo posterior ao vigente.');
  tx.update(ref(c,a),{peerDeadline:Timestamp.fromMillis(end),updatedAt:serverTimestamp()});
  if(['open','closed'].includes(s.data().phase))tx.update(state(c,a),{phase:'prepared',generation:s.data().generation+1,reopenedAt:serverTimestamp()});
 });
}

export async function beginPeerReset(c,a){
 const p=await gate(c,true);
 await runTransaction(db,async tx=>{
  const s=await tx.get(state(c,a));if(auth.currentUser?.uid!==p.uid||s.data()?.phase!=='prepared'||s.data()?.openedAt)throw Error('Só é possível recompor uma distribuição nunca aberta.');
  tx.update(state(c,a),{phase:'resetting',resetAt:serverTimestamp()});
 });
}


// The bridge certifies Drive with owner OAuth; only the professor's authenticated
// Firebase SDK session finalizes academic state. Never use IAM to change peerState.
const sameStamp=(a,b)=>!!b&&!!a?.isEqual?.(b);
function receiptReady(r,s,act,rosterRevision,kind){
 if(!r||!s||r.kind!==kind||r.generation!==s.generation||!sameStamp(r.preparedAt,s.preparedAt)||!r.verifiedAt?.toMillis||Date.now()>=r.verifiedAt.toMillis()+600000)return false;
 if(kind==='reset')return s.phase==='resetting'&&!s.openedAt&&sameStamp(r.resetAt,s.resetAt);
 return s.phase==='prepared'&&act?.published===true&&act.locked===true&&['private-viewer','public-drive-verified'].includes(r.deliveryMode)&&sameStamp(r.deadline,act.peerDeadline)&&r.rosterRevision===rosterRevision&&Date.now()<act.peerDeadline.toMillis();
}
export async function peerReceiptStatus(c,a){
 await gate(c,true);
 const [s,act,cl,r]=await Promise.all([read(state(c,a)),read(ref(c,a)),read(doc(db,'portalV2Classes',c)),read(ref(c,a,'peerAccessReceipts','current'))]);
 return {open:receiptReady(r,s,act,cl?.rosterRevision??0,'open'),reset:receiptReady(r,s,act,cl?.rosterRevision??0,'reset')};
}
export async function finalizePeerOpen(c,a){
 const p=await gate(c,true);
 await runTransaction(db,async tx=>{
  const [s,act,cl,r]=await Promise.all([tx.get(state(c,a)),tx.get(ref(c,a)),tx.get(doc(db,'portalV2Classes',c)),tx.get(ref(c,a,'peerAccessReceipts','current'))]);
  if(auth.currentUser?.uid!==p.uid||!receiptReady(r.data(),s.data(),act.data(),cl.data()?.rosterRevision??0,'open'))throw Error('Recibo ausente, vencido ou desatualizado. Confira os arquivos novamente.');
  tx.update(state(c,a),{phase:'open',accessVerified:true,openedAt:serverTimestamp()});
 });
 const saved=await read(state(c,a));if(auth.currentUser?.uid!==p.uid||saved?.phase!=='open'||!saved.openedAt)throw Error('Abertura não confirmada. Atualize o painel.');
 return saved;
}
export async function finalizePeerReset(c,a){
 const p=await gate(c,true),rows=await list(col(c,a,'peerAssignments')),audit=doc(col(c,a,'audit'));
 await runTransaction(db,async tx=>{
  const [s,act,r,...assignments]=await Promise.all([tx.get(state(c,a)),tx.get(ref(c,a)),tx.get(ref(c,a,'peerAccessReceipts','current')),...rows.map(x=>tx.get(ref(c,a,'peerAssignments',x.id)))]);
  if(auth.currentUser?.uid!==p.uid||!receiptReady(r.data(),s.data(),act.data(),0,'reset')||rows.length!==s.data()?.participants||assignments.some(x=>!x.exists()))throw Error('Recibo ou distribuição desatualizados. Confira a limpeza novamente.');
  tx.set(audit,{kind:'peer-reset',author:p.uid,assignmentCount:rows.length,previous:s.data(),assignments:assignments.map(x=>({id:x.id,...x.data()})),at:serverTimestamp()});
  tx.update(ref(c,a),{locked:false,updatedAt:serverTimestamp()});
  for(const x of assignments)tx.delete(x.ref);
  tx.delete(state(c,a));
 });
 if(auth.currentUser?.uid!==p.uid||await read(state(c,a))||!(await read(audit)))throw Error('Recomposição não confirmada. Atualize o painel.');
}
