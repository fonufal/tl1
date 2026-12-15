import {auth,db,context as sharedContext,watchAuth,login,logout} from '../live/firebase.js';
import {collection,doc,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,Timestamp}
  from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {schedule,windowId,administrative,attendanceRoster,effectiveHistory} from './core.mjs';

export {watchAuth,login,logout};
export async function context() {
  if (!auth.currentUser) throw Error('Faça login.');
  const configuration=await getDocFromServer(doc(db,'portalV2Config','current'));
  if(configuration.data()?.attendanceCandidate!==true) throw Error('Homologação de frequência não habilitada.');
  return sharedContext();
}
function cl(classId,...path) { return ['portalV2Classes', classId,...path]; }
function ref(classId,...path) { return doc(db,...cl(classId,...path)); }
function col(classId,...path) { return collection(db,...cl(classId,...path)); }
const list=async c=>(await getDocsFromServer(c)).docs.map(d=>({id:d.id,...d.data()}));
async function gate(classId,needsAdmin=false) {
  const self=await context();
  if(!self.classes.some(c=>c.id===classId)||(needsAdmin&&!self.admin)) throw Error('Acesso não autorizado para esta turma.');
  return self;
}

export async function loadOwn(classId) {
  const self=await gate(classId);
  const rows=await list(col(classId,'histories',self.uid,'attendance'));
  const windows=await Promise.all(rows.map(async r=>{const d=await getDocFromServer(ref(classId,'attendanceSchedule',r.id));return d.exists()?{id:d.id,...d.data()}:null}));
  if(auth.currentUser?.uid!==self.uid)throw Error('A sessão mudou.');
  return effectiveHistory(rows,windows);
}

export async function loadOffice(classId) {
  const self=await gate(classId,true),term=self.classes.find(c=>c.id===classId)?.term;
  if(!term)throw Error('Oferta indisponível.');
  const [windows,locations,members,enrollments,assignments]=await Promise.all([
    list(col(classId,'attendanceSchedule')),list(col(classId,'locations')),list(col(classId,'members')),
    list(col(classId,'eligibleEmails')),list(collection(db,'portalV2Offers',term,'emailAssignments'))
  ]);
  if(auth.currentUser?.uid!==self.uid)throw Error('A sessão mudou.');
  return {windows,locations,members:attendanceRoster(members,enrollments,assignments,classId)};
}

export async function storeWindow(classId,input) {
  const self=await gate(classId,true);
  const {id,...data}=schedule(input);
  const w=ref(classId,'attendanceSchedule',id),location=ref(classId,'locations',data.locationId);
  return runTransaction(db,async tx=>{
    const [old,place]=await Promise.all([tx.get(w),tx.get(location)]);
    if(!place.exists()) throw Error('O local selecionado não existe.');
    const d=old.data();
    tx.set(w,{...data,opensAt:Timestamp.fromMillis(data.opensAt),closesAt:Timestamp.fromMillis(data.closesAt),
      version:(d?.version??0)+1,updatedBy:self.uid,updatedAt:serverTimestamp()});
    return id;
  });
}

export async function storeLocation(classId,id,{name,latitude,longitude,accuracy,radius}) {
  const self=await gate(classId,true);
  name=String(name??'').trim();
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(id)||!name||name.length>100||![latitude,longitude,accuracy,radius].every(Number.isFinite)
    ||Math.abs(latitude)>90||Math.abs(longitude)>180||accuracy<0||!(radius>=1&&radius<=500)) throw Error('Confira as informações do local.');
  const place=ref(classId,'locations',id);
  await runTransaction(db,async tx=>{
    const old=await tx.get(place);
    tx.set(place,{name,latitude,longitude,accuracy,radius,version:(old.data()?.version??0)+1,updatedBy:self.uid,updatedAt:serverTimestamp()});
  });
  return (await getDocFromServer(place)).exists();
}

export async function storeCorrection(classId,{uid,date,phases,state,reason}) {
  const self=await gate(classId,true);
  const ids=[...new Set(phases)].map(p=>windowId(date,p));
  if(!ids.length||ids.length>2||!uid) throw Error('Selecione estudante e tempos.');
  const student=ref(classId,'members',uid);
  const out=await runTransaction(db,async tx=>{
    const authStudent=await tx.get(student);
    if(!authStudent.exists()) throw Error('O estudante não pertence a esta turma.');
    const pairs=await Promise.all(ids.map(async id=>{
      const w=ref(classId,'attendanceSchedule',id),result=ref(classId,'histories',uid,'attendance',id);
      const [ws,old]=await Promise.all([tx.get(w),tx.get(result)]);
      const window=ws.data();
      return {id,result,window,old:old.data(),delta:administrative({before:old.data(),state,reason,window})};
    }));
    const written=[];
    for(const p of pairs) {
      if(!p.delta) continue;
      const version=(p.old?.version??0)+1;
      const auditId=p.id+'-'+version;
      const ts=serverTimestamp();
      tx.set(p.result,{state,date,phase:p.window.phase,origin:'admin',version,auditId,updatedAt:ts});
      tx.set(ref(classId,'attendanceAudit',uid,'changes',auditId),{
        ...p.delta,windowId:p.id,uid,actor:self.uid,version,at:ts
      });
      written.push(p.id);
    }
    return written;
  });
  const readBack=await Promise.all(out.map(id=>getDocFromServer(ref(classId,'histories',uid,'attendance',id))));
  if(readBack.some(d=>!d.exists()||d.data().state!==state)) throw Error('A confirmação divergiu. Confira o histórico antes de repetir.');
  return out;
}

export async function registeredHistory(classId,uid) {
  await gate(classId,true);
  return list(col(classId,'histories',uid,'attendance'));
}

export async function requestReview(classId,{date,phase,reason}) {
  const self=await gate(classId);
  const id=windowId(date,phase);
  const clean=String(reason??'').trim();
  if(!clean||clean.length>500) throw Error('Informe o motivo (1 a 500 caracteres).');
  const w=ref(classId,'attendanceSchedule',id), request=ref(classId,'attendanceSchedule',id,'reviewRequests',self.uid);
  const created=await runTransaction(db,async tx=>{
    const [ws,prior]=await Promise.all([tx.get(w),tx.get(request)]);
    if(!ws.exists()||ws.data().cancelled) throw Error('Etapa não cadastrada ou cancelada.');
    if(prior.exists()) return false;
    tx.set(request,{reason:clean,createdAt:serverTimestamp()});
    return true;
  });
  if(!(await getDocFromServer(request)).exists()) throw Error('Solicitação ainda não confirmada.');
  return created;
}

export async function reviewRequests(classId,id) {
  await gate(classId,true);
  return list(col(classId,'attendanceSchedule',id,'reviewRequests'));
}
