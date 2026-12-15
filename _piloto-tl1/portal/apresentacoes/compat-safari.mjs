import {auth,db,login,watchAuth} from '../live/firebase.js';
import {doc,getDocFromServer,runTransaction} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
const root=document.querySelector('#steps'),message=document.querySelector('#session'),button=document.querySelector('#test'),signIn=document.querySelector('#login');
const pilot={project:'tl1-homologacao-fonufal',term:'piloto-20261215',until:Date.parse('2026-12-15T18:05:00.000Z')};
const enabled=()=>location.pathname.startsWith('/tl1/_piloto-tl1/')&&auth.app.options.projectId===pilot.project&&Date.now()<pilot.until;
const code=e=>['permission-denied','unavailable','unauthenticated','deadline-exceeded','failed-precondition','aborted','resource-exhausted','auth/network-request-failed','auth/user-token-expired','auth/popup-blocked','auth/popup-closed-by-user','sonda/limite','sonda/guarda','sonda/sem-vinculo'].includes(e?.code)?e.code:'erro não categorizado';
const failure=code=>Object.assign(Error(),{code});
let busy=false;
watchAuth(u=>{message.textContent=u?'Sessão detectada. A sonda confirma o acesso em cada etapa.':'Entre com uma conta autorizada do piloto.';signIn.disabled=!!u||!enabled();button.disabled=!u||!enabled()||busy});
signIn.onclick=async()=>{try{if(enabled())await login()}catch(e){message.textContent=code(e)}};
async function stage(name,f,time=10000){
 const item=document.createElement('li'),start=performance.now();root.append(item);item.textContent=name+' — em andamento';let timer;
 try { const v=await Promise.race([Promise.resolve().then(f),new Promise((_,reject)=>{timer=setTimeout(()=>reject(failure('sonda/limite')),time)})]);item.textContent=name+' — OK ('+Math.round(performance.now()-start)+' ms)';return {pass:true,v}; }
 catch(e){item.textContent=name+' — '+code(e)+' ('+Math.round(performance.now()-start)+' ms)';return {pass:false};}
 finally{clearTimeout(timer);}
}
button.onclick=async()=>{
 const u=auth.currentUser;if(!enabled()||busy||!u)return;
 const stable=()=>{if(auth.currentUser?.uid!==u.uid||!enabled())throw failure('sonda/guarda')};
 busy=true;button.disabled=true;root.replaceChildren();
 try{
  const t=await stage('1. Renovação forçada do token Google',async()=>{stable();const x=await u.getIdTokenResult(true);stable();if(x.claims.email_verified!==true||x.signInProvider!=='google.com'||!x.claims.email)throw failure('sonda/guarda');return String(x.claims.email).trim().toLowerCase()});
  if(!t.pass)return;const email=t.v, A=doc(db,'admins',u.uid), C=doc(db,'portalV2Config','current');
  const [a,c]=await Promise.all([stage('2a. Primeira leitura Firestore: perfil',()=>getDocFromServer(A)),stage('2b. Primeira leitura Firestore: configuração',()=>getDocFromServer(C))]);
  if(!a.pass||!c.pass)return;stable();const cfg=c.v.data();if(!cfg?.enabled||!cfg.pilotOnly||cfg.activeTerm!==pilot.term||cfg.pilotUntil?.toMillis()!==pilot.until||a.v.data()?.active===true)throw failure('sonda/guarda');
  const I=doc(db,'portalV2Offers',pilot.term,'emailAssignments',email);
  const j=await stage('2c. Leitura Firestore: índice de vínculo',()=>getDocFromServer(I));
  if(!j.pass)return;stable();const cls=j.v.data()?.classId;if(j.v.data()?.active!==true||!cfg.classIds.includes(cls))throw failure('sonda/sem-vinculo');
  const M=doc(db,'portalV2Classes',cls,'members',u.uid),E=doc(db,'portalV2Classes',cls,'eligibleEmails',email),K=doc(db,'portalV2Classes',cls);
  const e=await stage('2d. Leituras Firestore: turma, papéis e matrícula',()=>Promise.all([getDocFromServer(K),getDocFromServer(M),getDocFromServer(E),...cfg.classIds.flatMap(id=>[getDocFromServer(doc(db,'portalV2Classes',id,'roles',u.uid)),getDocFromServer(doc(db,'portalV2Classes',id,'members',u.uid))])]));
  if(!e.pass)return;
  const tran=await stage('3. Transação de confirmação de vínculo (somente leitura)',()=>runTransaction(db,async tx=>{stable();const [i,en,m]=await Promise.all([tx.get(I),tx.get(E),tx.get(M)]);stable();if(i.data()?.active!==true||i.data()?.classId!==cls||en.data()?.active!==true||en.data()?.uid!==u.uid||m.data()?.email!==email||!m.data()?.name)throw failure('sonda/sem-vinculo');return true;},{maxAttempts:1}),13000);
  if(!tran.pass)return;
  await stage('4. Releitura final, fora da transação',async()=>{stable();const [m,k,en]=await Promise.all([getDocFromServer(M),getDocFromServer(K),getDocFromServer(E)]);stable();if(m.data()?.email!==email||k.data()?.term!==pilot.term||en.data()?.uid!==u.uid)throw failure('sonda/sem-vinculo')});
 }catch(e){message.textContent=code(e)}
 finally {busy=false;button.disabled=!auth.currentUser||!enabled();}
};
