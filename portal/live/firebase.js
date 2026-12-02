// Integration pilot. No production deployment implicit.
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,doc,collection,getDocFromServer,getDocsFromServer,setDoc,updateDoc,runTransaction,writeBatch,serverTimestamp,onSnapshot,Timestamp,query,orderBy,limit} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {FIREBASE_CONFIG} from '../../apresentacoes/firebase-config.js';
import {parseRoster,rosterDiff} from './roster.mjs';
import {validateActivity,publicQuestion,aggregate,summarizeOwn} from './core.mjs';
const app=getApps().length?getApp():initializeApp(FIREBASE_CONFIG);
export const auth=getAuth(app),db=getFirestore(app);
const cls=(id,...path)=>doc(db,'portalV2Classes',id,...path);
const coll=(id,...path)=>collection(db,'portalV2Classes',id,...path);
const current=id=>cls(id,'quizLive','current');
const run=(id,r)=>cls(id,'quizRuns',r);
const member=(id,uid)=>cls(id,'members',uid);
const user=()=>{if(!auth.currentUser)throw Error('Faça login.');return auth.currentUser};
export const watchAuth=callback=>onAuthStateChanged(auth,callback);
export const login=()=>signInWithPopup(auth,new GoogleAuthProvider());
export const logout=()=>signOut(auth);
export async function context(){
 const u=user(),token=await u.getIdTokenResult(true),email=(u.email||'').toLowerCase();
 if(!u.emailVerified||token.signInProvider!=='google.com')throw Error('Use uma conta Google verificada.');
 const admin=(await getDocFromServer(doc(db,'admins',u.uid))).data()?.active===true;
 if(!admin&&!/^[^@]+@([a-z0-9-]+\.)*ufal\.br$/.test(email))throw Error('Use o e-mail institucional da UFAL.');
 const cfg=await getDocFromServer(doc(db,'portalV2Config','current'));
 if(!cfg.exists()||cfg.data().enabled!==true)throw Error('A integração ainda não foi habilitada pelo professor.');
 const ids=cfg.data().classIds;if(!Array.isArray(ids)||ids.length>30)throw Error('Configuração de turmas inválida.');
 const classes=[];
 for(const id of ids){
  if(typeof id!=='string'||!id)continue;
  if(admin){const c=await getDocFromServer(cls(id));if(c.exists())classes.push({id,...c.data(),role:'admin',scopes:[],canProject:true});continue}
  const [roleSnap,ownSnap]=await Promise.all([getDocFromServer(cls(id,'roles',u.uid)),getDocFromServer(member(id,u.uid))]);
  const grant=roleSnap.data(),own=ownSnap.data();
  if(grant?.active===true&&grant.email===email&&['monitor','projector'].includes(grant.role)){
   const scopes=Array.isArray(grant.scopes)?grant.scopes.filter(x=>['presentations','attendance','quiz'].includes(x)):[];
   if(grant.role==='projector'||scopes.length){
    const c=await getDocFromServer(cls(id));if(c.exists())classes.push({id,...c.data(),role:grant.role,scopes,canProject:grant.role==='projector'});
    continue;
   }
  }
  if(own?.email===email&&own.historicalAccess===true){
   const c=await getDocFromServer(cls(id));
   if(c.exists()&&c.data().status==='archived'){classes.push({id,...c.data(),role:'historical',scopes:[],canProject:false});continue;}
  }
  const e=await getDocFromServer(cls(id,'eligibleEmails',email));if(!e.exists()||e.data().active!==true)continue;
  const mem=await getDocFromServer(member(id,u.uid));
  if(!mem.exists()||mem.data().email!==email||e.data().uid!==u.uid){
   if(e.data().uid&&e.data().uid!==u.uid)continue;
   await runTransaction(db,async tx=>{
    const er=cls(id,'eligibleEmails',email),mr=member(id,u.uid),en=await tx.get(er),me=await tx.get(mr);
    if(!en.exists()||en.data().active!==true||(en.data().uid&&en.data().uid!==u.uid))throw Error('Matrícula não autorizada.');
    if(me.exists()&&en.data().uid===u.uid)return;
    if(me.exists())throw Error('Vínculo inconsistente; procure o professor.');
    tx.update(er,{uid:u.uid,boundAt:serverTimestamp()});
    tx.set(mr,{name:en.data().name,email,boundAt:serverTimestamp()});
   });
  }
  const confirmed=await getDocFromServer(member(id,u.uid)),c=await getDocFromServer(cls(id));
  if(c.exists()&&confirmed.exists())classes.push({id,...c.data(),role:'student',scopes:[],canProject:false,name:confirmed.data().name});
 }
 if(!admin&&!classes.length)throw Error('Nenhuma matrícula ativa encontrada. Procure a monitoria.');
 return {uid:u.uid,admin,classes,email,config:cfg.data()};
}
export function watchLive(classId,next,error){return onSnapshot(current(classId),{includeMetadataChanges:true},s=>{if(s.metadata.fromCache||s.metadata.hasPendingWrites){next(null,true);return}next(s.exists()?s.data():null,false)},error)}
export async function saveDraft(pkg,seconds=90,scope='TODAS'){
 validateActivity(pkg);if(new TextEncoder().encode(JSON.stringify(pkg)).length>400000)throw Error('Pacote excede o limite seguro.');if(!Number.isInteger(seconds)||seconds<10||seconds>600)throw Error('Tempo inválido.');
 const ref=doc(collection(db,'portalV2Activities'));await setDoc(ref,{package:pkg,defaultSeconds:seconds,scope,status:'draft',createdAt:serverTimestamp(),createdBy:user().uid});return ref.id;
}
export async function listActivities(){return (await getDocsFromServer(collection(db,'portalV2Activities'))).docs.map(x=>({id:x.id,...x.data()}))}
export async function approveDraft(id){const ref=doc(db,'portalV2Activities',id),snap=await getDocFromServer(ref);if(!snap.exists())throw Error('Rascunho inexistente.');validateActivity(snap.data().package);await updateDoc(ref,{status:'approved',approvedAt:serverTimestamp(),approvedBy:user().uid})}
export async function activate(classId,activityId){
 const ar=doc(db,'portalV2Activities',activityId),rr=doc(coll(classId,'quizRuns'));
 await runTransaction(db,async tx=>{
  const a=await tx.get(ar),l=await tx.get(current(classId));
  if(!a.exists()||a.data().status!=='approved')throw Error('A atividade precisa ser aprovada.');
  if(a.data().scope!=='TODAS'&&a.data().scope!==classId)throw Error('Atividade não destinada a esta turma.');
  if(l.exists()&&!['ended','idle'].includes(l.data().phase))throw Error('Já existe uma sessão ativa.');
  const items=validateActivity(a.data().package);
  if(new TextEncoder().encode(JSON.stringify(items)).length>400000)throw Error('Sequência excede o limite seguro.');
  tx.set(rr,{activityId,title:a.data().package.title,items,defaultSeconds:a.data().defaultSeconds,index:-1,createdAt:serverTimestamp(),status:'active'});
  tx.set(current(classId),{runId:rr.id,title:a.data().package.title,total:items.length,phase:'lobby',index:-1,updatedAt:serverTimestamp()});
 });return rr.id;
}
export async function join(classId,live){
 const ref=cls(classId,'quizRuns',live.runId,'participants',user().uid);
 const snap=await getDocFromServer(ref);if(!snap.exists())await setDoc(ref,{joinedAt:serverTimestamp()});
}
export async function ownAnswer(classId,live){
 const ref=cls(classId,'quizRuns',live.runId,'rounds',live.stepId,'answers',user().uid),s=await getDocFromServer(ref);return s.exists()?s.data():null;
}
export async function answer(classId,live,choice,confidence=''){
 const ref=cls(classId,'quizRuns',live.runId,'rounds',live.stepId,'answers',user().uid);
 await setDoc(ref,{choice,confidence,submittedAt:serverTimestamp()});
 // No success until a server read confirms persistence.
 const s=await getDocFromServer(ref);if(!s.exists())throw Error('Não foi possível confirmar a resposta.');return s.data();
}
export async function nextQuestion(classId,expectedRun){
 await runTransaction(db,async tx=>{
  const l=await tx.get(current(classId));if(!l.exists()||l.data().runId!==expectedRun||!['lobby','result'].includes(l.data().phase))throw Error('Estado alterado. Atualize.');
  const r=await tx.get(run(classId,expectedRun)),data=r.data(),i=l.data().index+1;
  if(i>=data.items.length)throw Error('Última etapa concluída. Encerre a sessão.');
  const item=data.items[i],seconds=item.seconds??data.defaultSeconds;
  tx.update(run(classId,expectedRun),{index:i});
  tx.set(current(classId),{runId:expectedRun,title:data.title,total:data.items.length,phase:'question',index:i,...publicQuestion(item),seconds,openedAt:serverTimestamp(),updatedAt:serverTimestamp()});
 });
}
export async function extend(classId,expectedRun,stepId){
 await runTransaction(db,async tx=>{const l=await tx.get(current(classId)),v=l.data();if(v?.runId!==expectedRun||v.stepId!==stepId||v.phase!=='question')throw Error('Etapa alterada.');tx.update(current(classId),{seconds:v.seconds+30,updatedAt:serverTimestamp()})});
}
export async function counts(classId,live){
 const p=await getDocsFromServer(coll(classId,'quizRuns',live.runId,'participants'));
 const a=live.stepId?await getDocsFromServer(coll(classId,'quizRuns',live.runId,'rounds',live.stepId,'answers')):null;
 return {participants:p.size,answered:a?.size||0};
}
export async function closeQuestion(classId,expectedRun,stepId){
 // Freeze submissions first, then calculate from server. Resumable after a disconnect.
 await runTransaction(db,async tx=>{const l=await tx.get(current(classId)),v=l.data();if(v?.runId!==expectedRun||v.stepId!==stepId||!['question','closed'].includes(v.phase))throw Error('Etapa alterada.');if(v.phase==='question')tx.update(current(classId),{phase:'closed',updatedAt:serverTimestamp()})});
 const [rr,p,a]=await Promise.all([getDocFromServer(run(classId,expectedRun)),getDocsFromServer(coll(classId,'quizRuns',expectedRun,'participants')),getDocsFromServer(coll(classId,'quizRuns',expectedRun,'rounds',stepId,'answers'))]);
 const item=rr.data().items.find(x=>x.id===stepId),ag=aggregate(item,a.docs.map(x=>({uid:x.id,...x.data()})),p.docs.map(x=>x.id)),{rows,...summary}=ag;
 await runTransaction(db,async tx=>{const l=await tx.get(current(classId)),v=l.data();if(v?.runId!==expectedRun||v.stepId!==stepId||v.phase!=='closed')throw Error('Etapa alterada.');tx.set(cls(classId,'quizRuns',expectedRun,'rounds',stepId),{...summary,closedAt:serverTimestamp()});tx.update(current(classId),{phase:'result',aggregate:summary,...(item.type==='hypothesis'?{}:{correct:item.correct,explanation:item.explanation}),updatedAt:serverTimestamp()})});
}
export async function finish(classId,expectedRun){
 // Only after last closed/revealed round or before first question. Never fabricate skipped answers.
 await runTransaction(db,async tx=>{const l=await tx.get(current(classId)),v=l.data();if(v?.runId!==expectedRun||!['result','lobby','finalizing'].includes(v.phase))throw Error('Encerre a questão antes de concluir.');if(v.phase!=='finalizing')tx.update(current(classId),{phase:'finalizing',updatedAt:serverTimestamp()})});
 const rr=await getDocFromServer(run(classId,expectedRun)),r=rr.data(),p=await getDocsFromServer(coll(classId,'quizRuns',expectedRun,'participants')),rounds=await getDocsFromServer(coll(classId,'quizRuns',expectedRun,'rounds'));
 const completed=r.items.filter(x=>rounds.docs.some(d=>d.id===x.id)),byUid=new Map(p.docs.map(x=>[x.id,{}]));
 for(const i of completed){const a=await getDocsFromServer(coll(classId,'quizRuns',expectedRun,'rounds',i.id,'answers'));for(const x of a.docs)if(byUid.has(x.id))byUid.get(x.id)[i.id]=x.data();}
 // Bounded batches, idempotent record IDs. If interrupted, finalizing can be retried.
 const entries=[...byUid];for(let i=0;i<entries.length;i+=200){const b=writeBatch(db);for(const [uid,answers] of entries.slice(i,i+200)){b.set(cls(classId,'histories',uid,'quiz',expectedRun),{title:r.title,summary:summarizeOwn(completed,answers),detailsReleased:false,completedAt:serverTimestamp()});}await b.commit()}
 await runTransaction(db,async tx=>{const l=await tx.get(current(classId));if(l.data()?.runId!==expectedRun||l.data().phase!=='finalizing')throw Error('Sessão alterada.');tx.update(run(classId,expectedRun),{status:'ended',completedAt:serverTimestamp()});tx.update(current(classId),{phase:'ended',updatedAt:serverTimestamp()})});
}
export async function history(classId,module){if(!['quiz','presentations','attendance'].includes(module))throw Error('Módulo inválido.');return (await getDocsFromServer(coll(classId,'histories',user().uid,module))).docs.map(x=>({id:x.id,...x.data()}))}
export async function saveLocation(classId,id,{name,latitude,longitude,accuracy,radius}){
 if(!name?.trim()||!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<0||!Number.isFinite(radius)||radius<=accuracy)throw Error('Localização ou precisão insuficiente.');
 await setDoc(cls(classId,'locations',id),{name:name.trim(),latitude,longitude,accuracy,radius,updatedAt:serverTimestamp(),updatedBy:user().uid});
}
export async function saveStudySession({id,unit,concept,rating,origin='portal-study',practicedAt}){
 const u=user();
 if(typeof id!=='string'||!id||id.includes('/')||!['review','partial','secure'].includes(rating)||!['local-legacy','portal-study'].includes(origin))throw Error('Sessão inválida.');
 if([unit,concept].some(x=>typeof x!=='string'||!x.trim()||x.length>200))throw Error('Conceito ou unidade inválidos.');
 if(practicedAt!==undefined&&(origin==='local-legacy'||!Number.isSafeInteger(practicedAt)||practicedAt<=0||practicedAt>Date.now()))throw Error('Data de prática inválida.');
 const {classes,config}=await context(),classId=config.voiceStudyEnabled===true&&classes.find(c=>c.role==='student')?.id;
 if(!classId)throw Error('Não há matrícula ativa para sincronizar este estudo.');
 const ref=doc(db,'portalV2Study',u.uid,'sessions',id);
 await runTransaction(db,async tx=>{
  const s=await tx.get(ref);
  if(s.exists()){
   const old=s.data();
   if(old.unit!==unit||old.concept!==concept||old.rating!==rating)throw Error('Registro existente não corresponde à sessão.');
   return;
  }
  tx.set(ref,{unit,concept,rating,origin,classId,createdAt:serverTimestamp(),...(practicedAt===undefined?{}:{practicedAt:Timestamp.fromMillis(practicedAt)})});
 });
 return (await getDocFromServer(ref)).exists();
}
export async function inspectRoster(classId,raw){
 const ctx=await context();
 if(!ctx.admin||!ctx.classes.some(c=>c.id===classId&&c.status!=='archived'))throw Error('Selecione uma turma vigente da qual você é docente.');
 const rows=parseRoster(raw);
 const data=await getDocsFromServer(coll(classId,'eligibleEmails'));
 const out=rosterDiff(rows,new Map(data.docs.map(x=>[x.id,x.data()])));
 return {total:rows.length,newCount:out.newRows.length,conflicts:out.conflicts.length,unchanged:out.unchanged};
}
export async function addRoster(classId,raw){
 const ctx=await context();
 if(!ctx.admin||!ctx.classes.some(c=>c.id===classId&&c.status!=='archived'))throw Error('Turma indisponível.');
 const rows=parseRoster(raw);
 if(rows.length>100)throw Error('Para gravar, divida a lista em blocos de até 100 linhas.');
 return runTransaction(db,async tx=>{
  const classRef=cls(classId),c=await tx.get(classRef);
  if(!c.exists()||c.data().status==='archived')throw Error('Turma indisponível.');
  const refs=rows.map(row=>cls(classId,'eligibleEmails',row.email));
  const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
  const result=rosterDiff(rows,new Map(snaps.filter(s=>s.exists()).map(s=>[s.id,s.data()])));
  for(const row of result.newRows)tx.set(cls(classId,'eligibleEmails',row.email),{name:row.name,active:true,uid:'',importedAt:serverTimestamp(),importedBy:ctx.uid});
  return {added:result.newRows.length,conflicts:result.conflicts.length,unchanged:result.unchanged};
 });
}
export async function publishedNotices(classId){
 return (await getDocsFromServer(query(coll(classId,'publishedNotices'),orderBy('publishedAt','desc'),limit(20)))).docs.map(x=>({id:x.id,...x.data()}));
}
export async function publishNotice(classIds,title,body){
 const ctx=await context();
 if(!ctx.admin||!Array.isArray(classIds)||!classIds.length||classIds.some(id=>!ctx.classes.some(c=>c.id===id&&c.status!=='archived')))throw Error('Selecione apenas turmas vigentes.');
 title=title.trim();body=body.trim();if(!title||title.length>160||!body||body.length>6000)throw Error('Aviso incompleto ou acima do limite.');
 const b=writeBatch(db);
 for(const id of new Set(classIds))b.set(doc(coll(id,'publishedNotices')),{title,body,publishedAt:serverTimestamp()});
 await b.commit();
}
export async function ownStudy(){return (await getDocsFromServer(collection(db,'portalV2Study',user().uid,'sessions'))).docs.map(x=>({id:x.id,...x.data()}))}
export async function requestAttendanceReview(classId,windowId,reason){
 await setDoc(cls(classId,'attendanceSchedule',windowId,'reviewRequests',user().uid),{reason:reason.trim(),createdAt:serverTimestamp()});
}
