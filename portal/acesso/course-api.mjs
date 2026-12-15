import {doc,collection,getDocFromServer,getDocsFromServer,query,limit,runTransaction,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {auth,db,context} from '../live/firebase.js';
import {validTerm,courseTermAllowed,courseClassAllowed,normalizeDraft,publicLesson,selectTargets,chronologically} from './course-core.mjs';
const c=(id,...tail)=>doc(db,'portalV2Classes',id,...tail);
const drafts=(term)=>collection(db,'portalV2CourseOffers',term,'drafts');
const draftRef=(term,scope,lessonId)=>doc(drafts(term),scope+':'+lessonId);
const assertSession=profile=>{
 if(!profile?.uid||auth.currentUser?.uid!==profile.uid)throw Error('A sessão mudou. Entre novamente.');
};
async function freshAdmin(profile){
 assertSession(profile);
 const fresh=await context();
 assertSession(profile);
 if(!fresh.admin||fresh.config?.courseLessonsEnabled!==true)throw Error('Editor de aulas indisponível.');
 return fresh;
}
export async function listCourseLessons(profile,cls){
 assertSession(profile);
 if(profile.config?.courseLessonsEnabled!==true||!courseClassAllowed(profile.config,cls)||!['admin','historical','student'].includes(cls.role)||
 !profile.classes.some(x=>x.id===cls.id&&x.role===cls.role))throw Error('Acesso ao curso indisponível.');
 const snap=await getDocsFromServer(query(collection(db,'portalV2Classes',cls.id,'courseLessons'),limit(451)));
 assertSession(profile);
 if(snap.size>450)throw Error('Há mais aulas do que esta vista pode carregar.');
 return chronologically(snap.docs.map(d=>d.data()));
}
export async function listCourseDrafts(profile,term){
 if(!validTerm(term))throw Error('Oferta inválida.');
 const fresh=await freshAdmin(profile);
 if(!courseTermAllowed(fresh.config,term)||!fresh.classes.some(x=>x.term===term&&courseClassAllowed(fresh.config,x)))throw Error('Oferta indisponível.');
 const snap=await getDocsFromServer(query(drafts(term),limit(451)));
 assertSession(profile);
 if(snap.size>450)throw Error('Há mais rascunhos do que esta vista pode carregar.');
 return chronologically(snap.docs.map(d=>d.data()));
}
export async function findCourseDraftForImport(profile,input){
 const d=normalizeDraft(input),fresh=await freshAdmin(profile);
 if(!courseTermAllowed(fresh.config,d.term)||!fresh.classes.some(x=>x.term===d.term&&courseClassAllowed(fresh.config,x)&&(x.status??'active')==='active'))
  throw Error('Oferta sem turma ativa.');
 if(d.scope!=='TODAS')selectTargets(fresh,d,[d.scope]);
 const snap=await getDocFromServer(draftRef(d.term,d.scope,d.lessonId));
 assertSession(profile);
 return snap.exists()?snap.data():null;
}
export async function saveCourseDraft(profile,input,expected=0){
 const d=normalizeDraft(input),fresh=await freshAdmin(profile);
 if(!courseTermAllowed(fresh.config,d.term)||!fresh.classes.some(x=>x.term===d.term&&courseClassAllowed(fresh.config,x)&&(x.status??'active')==='active'))throw Error('Oferta sem turma ativa.');
 if(d.scope!=='TODAS')selectTargets(fresh,d,[d.scope]);
 const ref=draftRef(d.term,d.scope,d.lessonId);
 const revision=await runTransaction(db,async tx=>{
  assertSession(profile);
  const current=await tx.get(ref),rev=current.data()?.revision??0;
  if(rev!==expected)throw Error('Rascunho alterado em outro dispositivo. Reabra o registro antes de salvar.');
  const data={...d,revision:rev+1,updatedAt:serverTimestamp(),updatedBy:profile.uid};
  tx.set(ref,data);
  tx.set(doc(ref,'versions',String(rev+1)),data);
  return rev+1;
 });
 const saved=await getDocFromServer(ref);
 assertSession(profile);
 if(saved.data()?.revision!==revision)throw Error('A cópia atual foi alterada depois da gravação. Reabra o registro.');
 return saved.data();
}
export async function publishCourseDraft(profile,{draft,targetIds,aclConfirmed,verified=false}){
 const fresh=await freshAdmin(profile),ids=selectTargets(fresh,draft,targetIds);
 const automatic=!!draft.pdfId&&fresh.config.courseVerifyEnabled===true;
 if(draft.pdfId&&(automatic?verified!==true:fresh.config.courseManualAclAllowed!==true||verified===true))throw Error('A publicação de PDF exige verificação do serviço ou autorização explícita para conferência manual.');
 const allowed=publicLesson(draft,automatic||aclConfirmed);
 const proposed={...allowed,availableAt:Timestamp.fromMillis(allowed.availableAt)};
 const ref=draftRef(draft.term,draft.scope,draft.lessonId);
 const destinations=ids.map(id=>c(id,'courseLessons',draft.lessonId));
 const result=await runTransaction(db,async tx=>{
  assertSession(profile);
  const [stored,...current]=await Promise.all([tx.get(ref),...destinations.map(d=>tx.get(d))]);
  if(!stored.exists()||stored.data().revision!==draft.revision||
   JSON.stringify(normalizeDraft(stored.data()))!==JSON.stringify(normalizeDraft(draft)))
    throw Error('Salve e reabra o rascunho antes de publicar.');
  if(automatic){
   const pending=ids.filter((id,i)=>!(draft.scope==='TODAS'&&current[i].data()?.sourceScope===id)&&!(current[i].data()?.sourceScope===draft.scope&&current[i].data()?.draftRevision===draft.revision));
   if(pending.length){
    const [journal,...classDocs]=await Promise.all([tx.get(doc(db,'portalV2Offers',draft.term,'fileAcl',draft.pdfId)),...pending.map(id=>tx.get(c(id)))]);
    assertSession(profile);const receipt=journal.data(),stamp=receipt?.publicationVerifiedAt?.toMillis?.();
    if(receipt?.fileId!==draft.pdfId||receipt.term!==draft.term||receipt.binding?.kind!=='slides'||receipt.publication?.lessonId!==draft.lessonId||receipt.publication?.scope!==draft.scope||receipt.publication?.draftRevision!==draft.revision||!Number.isFinite(stamp)||Date.now()>=stamp+600000||
      pending.some((id,i)=>!receipt.binding.classes?.includes(id)||classDocs[i].data()?.term!==draft.term||(classDocs[i].data()?.status??'active')!=='active'||receipt.publication.rosterRevisions?.[id] !== (classDocs[i].data()?.rosterRevision??0)))throw Error('Recibo de verificação ausente, vencido ou desatualizado. Confira as permissões novamente.');
   }
  }
  assertSession(profile);
  const written=[];
  current.forEach((snap,i)=>{
   const prior=snap.data();
   if(draft.scope==='TODAS'&&prior?.sourceScope===ids[i])return;
   if(prior?.sourceScope===proposed.sourceScope&&prior?.draftRevision===draft.revision)return;
   const rev=(prior?.revision??0)+1;
   const row={...proposed,revision:rev,draftRevision:draft.revision,publishedAt:serverTimestamp()};
   tx.set(destinations[i],row);
   tx.set(doc(destinations[i],'versions',String(rev)),row);
   written.push({id:ids[i],revision:rev});
  });
  return written;
 });
 const checked=await Promise.all(result.map(x=>getDocFromServer(c(x.id,'courseLessons',draft.lessonId))));
 assertSession(profile);
 if(checked.some((snap,i)=>snap.data()?.revision!==result[i].revision))throw Error('A confirmação divergiu. Confira as turmas antes de repetir.');
 return {published:result.map(x=>x.id),preserved:ids.filter(id=>!result.some(x=>x.id===id))};
}
