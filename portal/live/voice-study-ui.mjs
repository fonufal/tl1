import {flushQueue,legacySessions,practiceSession,queue,ratingLabels} from './voice-study.mjs';

const $=id=>document.getElementById(id);
const signIn=$('study-signin'),signOut=$('study-signout'),opt=$('study-sync-opt'),
 importOld=$('study-sync-import'),retry=$('study-sync-retry'),history=$('study-server-history'),
 list=$('study-server-list'),status=$('study-sync-status');
const bridge=window.TL1VoiceStudy;
const records=new Map(window.TL1_CONCEPTS.map(x=>[x.id,x]));
const units=new Map([...records].map(([id,c])=>[id,c.unit]));
const storage=localStorage;
const key=kind=>uid=>'tl1-voice-'+kind+'-v2:'+encodeURIComponent(uid);
const consent=key('consent'),imported=key('imported'),claim='tl1-voice-legacy-claim-v2';
const dateFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'America/Maceio'});
let api,active=null,epoch=0,work=null;
function say(message){status.textContent=message}
function read(key){try{return storage.getItem(key)}catch{return null}}
function live(session){return active===session&&api.auth.currentUser?.uid===session.uid}
function reset(){
 epoch++;active=null;work=null;bridge.useAccount(null);
 opt.hidden=importOld.hidden=retry.hidden=history.hidden=true;list.replaceChildren();
}
function displayControls(session){
 if(!live(session))return;
 opt.hidden=!session.authorized;
 opt.textContent=read(consent(session.uid))==='yes'?'Pausar sincronização das próximas autoavaliações':'Sincronizar próximas autoavaliações';
 const owner=read(claim);
 importOld.hidden=!session.authorized||!!read(imported(session.uid))||!!(owner&&owner!==session.uid)||!legacySessions(bridge.readLegacy(),units).length;
}
function showRows(rows){
 const values=rows.filter(r=>records.has(r.concept)&&Object.hasOwn(ratingLabels,r.rating))
  .map(r=>({r,ms:r.practicedAt?.toMillis?.()??(typeof r.practicedAt==='number'?r.practicedAt:null)}))
  .sort((a,b)=>(b.ms??-1)-(a.ms??-1)||a.r.id.localeCompare(b.r.id));
 list.replaceChildren(...values.map(({r,ms})=>{
  const li=document.createElement('li');
  li.textContent=records.get(r.concept).title+' · '+ratingLabels[r.rating]+
   (Number.isFinite(ms)?' · '+dateFormat.format(ms):r.origin==='local-legacy'?' · histórico antigo, sem data':'');
  return li;
 }));
 if(!values.length){
  const li=document.createElement('li');li.textContent='Nenhuma autoavaliação confirmada na conta.';list.append(li);
 }
 history.hidden=false;
}
async function sync(session){
 if(!live(session))return;
 if(work===session){session.again=true;return}
 work=session;retry.hidden=true;
 try{
  if(!navigator.onLine)throw Error('offline');
  const profile=await api.context().catch(()=>null);
  if(!live(session))return;
  session.authorized=profile?.uid===session.uid;
  if(session.authorized)await flushQueue(session.pending,()=>live(session),row=>api.saveStudySession(row));
  if(!live(session))return;
  const rows=await api.ownStudy();
  if(!live(session))return;
  showRows(rows);
  const pending=session.pending.rows().length;
  retry.hidden=!pending;
  displayControls(session);
  say(!session.authorized?(pending?'A conta permite consultar o histórico, mas novos envios estão suspensos. Há registros locais pendentes.':'A conta permite consultar o histórico, mas novos envios estão suspensos.'):
   pending?'Há autoavaliações no navegador ainda não confirmadas na conta.':
   'Histórico da conta conferido. Na lista abaixo aparecem apenas registros confirmados na conta.');
 }catch{
  if(live(session)){
   retry.hidden=false;
   say('Não foi possível conferir a conta agora. Registros ainda não confirmados ficam pendentes neste navegador.');
  }
 }finally{if(work===session){work=null;if(live(session)&&session.again){session.again=false;void sync(session)}}}
}
async function authChanged(user){
 reset();const version=epoch;
 signIn.hidden=!!user;signOut.hidden=!user;
 if(!user){say('Estudo local. Entre para consultar ou sincronizar sua conta Google autorizada.');return}
 say('Verificando a autorização da conta.');
 try{
  const token=await user.getIdTokenResult();
  if(!user.emailVerified||token.signInProvider!=='google.com'||!/^[^@]+@([a-z0-9-]+\.)*ufal\.br$/i.test(user.email||''))throw Error('Conta não institucional.');
  if(epoch!==version||api.auth.currentUser?.uid!==user.uid)return;
  active={uid:user.uid,pending:queue(storage,user.uid,units),authorized:false,again:false};bridge.useAccount(user.uid);
  void sync(active);
 }catch{
  if(epoch===version){say('Não foi possível confirmar o acesso institucional. O estudo local continua funcionando.');retry.hidden=false}
 }
}
signIn.onclick=async()=>{
 try{await api.login()}catch{say('O login foi interrompido. Tente outra vez; o estudo local continua disponível.')}
};
signOut.onclick=async()=>{
 reset();try{await api.logout()}catch{say('Não foi possível sair. Tente novamente.')}
};
opt.onclick=()=>{
 const session=active;if(!session||!live(session)||!session.authorized)return;
 try{
  const enabled=read(consent(session.uid))==='yes';
  if(!enabled&&!confirm('Sincronizar as próximas autoavaliações com a conta Google autorizada atual?'))return;
  storage.setItem(consent(session.uid),enabled?'no':'yes');displayControls(session);
  say(enabled?'Próximas autoavaliações ficam somente no navegador. Registros já enfileirados ainda podem ser sincronizados.':'Sincronização habilitada para as próximas autoavaliações.');
 }catch{say('Não foi possível guardar esta preferência no navegador.')}
};
importOld.onclick=()=>{
 const session=active;if(!session||!live(session)||!session.authorized)return;
 const owner=read(claim);if(owner&&owner!==session.uid)return;
 if(!confirm('Confirma que as autoavaliações antigas deste navegador são suas e deseja copiá-las para a conta Google autorizada atual? Os originais e os totais locais serão preservados.'))return;
 try{
  storage.setItem(claim,session.uid);
  for(const row of legacySessions(bridge.readLegacy(),units))session.pending.save(row);
  storage.setItem(imported(session.uid),'yes');
  displayControls(session);void sync(session);
 }catch{say('A cópia ainda não foi enfileirada por completo. Você pode tentar de novo.')}
};
retry.onclick=()=>active?void sync(active):void authChanged(api.auth.currentUser);
window.addEventListener('online',()=>{if(active)void sync(active)});
window.addEventListener('tl1-study-rating',e=>{
 const session=active;
 if(!session||!live(session)||!session.authorized||read(consent(session.uid))!=='yes')return;
 try{
  const row=practiceSession(e.detail,units,globalThis.crypto.randomUUID(),Date.now());
  if(!row)return;
  session.pending.save(row);retry.hidden=false;
  say('Autoavaliação guardada no navegador, aguardando confirmação na conta.');
  void sync(session);
 }catch{say('Não foi possível enfileirar a sincronização. A autoavaliação segue no histórico local, se o navegador o estiver salvando.')}
});
if(bridge){
 try{api=await import('./firebase.js');api.watchAuth(authChanged)}
 catch{say('A sincronização está indisponível. O estudo e o histórico local continuam disponíveis.')}
}
