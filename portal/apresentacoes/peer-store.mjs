import {auth,db,context} from '../live/firebase.js';
import {doc,collection,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,writeBatch} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {allocatePeers,peerProgress,peerResults} from './peer-core.mjs';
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
 const p=await gate(c,true),activity=await read(ref(c,a)),k=activity?.peerReviewCount;
 if(!activity?.published||activity.kind!=='delivery'||activity.mode!=='individual'||!Number.isInteger(k)||k<1||!activity.peerDeadline||Date.now()<activity.deadline?.toMillis()||Date.now()>=activity.peerDeadline.toMillis())throw Error('Aguarde o fim do prazo de entrega e confira o prazo de avaliação.');
 const [rows,en]=await Promise.all([deliveryRows(c,a),list(collection(db,'portalV2Classes',c,'eligibleEmails'))]);
 const active=new Set(en.filter(x=>x.active===true&&x.uid).map(x=>x.uid));
 const items=rows.filter(r=>r.submission&&r.participants.length===1&&r.participants[0].id===r.reservation.owner&&r.submission.submittedBy===r.reservation.owner&&active.has(r.reservation.owner));
 if(items.some(r=>!r.submission.link||r.submission.destination==='sigaa'))throw Error('Há entrega sem arquivo/link acessível no portal. Resolva antes de distribuir.');
 const assignments=allocatePeers(items.map(r=>({uid:r.reservation.owner,topicId:r.reservation.id})),k);
 await runTransaction(db,async tx=>{
  if(auth.currentUser?.uid!==p.uid)throw Error('Sessão alterada.');
  const [act,old]=await Promise.all([tx.get(ref(c,a)),tx.get(state(c,a))]);
  if(old.exists()||act.data()?.locked||act.data()?.peerReviewCount!==k||act.data()?.deadline?.toMillis()!==activity.deadline.toMillis()||act.data()?.peerDeadline?.toMillis()!==activity.peerDeadline.toMillis())throw Error('Configuração alterada ou distribuição já existente.');
  // Submissions are immutable and server deadline has passed; one atomic allocation.
  tx.set(state(c,a),{phase:'prepared',required:k,participants:assignments.length,preparedAt:serverTimestamp()});
  tx.update(ref(c,a),{locked:true,updatedAt:serverTimestamp()});
  for(const row of assignments)tx.set(ref(c,a,'peerAssignments',row.uid),{ownTopic:row.ownTopic,targets:row.targets,createdAt:serverTimestamp()});
 });
 return read(state(c,a));
}
export async function peerState(c,a){await gate(c);return read(state(c,a))}
export async function ownPeers(c,a){
 const p=await gate(c),s=await read(state(c,a));
 if(!s||!['open','closed','released'].includes(s.phase))return {state:s,assignment:null,items:[],progress:null};
 const assignment=await read(ref(c,a,'peerAssignments',p.uid));
 if(!assignment)return {state:s,assignment:null,items:[],progress:null};
 const scores=Object.fromEntries((await list(col(c,a,'peerScores',p.uid,'items'))).map(x=>[x.id,x]));
 const items=await Promise.all(assignment.targets.map(async t=>({id:t,submission:s.phase==='open'?await read(ref(c,a,'submissions',t)):null,score:scores[t]})));
 if(auth.currentUser?.uid!==p.uid)throw Error('Sessão alterada.');
 return {state:s,assignment,items,progress:peerProgress(assignment,scores)};
}
export async function scorePeer(c,a,t,grade,note=''){
 const p=await gate(c);
 if(!validId(t)||!validGrade(grade)||typeof note!=='string'||note.length>1500)throw Error('Avaliação inválida.');
 const target=ref(c,a,'peerScores',p.uid,'items',t);
 await runTransaction(db,async tx=>{
  if(auth.currentUser?.uid!==p.uid)throw Error('Sessão alterada.');
  const old=await tx.get(target);
  if(old.exists())throw Error('Avaliação já registrada.');
  tx.set(target,{grade,note:note.trim(),submittedAt:serverTimestamp()});
 });
 const confirmed=await read(target);if(!confirmed||confirmed.grade!==grade)throw Error('Avaliação não confirmada.');
 return confirmed;
}
export async function peerOffice(c,a){
 await gate(c,true);const s=await read(state(c,a));if(!s)return {state:null,rows:[]};
 const [assignments,rows]=await Promise.all([list(col(c,a,'peerAssignments')),deliveryRows(c,a)]);
 const by=Object.fromEntries(await Promise.all(assignments.map(async x=>[x.id,Object.fromEntries((await list(col(c,a,'peerScores',x.id,'items'))).map(y=>[y.id,y]))])));
 return {state:s,rows:peerResults(assignments.map(x=>({...x,uid:x.id})),by,s.required).map(x=>({...x,name:rows.find(r=>r.reservation.id===x.topicId)?.participants[0]?.name||'Estudante',topic:rows.find(r=>r.reservation.id===x.topicId)?.reservation.topic||''}))};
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
 const eligible=office.rows.filter(r=>r.complete&&r.mean!==null);
 if(!eligible.length)throw Error('Nenhum resultado completo. Trate pendências antes de liberar.');
 await runTransaction(db,async tx=>{
  const s=await tx.get(state(c,a));
  if(auth.currentUser?.uid!==p.uid||s.data()?.phase!=='closed')throw Error('Estado alterado.');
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
  if(auth.currentUser?.uid!==p.uid||!['prepared','open','closed'].includes(s.data()?.phase)||s.data()?.releasedCount>0||end<=Date.now()||end<=act.data()?.peerDeadline?.toMillis())throw Error('Escolha prazo posterior, antes de liberar resultados.');
  tx.update(ref(c,a),{peerDeadline:Timestamp.fromMillis(end),updatedAt:serverTimestamp()});
  if(s.data().phase==='closed')tx.update(state(c,a),{phase:'prepared',reopenedAt:serverTimestamp()});
 });
}
