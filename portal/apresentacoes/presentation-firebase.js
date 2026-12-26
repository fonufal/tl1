import {auth,db,context,watchAuth,login,logout} from '../live/firebase.js';
import {doc,collection,getDocFromServer,getDocsFromServer,query,where,writeBatch,runTransaction,serverTimestamp,Timestamp,onSnapshot,increment} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {activityInput,restrictedLink,externalDeliveryLink,validGrade,validId,voteSummary,shuffled,presentationTargets} from './presentation-core.mjs';
export {watchAuth,login,logout};
function safe(x){if(!validId(x))throw Error('Identificador inválido.');return x;}
function self(){const u=auth.currentUser;if(!u)throw Error('Entre com a conta Google autorizada.');return u;}
const root=(c,...p)=>doc(db,'portalV2Classes',safe(c),...p);
const base=(c,a,...p)=>root(c,'presentationActivities',safe(a),...p);
const catalog=(a,...p)=>doc(db,'portalV2PresentationCatalogs',safe(a),...p);
const under=(c,a,...p)=>collection(db,'portalV2Classes',safe(c),'presentationActivities',safe(a),...p);
const live=(c,mode='current')=>root(c,'presentationLive',mode);
const member=(c,uid)=>root(c,'members',uid);
const records=(snap)=>snap.docs.map(d=>({id:d.id,...d.data()}));
async function read(ref){const s=await getDocFromServer(ref);return s.exists()?{id:s.id,...s.data()}:null;}
export async function presentationContext(){
 const u=self();
 let ctx;
 try{ctx=await context();}catch(e){if(e?.code==='unavailable'||e?.code==='auth/network-request-failed')throw e;}
 const conf=await read(doc(db,'portalV2Config','current'));
 const prepareOnly=ctx?.admin===true&&conf?.facultyWorkspaceEnabled===true&&conf?.pilotOnly===false&&conf?.enabled===false;
 if((!prepareOnly&&(conf?.enabled!==true||conf?.presentationsEnabled!==true))||!Array.isArray(conf.classIds)||conf.classIds.length>30)throw Error('Apresentações ainda não estão habilitadas neste ambiente.');
 if(ctx?.admin)return {...ctx,roles:{},prepareOnly};
 const roles={};
 for(const c of conf.classIds){
  if(!validId(c))continue;
  const role=await read(root(c,'presentationRoles',u.uid));
  if(role?.active===true)roles[c]=role;
 }
 if(!ctx?.classes?.length&&!Object.keys(roles).length)throw Error('Sem matrícula ou função autorizada para Apresentações.');
 return {...ctx,uid:u.uid,admin:false,classes:ctx?.classes??[],roles};
}
export async function activities(c,{admin=false,ids}={}){
 if(ids)return (await Promise.all(ids.filter(validId).map(a=>read(base(c,a))))).filter(Boolean);
 const coll=collection(db,'portalV2Classes',safe(c),'presentationActivities');
 const prep=admin&&(await presentationContext()).prepareOnly===true;
 return records(await getDocsFromServer(admin&&!prep?coll:query(coll,where('published','==',!prep))));
}
export async function topics(c,a){
 const activity=await read(base(c,a));
 if(activity?.reservationScope==='offer')return records(await getDocsFromServer(collection(db,'portalV2PresentationCatalogs',safe(a),'topics')));
 return records(await getDocsFromServer(under(c,a,'topics')));
}
export const ownTopic=(c,a,t)=>read(base(c,a,'topics',safe(t)));
export const ownClaim=(c,a)=>read(base(c,a,'claims',self().uid));
export const ownReservation=(c,a,t)=>read(base(c,a,'reservations',safe(t)));
export const ownSubmission=(c,a,t)=>read(base(c,a,'submissions',safe(t)));
export const ownVote=(c,r)=>read(root(c,'presentationRounds',safe(r),'votes',self().uid));
export async function history(c){return records(await getDocsFromServer(collection(db,'portalV2Classes',safe(c),'histories',self().uid,'presentations')));}
export async function saveActivity(classes,input,{id=null}={}){
 const pc=await presentationContext();
 const targets=presentationTargets(pc,classes).map(safe);
 const original=id?await read(base(targets[0],id)):null,offer=original?.reservationScope==='offer';
 const x=activityInput(input,{draft:pc.prepareOnly===true,globalCatalog:offer});
 if(!id)id=doc(collection(db,'portalV2PresentationDraftIds')).id;
 else safe(id);
 const topicIds=x.topics.map((_,i)=>'t'+String(i+1).padStart(3,'0'));
 await runTransaction(db,async tx=>{
  const prev=await Promise.all(targets.map(c=>tx.get(base(c,id))));
  const topicReads=await Promise.all(targets.map((c,k)=>Promise.all((prev[k].data()?.topicIds??[]).map(t=>tx.get(base(c,id,'topics',safe(t)))))));
  targets.forEach((c,k)=>{
   const old=prev[k].data(),oldTopics=topicReads[k],a=base(c,id);
   if(pc.prepareOnly&&(old?.published===true||old?.locked===true))throw Error('A preparação docente só permite alterar rascunhos.');
   if(old?.locked&&old.peerReviewCount>0)throw Error('Distribuição de avaliações já preparada; preserve a configuração.');
   if(old?.published&&(old.peerReviewCount>0||x.peerReviewCount>0)&&(Boolean(old.commonDelivery)!==x.commonDelivery||(old.peerReviewCount||0)!==x.peerReviewCount||old.peerDeadline?.toMillis()!==(x.peerDeadlineMillis??undefined)||old.deadline?.toMillis()!==(x.deadlineMillis??undefined)||old.kind!==x.kind||old.mode!==x.mode))throw Error('Retire a publicação antes de modificar a configuração de avaliação.');
   if(old&&old.scope.length!==targets.length)throw Error('O escopo original deve ser mantido.');
   if(old&&JSON.stringify([...old.scope].sort())!==JSON.stringify([...targets].sort()))throw Error('O escopo original deve ser mantido.');
   const hasReservation=oldTopics.some(t=>t.data()?.taken);
   if(hasReservation&&(old.kind!==x.kind||old.mode!==x.mode||oldTopics.length!==x.topics.length||oldTopics.some((t,i)=>t.data()?.label!==x.topics[i])))throw Error('Esta atividade já tem reservas. Mantenha a lista e o tipo, ou crie uma nova.');
   tx.set(a,{name:x.name,instructions:x.instructions,kind:x.kind,mode:x.mode,format:x.format,seconds:x.seconds,ratingSeconds:x.ratingSeconds,peer:x.peer,commonDelivery:x.commonDelivery,peerReviewCount:x.peerReviewCount,peerDeadline:x.peerDeadlineMillis===null?null:Timestamp.fromMillis(x.peerDeadlineMillis),date:x.date,deadline:x.deadlineMillis===null?null:Timestamp.fromMillis(x.deadlineMillis),scope:targets,topicIds,...(offer?{reservationScope:'offer'}:{}),published:old?.published===true,locked:old?.locked===true,updatedAt:serverTimestamp(),createdAt:old?.createdAt??serverTimestamp(),createdBy:old?.createdBy??self().uid});
   x.topics.forEach((label,i)=>{if(oldTopics[i]?.data()?.label!==label)tx.set(base(c,id,'topics',topicIds[i]),{label,position:i,taken:false});});
   oldTopics.slice(x.topics.length).forEach(t=>tx.delete(t.ref));
  });
 });
 return id;
}
export async function setPublished(classes,a,published){
 const pc=await presentationContext();
 if(pc.prepareOnly)throw Error('A publicação não está disponível durante a preparação docente.');
 const targets=presentationTargets(pc,classes);
 const batch=writeBatch(db);
 for(const c of targets){
  const old=await read(base(c,a));
  if(published&&old?.kind==='delivery'&&(!old.deadline||old.deadline.toMillis()<=Date.now()||(old.peerReviewCount>0&&(!old.peerDeadline||old.peerDeadline.toMillis()<=old.deadline.toMillis()))))throw Error('Defina os prazos de entrega e avaliação antes de publicar.');
  batch.update(base(c,a),{published,updatedAt:serverTimestamp()});
 }
 await batch.commit();
}
export async function reserve(c,a,t){
 const activity=await read(base(c,a));
 if(activity?.reservationScope==='offer')return reserveOffer(c,a,t);
 const u=self(),ref=base(c,a,'claims',u.uid),res=base(c,a,'reservations',safe(t)),topic=base(c,a,'topics',t),reservationId=crypto.randomUUID();
 await runTransaction(db,async tx=>{
  const [ar,tr,cr,m]=await Promise.all([tx.get(base(c,a)),tx.get(topic),tx.get(ref),tx.get(member(c,u.uid))]);
  if(cr.exists()){if(cr.data().topicId===t)return;throw Error('Você já tem uma reserva nesta atividade.');}
  if(!ar.data()?.published||!tr.exists()||tr.data().taken||!m.exists())throw Error('Tópico indisponível ou matrícula não autorizada.');
  tx.update(topic,{taken:true});
  tx.set(ref,{topicId:t,role:'owner',name:m.data().name,at:serverTimestamp()});
  tx.set(res,{owner:u.uid,ownerName:m.data().name,topic:tr.data().label,status:'active',count:1,reservationId,at:serverTimestamp()});
 });
 return ownClaim(c,a);
}
async function reserveOffer(c,a,t){
 const u=self(),reservationId=crypto.randomUUID(),gc=catalog(a,'claims',u.uid),gt=catalog(a,'topics',safe(t)),lc=base(c,a,'claims',u.uid);
 await runTransaction(db,async tx=>{
  const [ar,top,claim,local,m]=await Promise.all([tx.get(base(c,a)),tx.get(gt),tx.get(gc),tx.get(lc),tx.get(member(c,u.uid))]);
  if(claim.exists()||local.exists())throw Error('Você já selecionou um artigo nesta oferta.');
  if(!ar.data()?.published||ar.data().locked||!top.exists()||top.data().taken||!m.exists())throw Error('Artigo indisponível ou matrícula não autorizada.');
  const x=top.data(),at=serverTimestamp();tx.update(gt,{taken:true});
  tx.set(gc,{classId:c,topicId:t,at});tx.set(catalog(a,'locks',t),{owner:u.uid,classId:c,at});
  tx.set(base(c,a,'topics',t),{label:x.label,position:x.position,taken:true});
  tx.set(lc,{topicId:t,role:'owner',name:m.data().name,at});
  tx.set(base(c,a,'reservations',t),{owner:u.uid,ownerName:m.data().name,topic:x.label,status:'active',count:1,reservationId,at});
 });return ownClaim(c,a);
}
export async function importPreparationBundle(bundle){
 const pc=await presentationContext();if(!pc.admin||pc.prepareOnly!==true)throw Error('Importação somente na preparação docente privada.');
 if(bundle?.format!=='tl1-apresentacoes-preparacao-v1'||!Array.isArray(bundle.activities)||bundle.activities.length!==2)throw Error('Pacote de preparação inválido.');
 const targets=presentationTargets(pc,'TODAS'),term=pc.config.activeTerm;
 if(targets.length!==2)throw Error('A oferta precisa conter as duas turmas ativas.');
 const [av1,av2]=bundle.activities;
 if(av1.idSeed!=='av1-divulgacao-cadlin'||av2.idSeed!=='av2-linguistica-tres-minutos'||!Array.isArray(av1.catalog)||av1.catalog.length!==383||av2.topics.length!==51)throw Error('Catálogo ou tópicos inesperados.');
 const ids=[av1,av2].map(x=>safe(x.idSeed+'-'+term.replace(/[^A-Za-z0-9_-]/g,'-')));
 const [x,y]=[activityInput(av1,{draft:true,globalCatalog:true}),activityInput(av2,{draft:true})];
 const articles=av1.catalog;if(new Set(articles.map(z=>z.id)).size!==articles.length||new Set(articles.map(z=>z.doi)).size!==articles.length)throw Error('DOI ou identificador duplicado.');
 const docs=await Promise.all(ids.flatMap(a=>targets.map(c=>read(base(c,a)))));
 // Strict idempotence: never replace an existing semester's draft by accident.
 if(docs.some(Boolean))throw Error('Já existe ao menos um rascunho destes IDs. Confira os existentes; a importação não sobrescreve dados.');
 const global=await read(catalog(ids[0]));if(global)throw Error('Já existe catálogo no ID desta oferta.');
 const b=writeBatch(db);
 const build=(z,topicIds)=>({name:z.name,instructions:z.instructions,kind:z.kind,mode:z.mode,format:z.format,seconds:z.seconds,ratingSeconds:z.ratingSeconds,peer:z.peer,commonDelivery:z.commonDelivery,peerReviewCount:z.peerReviewCount,peerDeadline:null,date:'',deadline:null,scope:targets,topicIds,published:false,locked:false,updatedAt:serverTimestamp(),createdAt:serverTimestamp(),createdBy:self().uid});
 // 491 writes: 383 articles + metadata + 4 activities + 102 AV2 topics.
 b.set(catalog(ids[0]),{term,scope:targets,source:'Cadernos de Linguística OAI-PMH/Crossref',count:articles.length});
 articles.forEach((z,i)=>b.set(catalog(ids[0],'topics',safe(z.id)),{label:z.title+' · '+z.year,title:z.title,authors:z.authors,doi:z.doi,url:z.url,year:z.year,position:i,taken:false}));
 const topicIds=y.topics.map((_,i)=>'t'+String(i+1).padStart(3,'0'));
 for(const c of targets){b.set(base(c,ids[0]),{...build(x,[]),reservationScope:'offer'});b.set(base(c,ids[1]),build(y,topicIds));y.topics.forEach((label,i)=>b.set(base(c,ids[1],'topics',topicIds[i]),{label,position:i,taken:false}));}
 await b.commit();return ids;
}
export async function createInvite(c,a,t){
 const id=crypto.randomUUID(),ref=base(c,a,'invites',id),u=self();
 const reservation=await ownReservation(c,a,t);
 if(reservation?.owner!==u.uid)throw Error('Somente quem iniciou o grupo pode emitir convites.');
 const tx=writeBatch(db);tx.set(ref,{topicId:safe(t),owner:u.uid,reservationId:reservation.reservationId,used:false,at:serverTimestamp()});await tx.commit();
 return id;
}
export async function joinGroup(c,a,code){
 safe(code);
 const u=self(),ref=base(c,a,'claims',u.uid),inv=base(c,a,'invites',code);
 await runTransaction(db,async tx=>{
  const [iv,cr,me]=await Promise.all([tx.get(inv),tx.get(ref),tx.get(member(c,u.uid))]);
  if(cr.exists())throw Error('Você já tem uma reserva nesta atividade.');
  if(!iv.exists()||iv.data().used||!me.exists())throw Error('Convite indisponível.');
  const t=safe(iv.data().topicId);
  tx.update(inv,{used:true,usedBy:u.uid});
  tx.update(base(c,a,'reservations',t),{count:increment(1),lastInvite:code,lastMember:u.uid});
  tx.set(ref,{topicId:t,role:'member',name:me.data().name,invite:code,at:serverTimestamp()});
 });
 return ownClaim(c,a);
}
export async function submit(c,a,t,input){
 if(input.destination==='sigaa'){
  if(!input.reference?.trim()||input.reference.length>240)throw Error('Informe a referência da entrega privada já realizada no SIGAA.');
 }else if(input.confirmRestricted!==true)throw Error('Confirme que o material pode ser acessado pelos avaliadores autorizados.');
 let dest=input.destination==='sigaa'?'sigaa':input.destination==='external'?'external':'drive';
 if(dest==='external'&&input.format!=='link')throw Error('Links externos usam o formato link.');
 const link=dest==='drive'?restrictedLink(input.link,input.format):dest==='external'?externalDeliveryLink(input.link):'';
 if(dest==='external'&&/^https:\/\/(drive|docs)\.google\.com\//.test(link))dest='drive';
 const docData={destination:dest,format:input.format,link,reference:dest==='sigaa'?input.reference.trim():'',submittedBy:self().uid,submittedAt:serverTimestamp()};
 if(!['pdf','link'].includes(input.format))throw Error('Informe o formato da entrega.');
 const ref=base(c,a,'submissions',safe(t));
 await runTransaction(db,async tx=>{const s=await tx.get(ref);if(s.exists())throw Error('Entrega já registrada. Solicite revisão ao professor.');tx.set(ref,docData);});
 return ownSubmission(c,a,t);
}
// Prof-only. Preserve the full archived record in one append-only audit entry.
export async function cancelReservation(c,a,t,reason){
 if(typeof reason!=='string'||!reason.trim()||reason.length>500)throw Error('Informe o motivo do cancelamento.');
 const res=base(c,a,'reservations',safe(t)),top=base(c,a,'topics',t),audit=doc(under(c,a,'audit'));
 const claims=records(await getDocsFromServer(query(under(c,a,'claims'),where('topicId','==',t))));
 await runTransaction(db,async tx=>{
  const [r,activity,presentation,submission,review,...current]=await Promise.all([tx.get(res),tx.get(base(c,a)),tx.get(live(c)),tx.get(base(c,a,'submissions',t)),tx.get(base(c,a,'reviews',t)),...claims.map(p=>tx.get(base(c,a,'claims',p.id)))]);
  if(!r.exists()||r.data().status!=='active'||r.data().count!==current.length||current.some(p=>p.data()?.topicId!==t))throw Error('Reserva alterada. Atualize.');
  const offer=activity.data()?.reservationScope==='offer';
  let gs=[],lock=null,gc=null;if(offer){[lock,gc,...gs]=await Promise.all([tx.get(catalog(a,'locks',t)),tx.get(catalog(a,'claims',r.data().owner)),...activity.data().scope.map(k=>tx.get(base(k,a)))]);if(!lock.exists()||!gc.exists()||gs.some(z=>z.data()?.published!==false||z.data()?.locked!==false))throw Error('Retire a publicação das duas turmas antes de cancelar.');}
  if(activity.data()?.published)throw Error('Retire a publicação temporariamente antes de cancelar a reserva.');
  if(activity.data()?.locked===true||presentation.data()?.activityId===a||submission.exists()||review.exists())throw Error('Já existe sessão, entrega ou devolutiva; preservar o registro e tratar com o docente.');
  tx.set(audit,{kind:'cancel-reservation',topicId:t,reservation:r.data(),claims:current.map(p=>({uid:p.id,...p.data()})),reason:reason.trim(),author:self().uid,at:serverTimestamp()});
  current.forEach(p=>tx.delete(p.ref));tx.delete(res);if(offer){tx.delete(top);tx.delete(lock.ref);tx.delete(gc.ref);tx.update(catalog(a,'topics',t),{taken:false});}else tx.update(top,{taken:false});
 });
 return read(audit);
}
export async function deliveryRows(c,a){
 const refs=['reservations','claims','submissions','reviews'];
 const [reservations,claims,submissions,reviews]=await Promise.all(refs.map(x=>getDocsFromServer(under(c,a,x)).then(records)));
 return reservations.filter(r=>r.status==='active').map(r=>({reservation:r,participants:claims.filter(x=>x.topicId===r.id),submission:submissions.find(x=>x.id===r.id),review:reviews.find(x=>x.id===r.id)}));
}
export async function writeReview(c,a,t,grade,note){
 if((await read(base(c,a)))?.peerReviewCount>0)throw Error('Use o painel de avaliação por pares desta atividade.');
 if(!validGrade(grade)||typeof note!=='string'||note.length>3000)throw Error('Nota ou devolutiva inválida.');
 const ref=base(c,a,'reviews',safe(t));await runTransaction(db,async tx=>{
  const old=await tx.get(ref);
  if(old.data()?.confirmed===true)throw Error('Devolutiva já confirmada pelo professor.');
  tx.set(ref,{grade,note,reviewedBy:self().uid,reviewedAt:serverTimestamp(),confirmed:false});
 });return read(ref);
}
export async function releaseDelivery(c,a,t,row){
 if((await read(base(c,a)))?.peerReviewCount>0)throw Error('Use a liberação de resultados da avaliação por pares.');
 if(!row.review||!validGrade(row.review.grade))throw Error('Falta uma devolutiva válida.');
 const batch=writeBatch(db);
 batch.update(base(c,a,'reviews',t),{confirmed:true,confirmedBy:self().uid,confirmedAt:serverTimestamp()});
 for(const p of row.participants)batch.set(root(c,'histories',p.id,'presentations',a),{activityId:a,title:row.activityTitle,topic:row.reservation.topic,grade:row.review.grade,note:row.review.note,kind:'delivery',detailsReleased:false,releasedAt:serverTimestamp()});
 await batch.commit();
}
export function watchPresentation(c,mode,next,error){
 const ref=live(c,mode);
 return onSnapshot(ref,{includeMetadataChanges:true},s=>{if(s.metadata.fromCache||s.metadata.hasPendingWrites){next(null,true);return;}next(s.exists()?s.data():null,false);},error);
}
export const loadPresentation=(c,mode='current')=>read(live(c,mode));
export async function prepareSession(c,a,{random=Math.random}={}){
 const aa=await read(base(c,a)),rows=await getDocsFromServer(under(c,a,'reservations')).then(records);
 if(!aa?.published||aa.kind!=='oral')throw Error('Publique uma atividade presencial antes de abrir a sessão.');
 const activeRows=rows.filter(r=>r.status==='active');
 const order=shuffled(await Promise.all(activeRows.map(async r=>{const m=await read(member(c,r.owner));return {topicId:r.id,topic:r.topic,name:m?.name||r.ownerName||'Estudante'};})),random);
 if(!order.length)throw Error('Nenhuma reserva confirmada.');
 const enrollment=await getDocsFromServer(collection(db,'portalV2Classes',safe(c),'eligibleEmails'));
 const expected=enrollment.docs.filter(x=>x.data().active===true).length;
 const rr=doc(collection(db,'portalV2Classes',safe(c),'presentationSessions'));
 await runTransaction(db,async tx=>{
  const [old,activity]=await Promise.all([tx.get(live(c)),tx.get(base(c,a))]);
  if(!activity.data()?.published||activity.data()?.kind!=='oral')throw Error('Estado da atividade alterado.');
  const topicDocs=await Promise.all(activity.data().topicIds.map(t=>tx.get(base(c,a,'topics',safe(t)))));
  const taken=topicDocs.filter(t=>t.data()?.taken===true).map(t=>t.id).sort();
  if(JSON.stringify(taken)!==JSON.stringify(order.map(x=>x.topicId).sort()))throw Error('As reservas mudaram. Prepare a sessão novamente.');
  if(old.exists()&&!['done','ready'].includes(old.data().phase))throw Error('Há uma sessão em andamento nesta turma.');
  if(old.data()?.phase==='ready'&&old.data().index!==0)throw Error('A sessão já teve apresentações; avance ou encerre.');
  const data={activityId:a,sessionId:rr.id,title:aa.name,phase:'ready',index:0,total:order.length,peer:aa.peer,seconds:aa.seconds,ratingSeconds:aa.ratingSeconds,openedAt:null,roundId:'',topicId:order[0].topicId,topic:order[0].topic,updatedAt:serverTimestamp()};
  tx.update(base(c,a),{locked:true,updatedAt:serverTimestamp()});
  tx.set(rr,{order,activityId:a,expected,createdAt:serverTimestamp()});
  tx.set(live(c),data);tx.set(live(c,'projection'),{...data,name:order[0].name,next:order[1]??null});
 });
 return rr.id;
}
export const sessionOrder=(c,s)=>read(root(c,'presentationSessions',safe(s)));
export async function changePhase(c,expected,action){
 await runTransaction(db,async tx=>{
  const cur=await tx.get(live(c));
  const d=cur.data();if(!d||d.sessionId!==expected.sessionId||d.phase!==expected.phase||d.index!==expected.index)throw Error('Estado alterado. Atualize antes de continuar.');
  const s=await tx.get(root(c,'presentationSessions',safe(d.sessionId)));const order=s.data().order;let index=d.index,phase=d.phase;
  if(action==='start'&&phase==='ready')phase='present';
  else if(['end','expire'].includes(action)&&phase==='present')phase=d.peer?'rating':'next';
  else if(['end','expire'].includes(action)&&phase==='rating')phase='next';
  else if(action==='next'&&phase==='next'){index++;phase=index>=order.length?'done':'ready';}
  else throw Error('Comando indisponível nesta etapa.');
  const item=order[index],roundId=d.sessionId+'_'+index;
  if(phase==='rating')tx.set(root(c,'presentationRounds',roundId),{activityId:d.activityId,sessionId:d.sessionId,topicId:item.topicId,index,openedAt:serverTimestamp(),seconds:d.ratingSeconds});
  const data={...d,index,phase,transition:action,openedAt:['present','rating'].includes(phase)?serverTimestamp():null,roundId:phase==='rating'?roundId:'',topicId:item?.topicId??'',topic:item?.topic??'',updatedAt:serverTimestamp()};
  tx.set(live(c),data);tx.set(live(c,'projection'),{...data,name:item?.name??'',next:order[index+1]??null});
 });
}
export async function rate(c,state,score){
 if(!validGrade(score)||!Number.isInteger(score)||state.phase!=='rating')throw Error('Avaliação indisponível.');
 const ref=root(c,'presentationRounds',safe(state.roundId),'votes',self().uid);
 await runTransaction(db,async tx=>{const old=await tx.get(ref);if(old.exists()){if(old.data().score!==score)throw Error('Você já enviou sua avaliação.');return;}tx.set(ref,{score,at:serverTimestamp()});});
 const vote=await read(ref);if(!vote)throw Error('Não foi possível confirmar a avaliação no servidor.');
 return vote;
}
export async function results(c,state){
 const session=await sessionOrder(c,state.sessionId);
 if(!session)return [];
 const [claims,rows]=await Promise.all([getDocsFromServer(under(c,session.activityId,'claims')).then(records),Promise.all(session.order.map((row,i)=>getDocsFromServer(collection(db,'portalV2Classes',c,'presentationRounds',session.id+'_'+i,'votes')).then(records)))]);
 return session.order.map((row,i)=>{const participants=claims.filter(x=>x.topicId===row.topicId);return {...row,participants,...voteSummary(rows[i],state.peer?session.expected-participants.length:0)};});
}
export async function releaseOral(c,state,rows){
 if(state.phase!=='done')throw Error('Encerre a sessão antes de liberar.');
 const batch=writeBatch(db);
 for(const row of rows)for(const p of row.participants)batch.set(root(c,'histories',p.id,'presentations',state.activityId),{activityId:state.activityId,title:state.title,topic:row.topic,mean:row.mean,received:row.received,expected:row.expected,kind:'oral',detailsReleased:false,releasedAt:serverTimestamp()});
 await batch.commit();
}

export async function reserveCommon(c,a){
 const u=self(),claim=base(c,a,'claims',u.uid),id='w'+crypto.randomUUID(),topic=base(c,a,'topics',id),res=base(c,a,'reservations',id),rid=crypto.randomUUID();
 await runTransaction(db,async tx=>{
  const [ar,cr,m]=await Promise.all([tx.get(base(c,a)),tx.get(claim),tx.get(member(c,u.uid))]);
  const act=ar.data();
  if(cr.exists())return;
  if(!act?.published||act.commonDelivery!==true||act.locked===true||act.kind!=='delivery'||act.mode!=='individual'||!m.exists())throw Error('Entrega indisponível.');
  tx.set(topic,{label:'Trabalho individual',position:0,taken:true});
  tx.set(claim,{topicId:id,role:'owner',name:m.data().name,at:serverTimestamp()});
  tx.set(res,{owner:u.uid,ownerName:m.data().name,topic:'Trabalho individual',status:'active',count:1,reservationId:rid,at:serverTimestamp()});
 });
 return ownClaim(c,a);
}
