// Integration pilot. No production deployment implicit.
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,doc,collection,getDocFromServer,getDocsFromServer,setDoc,updateDoc,runTransaction,writeBatch,serverTimestamp,onSnapshot,Timestamp,query,orderBy,limit} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {FIREBASE_CONFIG} from '../../apresentacoes/firebase-config.js';
import {parseRoster,previewRoster,normalizeEmail,classifyRosterRow,ROSTER_PREVIEW_ROWS,commitRosterChunks} from './roster.mjs';
import {isVoicePilotPath} from './voice-study.mjs';
import {validateActivity,publicQuestion,aggregate,summarizeOwn} from './core.mjs';
const app=getApps().length?getApp():initializeApp(FIREBASE_CONFIG);
export const auth=getAuth(app),db=getFirestore(app);
const cls=(id,...path)=>doc(db,'portalV2Classes',id,...path);
const coll=(id,...path)=>collection(db,'portalV2Classes',id,...path);
const current=id=>cls(id,'quizLive','current');
const run=(id,r)=>cls(id,'quizRuns',r);
const member=(id,uid)=>cls(id,'members',uid);
const rosterIndex=(term,email)=>doc(db,'portalV2Offers',term,'emailAssignments',email);
const validKey=s=>typeof s==='string'&&s.length>0&&s.length<=120&&!s.includes('/')&&s!=='.'&&s!=='..';
const activeClass=c=>c&&(!c.status||c.status==='active');
const noAccess=()=>Object.assign(Error('Esta conta não tem acesso ao portal. Troque de conta ou consulte o professor.'),{code:'portal/not-allowed'});
const user=()=>{if(!auth.currentUser)throw Error('Faça login.');return auth.currentUser};
export const watchAuth=callback=>onAuthStateChanged(auth,callback);
export const login=()=>{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});return signInWithPopup(auth,provider)};
export const logout=()=>signOut(auth);
export function resolvedMemberName(rosterName,googleName){
 if(typeof rosterName==='string'&&rosterName.length)return rosterName;
 if(typeof googleName==='string'&&googleName.length>0&&googleName.length<=120)return googleName;
 return 'Estudante';
}
export async function context(options={}){
 const u=user(), assertActor=()=>{if(auth.currentUser?.uid!==u.uid)throw Error('A sessão mudou.');};
 const stage=name=>{assertActor();try{if(typeof options?.onStage==='function')options.onStage(name)}catch(_){/* progress is not authorization */}};
 stage('token');const token=await u.getIdTokenResult(true), email=normalizeEmail(token.claims.email);assertActor();
 if(!email||u.emailVerified!==true||token.claims.email_verified!==true||token.signInProvider!=='google.com')throw Error('Use uma conta Google verificada.');
 stage('config');const [adminSnap,cfg]=await Promise.all([getDocFromServer(doc(db,'admins',u.uid)),getDocFromServer(doc(db,'portalV2Config','current'))]);
 assertActor();const admin=adminSnap.data()?.active===true;
 const pilotPath=typeof location!=='undefined'&&location.pathname.includes('/_piloto-tl1/');
 const config=cfg.data(),ids=config?.classIds,term=config?.activeTerm;
 const faculty=admin&&!pilotPath&&config?.facultyWorkspaceEnabled===true&&config?.pilotOnly===false;
 if(!cfg.exists()||(!faculty&&config.enabled!==true))throw Error('O acesso ao portal ainda não está disponível.');
 if(pilotPath&&config.pilotOnly!==true)throw Error('Este endereço só funciona durante o piloto.');
 if(config.pilotOnly===true&&!admin&&(
    !validKey(term)||!/^piloto-[a-z0-9-]+$/.test(term)||!Array.isArray(ids)||ids.length!==2
    ||ids.some(id=>typeof id!=='string'||!/^piloto-[a-z0-9-]+$/.test(id))
    ||(config.pilotUntil?.toMillis?.()??0)<=Date.now()))throw noAccess();
 if(!Array.isArray(ids)||ids.length>30||ids.some(id=>!validKey(id))||new Set(ids).size!==ids.length)throw Error('Configuração de turmas inválida.');
 const classes=[];
 if(admin){
  stage('classes');for(const id of ids){const c=await getDocFromServer(cls(id));if(c.exists())classes.push({id,...c.data(),role:'admin',scopes:[],canProject:true})}
  stage('ready');return {uid:u.uid,admin,classes,email,config,mainClassId:classes.find(c=>c.status!=='archived')?.id??classes[0]?.id??null,activeClassId:null,isStudent:false};
 }
 stage('assignment');const assignment=validKey(term)?(await getDocFromServer(rosterIndex(term,email))).data():null;
 const activeClassId=assignment?.active===true&&ids.includes(assignment.classId)?assignment.classId:null;
 stage('roles');const inbox=await Promise.all(ids.map(async id=>{
  const [grant,own]=await Promise.all([getDocFromServer(cls(id,'roles',u.uid)),getDocFromServer(member(id,u.uid))]);
  return {id,grant:grant.data(),own:own.data()};
 }));
 let student=null;
 for(const {id,grant,own} of inbox){
  assertActor();
  if(grant?.active===true&&grant.email===email&&['monitor','projector'].includes(grant.role)){
   const scopes=Array.isArray(grant.scopes)?grant.scopes.filter(x=>['presentations','attendance','quiz'].includes(x)):[];
   if(grant.role==='projector'||scopes.length){
    stage('classes');const c=await getDocFromServer(cls(id));if(c.exists())classes.push({id,...c.data(),role:grant.role,scopes,canProject:grant.role==='projector'});
    continue;
   }
  }
  if(id===activeClassId){
   const er=cls(id,'eligibleEmails',email),mr=member(id,u.uid),key=rosterIndex(term,email);
   stage('binding');await runTransaction(db,async tx=>{
    assertActor();const [i,en,me]=await Promise.all([tx.get(key),tx.get(er),tx.get(mr)]);assertActor();
    if(i.data()?.active!==true||i.data().classId!==id||en.data()?.active!==true||(en.data().uid&&en.data().uid!==u.uid))throw noAccess();
    if(me.exists()&&(me.data().email!==email||en.data().uid!==u.uid))throw noAccess();
    if(!me.exists()){
     tx.update(er,{uid:u.uid,boundAt:serverTimestamp()});
     tx.set(mr,{name:resolvedMemberName(en.data().name,token.claims.name),email,boundAt:serverTimestamp()});
    }else if(!me.data().name){tx.update(mr,{name:resolvedMemberName(en.data().name,token.claims.name)});}
   });
   stage('confirmation');const [confirmed,c,en]=await Promise.all([getDocFromServer(mr),getDocFromServer(cls(id)),getDocFromServer(er)]);
   assertActor();if(!c.exists()||c.data().term!==term||!activeClass(c.data())||confirmed.data()?.email!==email||en.data()?.uid!==u.uid||en.data()?.active!==true)throw noAccess();
   const names=[en.data().name,confirmed.data().name,u.displayName];
   const name=names.find(x=>typeof x==='string'&&x.trim())?.trim().slice(0,120)||'';
   student={id,...c.data(),role:'student',scopes:[],canProject:false,name};
   continue;
  }
  if(own?.email===email&&own.historicalAccess===true){
   stage('classes');const c=await getDocFromServer(cls(id));
   if(c.exists()&&c.data().status==='archived')classes.push({id,...c.data(),role:'historical',scopes:[],canProject:false});
  }
 }
 if(student)classes.unshift(student);
 if(!classes.length)throw noAccess();
 stage('ready');return {uid:u.uid,admin,classes,email,config,activeClassId:student?.id??null,mainClassId:student?.id??classes.find(c=>['monitor','projector'].includes(c.role))?.id??classes[0]?.id??null,isStudent:Boolean(student)};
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
const studyPilotRoute=()=>typeof location!=='undefined'&&isVoicePilotPath(location.pathname);
function studySessions(u,ctx,pilot){
 if(pilot){
  const c=ctx?.config;
  const classId=ctx?.classes.find(x=>x.role==='student'&&x.id===ctx.activeClassId)?.id;
  if(c?.pilotOnly!==true||c.voiceStudyEnabled!==true||!classId||
    !/^piloto-[a-z0-9-]+$/.test(classId)||(c.pilotUntil?.toMillis?.()??0)<=Date.now())
   throw Error('Histórico do piloto indisponível.');
  return coll(classId,'pilotStudy',u.uid,'sessions');
 }
 if(ctx?.config.pilotOnly===true)throw Error('A sincronização do piloto não usa o histórico normal.');
 return collection(db,'portalV2Study',u.uid,'sessions');
}
export async function saveStudySession({id,unit,concept,rating,origin='portal-study',practicedAt}){
 const u=user();
 if(typeof id!=='string'||!id||id.includes('/')||!['review','partial','secure'].includes(rating)||!['local-legacy','portal-study'].includes(origin))throw Error('Sessão inválida.');
 if([unit,concept].some(x=>typeof x!=='string'||!x.trim()||x.length>200))throw Error('Conceito ou unidade inválidos.');
 if(practicedAt!==undefined&&(origin==='local-legacy'||!Number.isSafeInteger(practicedAt)||practicedAt<=0||practicedAt>Date.now()))throw Error('Data de prática inválida.');
 const pilot=studyPilotRoute(),ctx=await context();
 if(user().uid!==u.uid)throw Error('A sessão mudou.');
 const classId=ctx.config.voiceStudyEnabled===true&&ctx.classes.find(c=>c.role==='student'&&c.id===ctx.activeClassId)?.id;
 if(!classId||(!pilot&&/^piloto-/.test(classId)))throw Error('Não há matrícula ativa para sincronizar este estudo.');
 const ref=doc(studySessions(u,ctx,pilot),id);
 await runTransaction(db,async tx=>{
  const s=await tx.get(ref);
  if(s.exists()){
   const old=s.data();
   if(old.unit!==unit||old.concept!==concept||old.rating!==rating)throw Error('Registro existente não corresponde à sessão.');
   return;
  }
  tx.set(ref,{unit,concept,rating,origin,classId,createdAt:serverTimestamp(),...(practicedAt===undefined?{}:{practicedAt:Timestamp.fromMillis(practicedAt)})});
 });
 const saved=await getDocFromServer(ref);
 if(user().uid!==u.uid)throw Error('A sessão mudou.');
 return saved.exists();
}
async function rosterClassContext(classId,writable=false){
 const ctx=await context(), selected=ctx.classes.find(c=>c.id===classId);
 if(!ctx.admin||!selected||!validKey(selected.term))throw Error('Selecione uma oferta e turma válidas.');
 if(writable&&(!activeClass(selected)||ctx.config.activeTerm!==selected.term))throw Error('Selecione uma turma ativa da oferta vigente.');
 return {ctx,selected,peers:ctx.classes.filter(c=>c.term===selected.term&&activeClass(c)).map(c=>c.id)};
}
async function lockedPeers(tx,ctx,term){
 const snaps=await Promise.all(ctx.config.classIds.map(id=>tx.get(cls(id))));
 return snaps.filter(s=>s.exists()&&activeClass(s.data())&&s.data().term===term).map(s=>s.id);
}
async function rosterRowState(read,term,peers,classId,row){
 const [index,...snaps]=await Promise.all([read(rosterIndex(term,row.email)),...peers.map(id=>read(cls(id,'eligibleEmails',row.email)))]);
 return {index:index.data(),docs:new Map(snaps.map((s,i)=>[peers[i],s.data()]))};
}
async function getRosterChanges(read,term,peers,classId,rows){
 const results=await Promise.all(rows.map(async row=>{
  const {index,docs}=await rosterRowState(read,term,peers,classId,row);
  return {row,...classifyRosterRow(row,classId,index,docs)};
 }));
 return results;
}
async function scanRosterRows(term,peers,classId,rows,uid){
 // Bound concurrent requests when whole lists are pasted. Class checks still run
 // for every email, using server reads; mutating transactions repeat the checks.
 const results=[];
 for(let i=0;i<rows.length;i+=ROSTER_PREVIEW_ROWS){
  if(auth.currentUser?.uid!==uid)throw Error('A conta mudou. Entre novamente para conferir a lista.');
  results.push(...await getRosterChanges(getDocFromServer,term,peers,classId,rows.slice(i,i+ROSTER_PREVIEW_ROWS)));
 }
 if(auth.currentUser?.uid!==uid)throw Error('A conta mudou. Entre novamente para conferir a lista.');
 return results;
}
export async function inspectRoster(classId,raw){
 const {ctx,selected,peers}=await rosterClassContext(classId,true),parsed=previewRoster(raw);
 const results=parsed.invalid.length||parsed.conflicts.length?[]:await scanRosterRows(selected.term,peers,classId,parsed.rows,ctx.uid);
 return {total:parsed.total,newCount:results.filter(r=>r.state==='add').length,indexCount:results.filter(r=>r.state==='index').length,unchanged:results.filter(r=>r.state==='same').length,invalid:parsed.invalid,duplicates:parsed.duplicates,conflicts:[...parsed.conflicts,...results.filter(r=>r.state==='conflict').map(r=>({line:r.row.line,reason:r.reason,classIds:r.classIds??[]}))]};
}
function auditRef(term){return doc(collection(db,'portalV2Offers',term,'rosterAudit'))}
function audit(tx,term,by,email,action,from,to){
 tx.set(auditRef(term),{by,email,action,from:from??null,to:to??null,at:serverTimestamp()});
}
export async function addRoster(classId,raw,onProgress){
 const {ctx,selected,peers}=await rosterClassContext(classId,true),rows=parseRoster(raw);
 const term=selected.term;
 const preflight=await scanRosterRows(term,peers,classId,rows,ctx.uid);
 if(preflight.some(r=>r.state==='conflict'))throw Error('A lista mudou ou contém conflito. Nada foi gravado; confira novamente.');
 return commitRosterChunks(rows,chunk=>runTransaction(db,async tx=>{
  if(auth.currentUser?.uid!==ctx.uid)throw Error('A conta mudou. Entre novamente para conferir a lista.');
  const [actual,cfg]=await Promise.all([tx.get(cls(classId)),tx.get(doc(db,'portalV2Config','current'))]);
  if(!actual.exists()||!activeClass(actual.data())||actual.data().term!==term||cfg.data()?.activeTerm!==term)throw Error('Turma indisponível.');
  if(JSON.stringify(cfg.data().classIds)!==JSON.stringify(ctx.config.classIds))throw Error('Turmas alteradas; confira a lista novamente.');
  const ids=await lockedPeers(tx,ctx,term);
  const results=await getRosterChanges(ref=>tx.get(ref),term,ids,classId,chunk);
  if(results.some(r=>r.state==='conflict'))throw Error('A lista mudou ou contém conflito. Este lote não foi gravado; confira novamente.');
  for(const {row,state} of results){
   if(state==='same')continue;
   const ref=cls(classId,'eligibleEmails',row.email);
   if(state==='add')tx.set(ref,{name:row.name,registration:row.registration,active:true,uid:'',importedAt:serverTimestamp(),importedBy:ctx.uid});
   tx.set(rosterIndex(term,row.email),{classId,active:true,updatedAt:serverTimestamp(),updatedBy:ctx.uid});
   audit(tx,term,ctx.uid,row.email,state==='index'?'index':'add',null,classId);
  }
  if(results.some(r=>r.state!=='same'))tx.update(cls(classId),{rosterRevision:(actual.data().rosterRevision??0)+1});
  return {added:results.filter(r=>r.state==='add').length,indexed:results.filter(r=>r.state==='index').length,unchanged:results.filter(r=>r.state==='same').length};
 }),onProgress);
}
export async function listRoster(classId){
 const {ctx,selected,peers}=await rosterClassContext(classId);
 const snapshot=await getDocsFromServer(coll(classId,'eligibleEmails'));
 const records=snapshot.docs.map(s=>{
  const x=s.data();return {email:s.id,name:x.name??'',registration:x.registration??'',active:x.active===true};
 });
 if(activeClass(selected)&&selected.term===ctx.config.activeTerm){
  const active=records.filter(x=>x.active);
  const results=await scanRosterRows(selected.term,peers,classId,active,ctx.uid);
  for(const x of results){
   x.row.issue=x.reason??(x.state==='index'?'Falta índice de acesso. Confira este mesmo e-mail no cadastro para regularizar.':'');
   x.row.conflictingClasses=x.classIds??[];
  }
 }
 records.sort((a,b)=>a.email.localeCompare(b.email,'pt-BR'));
 return records;
}
export async function manageRoster(classId,email,change){
 const {ctx,selected,peers}=await rosterClassContext(classId,true),term=selected.term;
 const exact=normalizeEmail(email);if(!exact||!['edit','revoke','transfer','reactivate'].includes(change?.action))throw Error('Operação de cadastro inválida.');
 const {action}=change,to=action==='transfer'?change.to:classId;
 if(!peers.includes(to)||(action==='transfer'&&to===classId))throw Error('A transferência exige outra turma ativa da mesma oferta.');
 let editing;
 if(action==='edit')editing=parseRoster(JSON.stringify([{email:exact,name:change.name,registration:change.registration}]))[0];
 await runTransaction(db,async tx=>{
  const refs={index:rosterIndex(term,exact),source:cls(classId,'eligibleEmails',exact),target:cls(to,'eligibleEmails',exact)};
  const [cfg,sourceClass,targetClass]=await Promise.all([tx.get(doc(db,'portalV2Config','current')),tx.get(cls(classId)),tx.get(cls(to))]);
  if(cfg.data()?.activeTerm!==term||!sourceClass.exists()||!targetClass.exists()||!activeClass(sourceClass.data())||!activeClass(targetClass.data())||sourceClass.data().term!==term||targetClass.data().term!==term||JSON.stringify(cfg.data().classIds)!==JSON.stringify(ctx.config.classIds))throw Error('Ofertas ou turmas alteradas; confira novamente.');
  const ids=await lockedPeers(tx,ctx,term);
  const {index,docs}=await rosterRowState(ref=>tx.get(ref),term,ids,classId,{email:exact});
  const source=docs.get(classId),target=docs.get(to);
  if(!source)throw Error('Endereço não consta desta turma.');
  const other=[...docs].filter(([id,value])=>id!==classId&&value?.active===true);
  if(action==='edit'){
   if((source.name??'')===editing.name&&(source.registration??'')===editing.registration)return;
   tx.update(refs.source,{name:editing.name,registration:editing.registration,editedAt:serverTimestamp(),editedBy:ctx.uid});
   audit(tx,term,ctx.uid,exact,'edit',classId,classId);return;
  }
  if(action==='revoke'){
   if(source.active!==true)return;
   tx.update(refs.source,{active:false,revokedAt:serverTimestamp(),revokedBy:ctx.uid});
   if(!index||index.classId===classId)tx.set(refs.index,{classId,active:false,updatedAt:serverTimestamp(),updatedBy:ctx.uid});
   audit(tx,term,ctx.uid,exact,'revoke',classId,null);tx.update(cls(classId),{rosterRevision:(sourceClass.data().rosterRevision??0)+1});return;
  }
  if(other.length||(index?.active===true&&index.classId!==classId))throw Error('Endereço vinculado a outra turma. Revise o conflito antes de prosseguir.');
  if(action==='reactivate'){
   if(source.active===true&&index?.active===true)return;
   tx.update(refs.source,{active:true,reinstatedAt:serverTimestamp(),reinstatedBy:ctx.uid});
   tx.set(refs.index,{classId,active:true,updatedAt:serverTimestamp(),updatedBy:ctx.uid});
   audit(tx,term,ctx.uid,exact,'reactivate',null,classId);tx.update(cls(classId),{rosterRevision:(sourceClass.data().rosterRevision??0)+1});return;
  }
  if(source.active!==true||target?.active===true)throw Error('Não há uma origem ativa inequívoca.');
  const uid=source.uid??'';
  if(uid&&!validKey(uid))throw Error('Identidade de origem inconsistente. Verifique os registros sem os apagar.');
  if(target?.uid&&target.uid!==uid)throw Error('A turma de destino possui outro UID anterior. Verifique antes de transferir.');
  if(target&&['name','registration'].some(key=>source[key]&&target[key]&&source[key]!==target[key]))throw Error('Metadados anteriores diferentes no destino. Revise o cadastro antes da transferência.');
  if(uid){
   const origin=(await tx.get(member(classId,uid))).data(), dest=await tx.get(member(to,uid));
   if(origin?.email!==exact||(dest.exists()&&dest.data().email!==exact))throw Error('A titularidade anterior precisa ser confirmada antes da transferência.');
   if(!dest.exists())tx.set(member(to,uid),{email:exact,name:source.name??'',boundAt:serverTimestamp(),transferredFrom:classId});
  }
  tx.update(refs.source,{active:false,transferredTo:to,transferredAt:serverTimestamp(),transferredBy:ctx.uid});
  tx.set(refs.target,{name:source.name||target?.name||'',registration:source.registration||target?.registration||'',active:true,uid,transferredFrom:classId,transferredAt:serverTimestamp(),transferredBy:ctx.uid},{merge:true});
  tx.set(refs.index,{classId:to,active:true,updatedAt:serverTimestamp(),updatedBy:ctx.uid});
  audit(tx,term,ctx.uid,exact,'transfer',classId,to);
  tx.update(cls(classId),{rosterRevision:(sourceClass.data().rosterRevision??0)+1});tx.update(cls(to),{rosterRevision:(targetClass.data().rosterRevision??0)+1});
 });
 return true;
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
export async function ownStudy(){
 const u=user(),pilot=studyPilotRoute(),ctx=pilot?await context():null;
 if(user().uid!==u.uid)throw Error('A sessão mudou.');
 const rows=await getDocsFromServer(studySessions(u,ctx,pilot));
 if(user().uid!==u.uid)throw Error('A sessão mudou.');
 return rows.docs.map(x=>({id:x.id,...x.data()}));
}
export async function requestAttendanceReview(classId,windowId,reason){
 await setDoc(cls(classId,'attendanceSchedule',windowId,'reviewRequests',user().uid),{reason:reason.trim(),createdAt:serverTimestamp()});
}

export async function saveFacultySetup(input){
 const u=user(),actor=await getDocFromServer(doc(db,'admins',u.uid));
 if(auth.currentUser?.uid!==u.uid||actor.data()?.active!==true)throw noAccess();
 const ref=doc(db,'portalV2Config','current');
 const flags=['courseLessonsEnabled','presentationsEnabled','quizEnabled','voiceStudyEnabled','attendanceCandidate'];
 const term=String(input.term??'').trim(), label=String(input.label??'').trim(), id=String(input.id??'').trim();
 if(term&&!/^20\d{2}\.[12]$/.test(term))throw Error('Use a oferta no formato AAAA.1 ou AAAA.2.');
 if((id||label)&&(!term||!/^20\d{2}\.[12]-[a-z0-9-]{1,45}$/.test(id)||!id.startsWith(term+'-')||!label||label.length>80))throw Error('Informe o nome da turma e um identificador como '+(term||'AAAA.1')+'-a.');
 return runTransaction(db,async tx=>{
  const c=await tx.get(ref), data=c.data();
  if(auth.currentUser?.uid!==u.uid||data?.pilotOnly!==false||data?.facultyWorkspaceEnabled!==true||data?.enabled!==false)throw Error('A configuração mudou; confira o estado do portal antes de salvar.');
  if(data.activeTerm!==input.expectedTerm)throw Error('A oferta mudou; recarregue para conferir.');
  const ids=data.classIds;
  if(!Array.isArray(ids)||ids.length>30||ids.some(x=>!validKey(x)||x.startsWith('piloto-')))throw Error('Lista de turmas indisponível.');
  const next={};
  if(input.action==='term'){if(!term)throw Error('Informe o identificador oficial da oferta.');next.activeTerm=term;}
  else if(input.action==='class'){
   if(term!==data.activeTerm||!id||!label||ids.length>=30)throw Error('Ative a oferta correspondente antes de incluir uma turma.');
   const target=cls(id), prev=await tx.get(target);
   if(prev.exists()||ids.includes(id))throw Error('A turma já existe; nenhum registro foi sobrescrito.');
   if(auth.currentUser?.uid!==u.uid)throw noAccess();
   tx.set(target,{label,term,status:'active',courseLinks:[]});next.classIds=[...ids,id];
  }else if(input.action==='archive'){
   if(!ids.includes(id))throw Error('Selecione uma turma vinculada ao portal.');
   const target=cls(id), prev=await tx.get(target);
   if(!prev.exists()||prev.data().term!==term||prev.data().status==='archived')throw Error('A turma mudou; recarregue para conferir.');
   if(auth.currentUser?.uid!==u.uid)throw noAccess();
   tx.update(target,{status:'archived'});
  }else if(input.action==='modules'){
   for(const f of flags)next[f]=input.flags?.[f]===true;
  }else throw Error('Operação inválida.');
  if(Object.keys(next).length)tx.update(ref,next);
 });
}
