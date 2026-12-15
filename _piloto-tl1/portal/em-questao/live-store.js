import * as api from '../live/firebase.js';
import {doc,collection,query,where,getDocFromServer,getDocsFromServer,getCountFromServer,updateDoc,runTransaction,writeBatch,serverTimestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {validateBatch,canonicalBatchValue,normalizedActivityTitle,validatePackage,safePublicStep,aggregateSafe,pairedSafe,privateDetail,summaryFor} from './model.mjs';
export {context,watchAuth,login,logout,watchLive,extend,history} from '../live/firebase.js';
const {db,auth}=api;
const cls=(id,...p)=>doc(db,'portalV2Classes',id,...p), coll=(id,...p)=>collection(db,'portalV2Classes',id,...p);
const live=id=>cls(id,'quizLive','current'), run=(id,r)=>cls(id,'quizRuns',r);
const bank=collection(db,'portalV2Activities');
async function sha256(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('')}
async function titleRef(title){return doc(db,'portalV2ActivityTitles',await sha256(normalizedActivityTitle(title)))}
const own=()=>{if(!auth.currentUser)throw Error('Faça login.');return auth.currentUser.uid};
export const listActivities=api.listActivities;
export const getJoined=async(cid,v)=>(await getDocFromServer(cls(cid,'quizRuns',v.runId,'participants',own()))).exists();
export const ownAnswer=api.ownAnswer;
const assertActor=id=>{if(auth.currentUser?.uid!==id)throw Error('A conta mudou. Nenhuma operação anterior será exibida.')};
export async function acknowledge(cid,v){
 const uid=own(),ref=cls(cid,'quizRuns',v.runId,'participants',uid);
 const read=async()=>{assertActor(uid);const snap=await getDocFromServer(ref);assertActor(uid);return snap.exists()};
 try{await runTransaction(db,async tx=>{
  assertActor(uid);const snap=await tx.get(ref);assertActor(uid);
  if(!snap.exists())tx.set(ref,{joinedAt:serverTimestamp()});
 })}catch(err){if(!await read())throw err}
 return read();
}
export async function answer(cid,v,choice,confidence=''){
 if(!Number.isInteger(choice)||choice<0||choice>=v.options?.length)throw Error('Selecione uma alternativa.');
 if(!v.confidenceEnabled)confidence='';
 const uid=own(),ref=cls(cid,'quizRuns',v.runId,'rounds',v.stepId,'answers',uid);
 const confirm=async()=>{
  assertActor(uid);const saved=(await getDocFromServer(ref)).data();assertActor(uid);
  return saved?{saved,same:saved.choice===choice&&saved.confidence===confidence}:null;
 };
 try{await runTransaction(db,async tx=>{
  assertActor(uid);const snap=await tx.get(ref);assertActor(uid);
  if(snap.exists())return;
  tx.set(ref,{choice,confidence,submittedAt:serverTimestamp()});
 })}catch(e){const existing=await confirm();if(existing)return existing;throw e}
 const existing=await confirm();if(!existing)throw Error('Não foi possível confirmar a resposta no servidor.');
 return existing;
}
export async function saveVersion(pkg,defaultSeconds,scope,previousId=null){
 validatePackage(pkg);
 if(!Number.isInteger(defaultSeconds)||defaultSeconds<10||defaultSeconds>600)throw Error('Tempo padrão deve ficar entre 10 e 600 segundos.');
 if(typeof scope!=='string'||!scope)throw Error('Turma inválida.');
 const actor=own(),ref=doc(bank),title=await titleRef(pkg.title);
 const existing=await listActivities();assertActor(actor);
 const prior=previousId?existing.find(x=>x.id===previousId):null;
 if(existing.some(x=>normalizedActivityTitle(x.package?.title)===normalizedActivityTitle(pkg.title)&&(!prior||(x.seriesId||x.id)!==(prior.seriesId||prior.id))))throw Error('Já existe outra série com este título. Edite a série existente.');
 await runTransaction(db,async tx=>{
  assertActor(actor);const titleSnap=await tx.get(title);let seriesId=ref.id,version=1;
  if(previousId){
   const previous=(await tx.get(doc(bank,previousId))).data();if(!previous)throw Error('Versão anterior não encontrada.');
   seriesId=previous.seriesId||previousId;
   const seriesRef=doc(bank,seriesId);
   const series=seriesId===previousId?previous:(await tx.get(seriesRef)).data();
   if(!series)throw Error('Série de versões não encontrada.');
   version=Math.max(series.latestVersion||1,previous.version||1)+1;
   if(titleSnap.exists()&&titleSnap.data().seriesId!==seriesId)throw Error('Título já utilizado em outra série.');
   tx.update(seriesRef,{latestVersion:version});
  }else if(titleSnap.exists())throw Error('Título já utilizado.');
  if(!titleSnap.exists())tx.set(title,{seriesId,createdAt:serverTimestamp()});
  tx.set(ref,{package:pkg,defaultSeconds,scope,status:'draft',seriesId,version,previousVersionId:previousId,createdAt:serverTimestamp(),createdBy:own(),...(!previousId?{latestVersion:1}:{})});
 });
 return ref.id;
}
export async function approveDraft(id){
 const ref=doc(bank,id);
 await runTransaction(db,async tx=>{
  const s=await tx.get(ref);if(!s.exists())throw Error('Rascunho inexistente.');
  if(s.data().status==='approved')return;
  if(s.data().status!=='draft')throw Error('Estado inválido.');
  validatePackage(s.data().package);
  tx.update(ref,{status:'approved',approvedAt:serverTimestamp(),approvedBy:own()});
 });
}
export async function activate(cid,activityId){
 const a=doc(bank,activityId), rr=doc(coll(cid,'quizRuns'));
 await runTransaction(db,async tx=>{
  const [l,selected]=await Promise.all([tx.get(live(cid)),tx.get(a)]);
  const v=selected.data();
  if(v?.status!=='approved'||(v.scope!=='TODAS'&&v.scope!==cid))throw Error('A atividade não foi aprovada para esta turma.');
  if(l.exists()&&!['ended','idle'].includes(l.data().phase))throw Error('Já existe uma sessão ativa nesta turma.');
  const items=validatePackage(v.package);
  tx.set(rr,{activityId,title:v.package.title,items,defaultSeconds:v.defaultSeconds,index:-1,version:v.version||1,createdAt:serverTimestamp(),status:'active'});
  tx.set(live(cid),{runId:rr.id,title:v.package.title,total:items.length,phase:'lobby',index:-1,updatedAt:serverTimestamp()});
 });
 return rr.id;
}
export async function next(cid,old){
 await runTransaction(db,async tx=>{
  const [l,r]=await Promise.all([tx.get(live(cid)),tx.get(run(cid,old.runId))]);
  const v=l.data(),data=r.data();
  if(v?.runId!==old.runId||v.index!==old.index||!['lobby','result'].includes(v.phase))throw Error('A sessão já mudou. Atualize.');
  const index=v.index+1,item=data?.items[index];if(!item)throw Error('A última etapa já foi concluída.');
  tx.update(run(cid,old.runId),{index});
  tx.set(live(cid),{runId:old.runId,title:data.title,total:data.items.length,phase:'question',index,...safePublicStep(item),seconds:item.seconds??data.defaultSeconds,openedAt:serverTimestamp(),updatedAt:serverTimestamp()});
 });
}
async function getRound(cid,r,step){return (await getDocsFromServer(coll(cid,'quizRuns',r,'rounds',step,'answers'))).docs.map(x=>({uid:x.id,...x.data()}))}
async function getPeople(cid,r){return (await getDocsFromServer(coll(cid,'quizRuns',r,'participants'))).docs.map(x=>x.id)}
export async function counts(cid,v){
 const [p,a]=await Promise.all([getCountFromServer(coll(cid,'quizRuns',v.runId,'participants')),v.stepId?getCountFromServer(coll(cid,'quizRuns',v.runId,'rounds',v.stepId,'answers')):null]);
 return {participants:p.data().count,answered:a?.data().count||0};
}
// Only a docente can write/read this private run document; do not use the machine wall clock.
export async function sampleControllerClock(cid,v){
 const ref=run(cid,v.runId);
 await updateDoc(ref,{controllerClockAt:serverTimestamp()});
 const sample=(await getDocFromServer(ref)).data()?.controllerClockAt?.toMillis?.();
 if(!Number.isFinite(sample))throw Error('Não foi possível confirmar o relógio do servidor.');
 return sample;
}
export async function close(cid,old,{deadlineOnly=false}={}){
 await runTransaction(db,async tx=>{
  const snap=await tx.get(live(cid)),v=snap.data();
  if(v?.runId!==old.runId||v.stepId!==old.stepId)throw Error('A etapa já mudou.');
  if(v.phase==='result'||v.phase==='closed')return;
  if(v.phase!=='question')throw Error('A etapa não está aberta.');
  // deadlineOnly requires the separately deployed rule that tests request.time against openedAt + duration.
  tx.update(live(cid),{phase:'closed',closeMode:deadlineOnly?'expiry':'teacher',updatedAt:serverTimestamp()});
 });
 const after=(await getDocFromServer(live(cid))).data();
 if(after?.phase==='result'&&after.runId===old.runId&&after.stepId===old.stepId)return;
 const [r,people,answers]=await Promise.all([getDocFromServer(run(cid,old.runId)),getPeople(cid,old.runId),getRound(cid,old.runId,old.stepId)]);
 const items=r.data()?.items||[],item=items.find(x=>x.id===old.stepId);
 if(!item)throw Error('Snapshot da etapa não encontrado.');
 const {rows,aggregate}=aggregateSafe(item,answers,people);
 const prior=items.slice(0,old.index).reverse().find(i=>i.questionId===item.questionId);
 const priorClosed=prior&&(await getDocFromServer(cls(cid,'quizRuns',old.runId,'rounds',prior.id))).exists();
 const paired=priorClosed?pairedSafe(prior,item,aggregateSafe(prior,await getRound(cid,old.runId,prior.id),people).rows,rows):null;
 const summary={...aggregate,paired};
 await runTransaction(db,async tx=>{
  const l=await tx.get(live(cid)),v=l.data();
  if(v?.runId!==old.runId||v.stepId!==old.stepId)throw Error('A etapa já mudou.');
  if(v.phase==='result')return;
  if(v.phase!=='closed')throw Error('A etapa não foi encerrada.');
  tx.set(cls(cid,'quizRuns',old.runId,'rounds',old.stepId),{...summary,closedAt:serverTimestamp()});
  tx.update(live(cid),{phase:'result',aggregate:summary,...(item.type==='hypothesis'?{}:{correct:item.correct,explanation:item.explanation}),updatedAt:serverTimestamp()});
 });
}
export async function finish(cid,old){
 const id=old.runId;
 await runTransaction(db,async tx=>{
  const l=await tx.get(live(cid)),v=l.data();
  if(v?.runId!==id)throw Error('A sessão já mudou.');
  if(['ended','finalizing'].includes(v.phase))return;
  if(!['result','lobby'].includes(v.phase))throw Error('Encerre a etapa antes de concluir.');
  tx.update(live(cid),{phase:'finalizing',updatedAt:serverTimestamp()});
 });
 const [r,p,rounds]=await Promise.all([getDocFromServer(run(cid,id)),getPeople(cid,id),getDocsFromServer(coll(cid,'quizRuns',id,'rounds'))]);
 if(r.data()?.status==='ended')return;
 const found=new Set(rounds.docs.map(x=>x.id)), items=r.data().items.filter(x=>found.has(x.id));
 const byUid=new Map(p.map(uid=>[uid,{}]));
 for(const item of items)for(const a of await getRound(cid,id,item.id)){
  if(byUid.has(a.uid))byUid.get(a.uid)[item.id]=a;
 }
 const rows=[...byUid];for(let i=0;i<rows.length;i+=100){
  const refs=rows.slice(i,i+100).map(([uid,answers])=>[cls(cid,'histories',uid,'quiz',id),answers]);
  await runTransaction(db,async tx=>{
   const snapshots=await Promise.all(refs.map(([ref])=>tx.get(ref)));
   for(let j=0;j<refs.length;j++)if(!snapshots[j].exists()){
    const [ref,answers]=refs[j];
    tx.set(ref,{title:r.data().title,summary:summaryFor(items,answers),detailsReleased:false,version:r.data().version||1,completedAt:serverTimestamp()});
   }
  });
 }
 await runTransaction(db,async tx=>{
  const l=await tx.get(live(cid)),v=l.data();
  if(v?.runId!==id)throw Error('A sessão já mudou.');
  if(v.phase==='ended')return;
  if(v.phase!=='finalizing')throw Error('Sessão não está em conclusão.');
  tx.update(run(cid,id),{status:'ended',completedAt:serverTimestamp()});
  tx.update(live(cid),{phase:'ended',updatedAt:serverTimestamp()});
 });
}
export async function listRuns(cid){return (await getDocsFromServer(query(coll(cid,'quizRuns'),where('status','==','ended')))).docs.map(x=>({id:x.id,...x.data()}))}
export async function report(cid,r){
 const [snap,rounds]=await Promise.all([getDocFromServer(run(cid,r)),getDocsFromServer(coll(cid,'quizRuns',r,'rounds'))]);
 if(snap.data()?.status!=='ended')throw Error('O relatório exige sessão concluída.');
 const by=new Map(rounds.docs.map(x=>[x.id,x.data()]));
 return {run:snap.data(),rows:snap.data().items.filter(item=>by.has(item.id)).map(item=>({item,aggregate:by.get(item.id)}))};
}
export async function ownDetails(cid,r){
 const uid=own();
 const base=(await getDocFromServer(cls(cid,'histories',uid,'quiz',r))).data();assertActor(uid);
 if(!base?.detailsReleased||!Array.isArray(base.releasedStepIds))return [];
 const rows=await Promise.all(base.releasedStepIds.map(id=>getDocFromServer(cls(cid,'histories',uid,'quiz',r,'released',id))));
 assertActor(uid);return rows.filter(s=>s.exists()).map(s=>s.data());
}
export async function release(cid,id,classes,explicit=false){
 const {run:r,rows}=await report(cid,id);
 const selected=(await getDocFromServer(doc(bank,r.activityId))).data();
 const required=selected?.scope==='TODAS'?classes:classes.filter(c=>c.id===selected?.scope);
 const completed=await Promise.all(required.map(async c=>(await getDocsFromServer(query(coll(c.id,'quizRuns'),where('activityId','==',r.activityId)))).docs.some(x=>x.data().status==='ended')));
 if((required.length<(selected?.scope==='TODAS'?2:1)||!completed.every(Boolean))&&explicit!==true)throw Error('Nem todas as turmas concluíram esta versão. Exige decisão docente explícita.');
 const people=await getPeople(cid,id), lookup=new Map(people.map(uid=>[uid,new Map()]));
 for(const {item} of rows)for(const a of await getRound(cid,id,item.id))lookup.get(a.uid)?.set(item.id,a);
 // Details are separate self-only documents; no others' answers, even after release.
 for(const uid of people){
  const base=cls(cid,'histories',uid,'quiz',id),existing=await getDocFromServer(base);
  if(!existing.exists())continue;
  if(existing.data().detailsReleased)continue;
  for(let i=0;i<rows.length;i+=100){
   const b=writeBatch(db);for(const {item} of rows.slice(i,i+100))b.set(cls(cid,'histories',uid,'quiz',id,'released',item.id),privateDetail(item,lookup.get(uid).get(item.id)));
   await b.commit();
  }
  await updateDoc(base,{detailsReleased:true,releasedAt:serverTimestamp(),releasedBy:own(),releaseMode:explicit?'explicit':'all-classes',version:r.version||1,releasedStepIds:rows.map(x=>x.item.id)});
 }
}

export async function saveBatchDrafts(raw,onProgress=()=>{}){
 const batch=validateBatch(raw),actor=own(),profile=await api.context();
 if(!profile.admin)throw Error('Importação restrita ao docente.');
 const key=p=>canonicalBatchValue({package:p,scope:batch.scope,defaultSeconds:batch.defaultSeconds});
 const existing=await listActivities();assertActor(actor);
 const norm=normalizedActivityTitle;
 const match=(row,p)=>row.scope===batch.scope&&row.defaultSeconds===batch.defaultSeconds&&key(row.package)===key(p);
 for(const p of batch.activities){const rows=existing.filter(x=>norm(x.package?.title)===norm(p.title));if(rows.length&&!rows.some(x=>match(x,p)))throw Error('Já há outra versão com o título '+p.title+'. Revise no banco antes de importar.');}
 let added=0,unchanged=0;
 for(const p of batch.activities){
  assertActor(actor);
  if(existing.some(x=>match(x,p))){unchanged++;onProgress({added,unchanged,total:batch.activities.length});continue}
  const hash=await sha256(key(p));
  const ref=doc(bank,'eqbatch-'+hash),title=await titleRef(p.title);
  const result=await runTransaction(db,async tx=>{
   assertActor(actor);const [x,t]=await Promise.all([tx.get(ref),tx.get(title)]);assertActor(actor);
   if(t.exists()&&t.data().seriesId!==ref.id)throw Error('Título já associado a outra série.');
   if(x.exists()){if(!match(x.data(),p))throw Error('Conflito de versão.');if(!t.exists())tx.set(title,{seriesId:ref.id,createdAt:serverTimestamp()});return false}
   if(!t.exists())tx.set(title,{seriesId:ref.id,createdAt:serverTimestamp()});
   tx.set(ref,{package:p,defaultSeconds:batch.defaultSeconds,scope:batch.scope,status:'draft',seriesId:ref.id,version:1,previousVersionId:null,createdAt:serverTimestamp(),createdBy:actor,latestVersion:1});return true;
  });
  assertActor(actor);const confirmed=(await getDocFromServer(ref)).data();assertActor(actor);
  if(!confirmed||!match(confirmed,p))throw Error('Gravação não confirmada. Reimporte o lote para retomar.');
  if(result)added++;else unchanged++;onProgress({added,unchanged,total:batch.activities.length});
 }
 return {added,unchanged,total:batch.activities.length};
}

/* Narrow monitor action: no access to the private run or individual answers.
   The connected teacher controller calculates the aggregate after closure. */
export async function monitorAction(cid,old,action){
 if(!['extend','close'].includes(action))throw Error('Operação inválida.');
 const uid=own(),profile=await api.context();
 if(profile.admin||profile.config?.quizMonitorEnabled!==true||profile.config?.quizEnabled!==true||!profile.classes.some(c=>c.id===cid&&c.role==='monitor'&&c.scopes?.includes('quiz')))throw Error('Monitoria não autorizada.');
 await runTransaction(db,async tx=>{
  assertActor(uid);const snap=await tx.get(live(cid)),v=snap.data();assertActor(uid);
  if(v?.phase!=='question'||v.runId!==old.runId||v.stepId!==old.stepId||v.seconds!==old.seconds)throw Error('A etapa mudou. Atualize.');
  if(action==='extend'){if(v.seconds+30>600)throw Error('Limite de dez minutos atingido.');tx.update(live(cid),{seconds:v.seconds+30,updatedAt:serverTimestamp()});}
  else tx.update(live(cid),{phase:'closed',closeMode:'monitor',updatedAt:serverTimestamp()});
 });
 const v=(await getDocFromServer(live(cid))).data();assertActor(uid);
 if(v?.runId!==old.runId||v.stepId!==old.stepId)throw Error('A etapa mudou. Confira o painel.');
 if(action==='extend'&&v.seconds<old.seconds+30||action==='close'&&!['closed','result','finalizing','ended'].includes(v.phase))throw Error('Operação não confirmada.');
 return true;
}
