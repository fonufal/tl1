import {flushQueue,legacySessions,practiceSession,queue,ratingLabels,isVoicePilotPath,voiceStorageKey} from './voice-study.mjs';

const $=id=>document.getElementById(id);
const signIn=$('study-signin'),signOut=$('study-signout'),opt=$('study-sync-opt'),
 importOld=$('study-sync-import'),retry=$('study-sync-retry'),history=$('study-server-history'),
 list=$('study-server-list'),status=$('study-sync-status');
const bridge=window.TL1VoiceStudy;
const records=new Map(window.TL1_CONCEPTS.map(x=>[x.id,x]));
const units=new Map([...records].map(([id,c])=>[id,c.unit]));
const storage=localStorage;
const pilot=isVoicePilotPath(location.pathname),namespace=pilot?'pilot':'production';
const key=kind=>uid=>voiceStorageKey('tl1-voice-'+kind+'-v2:',namespace)+encodeURIComponent(uid);
// Keep a previously chosen local-only preference; absence means no extra step.
const preference=key('consent'),imported=key('imported'),claim=voiceStorageKey('tl1-voice-legacy-claim-v2',namespace);
const dateFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'America/Maceio'});
let api,active=null,epoch=0,work=null,cutoff=null;
function say(message){status.textContent=message}
function read(key){try{return storage.getItem(key)}catch{return null}}
function live(session){return active===session&&api.auth.currentUser?.uid===session.uid}
function reset(){
 epoch++;active=null;work=null;clearTimeout(cutoff);cutoff=null;bridge.useAccount(null);
 opt.hidden=importOld.hidden=retry.hidden=history.hidden=true;list.replaceChildren();
}
function displayControls(session){
 if(!live(session))return;
 opt.hidden=!session.authorized;
 opt.textContent=read(preference(session.uid))==='no'?'Retomar sincronização das próximas autoavaliações':'Guardar próximas autoavaliações só neste navegador';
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
function writeContext(p,uid){
 return p?.uid===uid&&p.config?.voiceStudyEnabled===true&&p.isStudent===true&&
  (pilot?(p.config.pilotOnly===true&&(p.config.pilotUntil?.toMillis?.()??0)>Date.now()):p.config.pilotOnly!==true);
}
function blockPilot(){
 reset();retry.hidden=false;say('Histórico vinculado indisponível neste piloto. O estudo local separado continua disponível.');
}
function armPilotExpiry(session,profile){
 if(!pilot)return;
 clearTimeout(cutoff);
 const remaining=(profile.config.pilotUntil?.toMillis?.()??0)-Date.now();
 cutoff=setTimeout(()=>{if(live(session)){if(remaining>2147483647)void sync(session);else blockPilot()}},Math.max(0,Math.min(remaining,2147483647)));
}
async function sync(session){
 if(!live(session))return;
 if(work===session){session.again=true;return}
 work=session;retry.hidden=true;
 try{
  if(!navigator.onLine){
   retry.hidden=false;history.hidden=true;list.replaceChildren();
   say('Sem conexão. O histórico da conta não foi conferido. Novos registros ficam pendentes neste navegador.');
   return;
  }
  const profile=await api.context().catch(()=>null);
  if(!live(session))return;
  session.authorized=writeContext(profile,session.uid);
  if(pilot&&!session.authorized){blockPilot();return}
  if(pilot)armPilotExpiry(session,profile);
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
   if(pilot){blockPilot();return}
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
  if(!user.emailVerified||token.claims.email_verified!==true||token.signInProvider!=='google.com')throw Error('Conta Google não verificada.');
  const profile=pilot?await api.context().catch(()=>null):null;
  if(epoch!==version||api.auth.currentUser?.uid!==user.uid)return;
  if(pilot&&(!writeContext(profile,user.uid)||bridge.namespace!==namespace)){blockPilot();return}
  active={uid:user.uid,pending:queue(storage,user.uid,units,namespace),authorized:writeContext(profile,user.uid),again:false};bridge.useAccount(user.uid);
  if(pilot)armPilotExpiry(active,profile);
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
  const enabled=read(preference(session.uid))!=='no';
  storage.setItem(preference(session.uid),enabled?'no':'yes');displayControls(session);
  say(enabled?'Próximas autoavaliações ficam somente no navegador. Registros já enfileirados ainda podem ser sincronizados.':'As próximas autoavaliações serão sincronizadas automaticamente.');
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
window.addEventListener('online',()=>{if(active)void sync(active);else if(api?.auth.currentUser)void authChanged(api.auth.currentUser)});
if(pilot)window.addEventListener('focus',()=>{if(active)void sync(active)});
window.addEventListener('tl1-study-rating',e=>{
 const session=active;
 if(!session||!live(session)||!session.authorized||read(preference(session.uid))==='no')return;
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
