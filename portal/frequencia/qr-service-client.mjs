import {auth,context,watchAuth,login} from '../live/firebase.js';
import {capturePosition} from '../live/core.mjs';
const state=document.getElementById('qr-status'),button=document.getElementById('qr-action'),phase=document.body.dataset.phase;
const pilot=location.pathname.includes('/_piloto-tl1/');let busy=false,profile=null,epoch=0;
function say(t){state.textContent=t}
async function captureAndSubmit(){
 if(busy||!profile||!auth.currentUser)return;
 busy=true;button.disabled=true;const actor=auth.currentUser.uid,version=epoch;
 try{
  const c=await context(),url=c.config?.attendanceAutoUrl;
  if(!c.isStudent||c.uid!==actor||c.config?.attendanceAutoEnabled!==true||c.config?.attendanceCandidate!==true||Boolean(c.config.pilotOnly)!==pilot||!/^https:\/\/script\.google\.com\/(?:a\/macros\/fale\.ufal\.br\/s\/|macros\/s\/)[A-Za-z0-9_-]+\/exec$/.test(url||''))throw Error('Chamada ainda não habilitada.');
  say('Verificando localização. Autorize o acesso pontual se solicitado.');
  const p=await capturePosition(),token=await auth.currentUser.getIdToken(true);
  if(epoch!==version||auth.currentUser?.uid!==actor)throw Error('A sessão mudou.');
  const form=document.createElement('form');form.method='POST';form.action=url;
  for(const [name,value] of Object.entries({token,phase,position:JSON.stringify(p)})){const f=document.createElement('input');f.type='hidden';f.name=name;f.value=value;form.append(f)}
  document.body.append(form);say('Conferindo registro no servidor…');form.submit();form.remove();
 }catch(e){say('Não foi possível confirmar. '+(e.message||'Verifique a permissão de localização.'));button.disabled=false;button.textContent='Tentar novamente';busy=false}
}
button.onclick=async()=>{try{if(!auth.currentUser){await login();return}await captureAndSubmit()}catch(_){say('Não foi possível entrar.');button.disabled=false}};
watchAuth(async u=>{const version=++epoch;profile=null;busy=false;button.disabled=true;if(!u){say('Entre com sua conta Google autorizada.');button.textContent='Entrar com Google';button.disabled=false;return}
 try{const c=await context();if(version!==epoch)return;profile=c;if(!c.isStudent||c.config?.attendanceAutoEnabled!==true||Boolean(c.config?.pilotOnly)!==pilot){say('O registro de frequência ainda não está ativo. Nenhuma presença registrada.');return}button.textContent='Tentar novamente';await captureAndSubmit()}catch(_){if(version===epoch)say('Chamada indisponível. Nenhuma presença confirmada.')}});
