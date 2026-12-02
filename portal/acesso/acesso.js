import {auth,context,login,logout,inspectRoster,addRoster,publishedNotices,publishNotice,watchAuth} from '../live/firebase.js';
const $=id=>document.getElementById(id);
const pages=['home','curso','apresentacoes','frequencia','questao','voz','apoio','avisos','admin'];
const modules={
 apresentacoes:{flag:'presentationsEnabled',scope:'presentations',route:'../apresentacoes/live.html',label:'Apresentações'},
 frequencia:{flag:'attendanceCandidate',scope:'attendance',route:'../frequencia/candidata.html',label:'Frequência'},
 questao:{flag:'quizEnabled',scope:'quiz',route:'../em-questao/homologacao.html',label:'EM QUESTÃO'},
 voz:{flag:'voiceStudyEnabled',scope:'study',route:'../../voz-alta-preview.html',label:'Teoria em Voz Alta'},
};
let current=null,epoch=0,inspected=null;
const create=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
function link(title,href){const n=create('a',title+' ↗');n.href=href;return n}
function safeCourseURL(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}
}
function selected(){return current?.classes.find(c=>c.id===$('class-choice').value)}
function renderRoute(focus=false){
 if(!current)return;
 const requested=location.hash.slice(1);
 const page=pages.includes(requested)&&(requested!=='admin'||current.admin)?requested:'home';
 for(const id of pages)$(id).hidden=id!==page;
 const nav=$('private').querySelector('nav.nav');nav.hidden=page==='home';
 if(focus){const h=$(page).querySelector('h1');h.tabIndex=-1;h.focus()}
}
function visibleModule(key,m,cls,teacher=false){
 if(!cls)return null;
 if(current.config[m.flag]!==true){
  if(key==='voz'&&(!teacher||current.admin))return link(m.label+' (estudo local)','../../voz-alta.html');
  return null;
 }
 if(teacher&&!current.admin&&!(cls.role==='monitor'&&cls.scopes.includes(m.scope))&&!(cls.canProject&&['apresentacoes','questao'].includes(key)))return null;
 if(!teacher&&cls.role==='projector'&&!['apresentacoes','questao'].includes(key))return null;
 if(!teacher&&cls.role==='monitor'&&!cls.scopes.includes(m.scope))return null;
 if(!teacher&&cls.role==='historical'&&key==='voz')return link(m.label+' (estudo local)','../../voz-alta.html');
 let route=m.route;
 if(key==='apresentacoes'){
  if(teacher||cls.role==='projector')route+=cls.role==='projector'?'#project/'+encodeURIComponent(cls.id):cls.role==='monitor'?'#grading':'#admin';
  else if(cls.role==='historical')route+='#mine';
 }else if(key==='questao'){
  route+='?turma='+encodeURIComponent(cls.id);
  if(teacher||cls.role==='projector')route+=cls.role==='projector'?'#project':'#admin';
  else if(cls.role==='historical')route+='#mine';
 }
 return link(m.label,route);
}
function noticeCard(record,home=false){
 const frag=document.createDocumentFragment();
 if(home)frag.append(create('p','AVISO MAIS RECENTE'));
 const h=create('h2',record.title);
 if(home){h.id='latest-title';h.replaceChildren(link(record.title,'#avisos'))}
 frag.append(h,create('p',record.body));
 const ts=record.publishedAt?.toDate?.(); if(ts)frag.append(create('small',new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeZone:'America/Maceio'}).format(ts)));
 return frag;
}
async function renderClass(){
 const cls=selected(),req=++epoch;if(!cls)return;
 $('portal-status').textContent='';
 $('home').querySelector('.student-context').textContent=['TEORIA LINGUÍSTICA 1',cls.term,cls.label].filter(Boolean).join(' / ');
 $('student-greeting').textContent=cls.name?'Olá, '+cls.name+'!':current.admin?'Olá, professor!':'Olá!';
 $('latest-notice').replaceChildren();$('notices').replaceChildren();
 const list=$('course-items');list.replaceChildren();
 for(const item of Array.isArray(cls.courseLinks)?cls.courseLinks.slice(0,40):[]){
  const href=safeCourseURL(item?.url);
  if(href&&typeof item?.title==='string')list.append(link(item.title,href));
 }
 if(!list.childElementCount)list.append(create('p','A programação oficial está no SIGAA.'),link('Abrir SIGAA','https://sigaa.sig.ufal.br/'));
 $('course-support').textContent=typeof cls.support==='string'?cls.support:'Consulte os canais de atendimento da disciplina no SIGAA.';
 const teacher=$('teacher-modules');teacher.replaceChildren();
 for(const [key,m] of Object.entries(modules)){
  const target=document.querySelector('[data-module="'+key+'"]');
  target.replaceChildren(visibleModule(key,m,cls)??create('p','Este módulo não está disponível para esta turma ou para este perfil.'));
  const action=visibleModule(key,m,cls,true);if(action)teacher.append(action);
 }
 if(!current.admin&&!['student'].includes(cls.role)){
  $('latest-notice').append(create('p','Não há avisos disponíveis para este perfil.'));
  return;
 }
 try{
  const records=await publishedNotices(cls.id);
  if(req!==epoch||!current)return;
  if(records.length){
   $('latest-notice').append(noticeCard(records[0],true));
   for(const record of records){const a=create('article');a.className='notice';a.append(noticeCard(record));$('notices').append(a)}
  }else $('latest-notice').append(create('p','Nenhum aviso publicado nesta turma.'));
 }catch{
  if(req===epoch&&current)$('portal-status').textContent='Não foi possível consultar os avisos no servidor.';
 }
}
let authEpoch=0;
function clearPrivate(){
 ++epoch;current=null;$('private').hidden=true;$('landing').hidden=false;
 for(const id of ['latest-notice','notices','course-items','student-greeting','class-choice','notice-scope','teacher-modules','roster-class'])$(id).replaceChildren();
 $('home').querySelector('.student-context').textContent='';
 $('course-support').textContent='';$('notice-form').reset();$('roster-form').reset();$('roster-status').textContent='';inspected=null;$('write-roster').disabled=true;
}
watchAuth(async u=>{
 const op=++authEpoch;clearPrivate();
 $('login').disabled=Boolean(u);$('login').firstChild.textContent='ENTRAR COM GOOGLE ';
 if(!u){$('login-note').textContent='Entre com a conta Google autorizada pela disciplina.';return}
 $('login-note').textContent='Verificando o vínculo no servidor.';
 try{
  const ctx=await context();if(op!==authEpoch)return;
  current=ctx;
  if(!ctx.classes.length)throw Error('Não há turma configurada para este perfil.');
  for(const cls of ctx.classes){const o=create('option',[cls.term,cls.label].filter(Boolean).join(' / '));o.value=cls.id;$('class-choice').append(o)}
  $('teacher-nav').hidden=!ctx.admin;
  if(ctx.admin){
   const all=create('option','TODAS as turmas ativas');all.value='TODAS';$('notice-scope').append(all);
   for(const cls of ctx.classes.filter(c=>c.status!=='archived')){const o=create('option',cls.label);o.value=cls.id;$('notice-scope').append(o);$('roster-class').append(o.cloneNode(true))}
  }
  $('landing').hidden=true;$('private').hidden=false;renderRoute();void renderClass();
 }catch(e){
  if(op!==authEpoch)return;
  clearPrivate();$('login-note').textContent=e?.code==='permission-denied'?'A autorização não foi confirmada. Procure o professor.':e?.code==='unavailable'?'Sem conexão com o servidor. Tente novamente.':e?.code?'Não foi possível confirmar o vínculo. Tente novamente.':String(e.message||'Falha ao confirmar o vínculo.');
  $('login').firstChild.textContent='TROCAR CONTA ';
  $('login').disabled=false;
 }
});
$('login').addEventListener('click',async()=>{
 $('login').disabled=true;
 try{if(auth.currentUser){await logout();return}await login()}
 catch(e){$('login-note').textContent=e?.code==='auth/popup-blocked'?'Permita a janela do Google neste navegador ou tente em outro navegador.':'Não foi possível entrar. Tente novamente.'}
 finally{$('login').disabled=false}
});
$('logout').addEventListener('click',async()=>{clearPrivate();try{await logout()}catch{$('login-note').textContent='Não foi possível encerrar a sessão. Tente sair novamente.'}});
$('class-choice').addEventListener('change',()=>void renderClass());
window.addEventListener('hashchange',()=>renderRoute(true));
$('notice-form').addEventListener('submit',async event=>{
 event.preventDefault();if(!current?.admin)return;
 const button=event.target.querySelector('button');button.disabled=true;
 const s=$('notice-status'),scope=$('notice-scope').value;s.textContent='Enviando ao servidor…';
 try{
  const ids=scope==='TODAS'?current.classes.filter(c=>c.status!=='archived').map(c=>c.id):[scope];
  await publishNotice(ids,$('notice-title').value,$('notice-body').value);
  event.target.reset();s.textContent='Aviso confirmado no portal. Publique no SIGAA separadamente.';void renderClass();
 }catch{s.textContent='Não houve confirmação de publicação. Confira a lista antes de tentar novamente.'}
 finally{button.disabled=false}
});

const resetRoster=()=>{inspected=null;$('write-roster').disabled=true;$('roster-confirm').checked=false;$('roster-status').textContent=''};
$('roster-file').addEventListener('change',resetRoster);
$('roster-class').addEventListener('change',resetRoster);
$('inspect-roster').addEventListener('click',async()=>{
 resetRoster();if(!current?.admin)return;
 const file=$('roster-file').files[0],cid=$('roster-class').value,uid=current.uid;
 if(!file||file.size>150000||!cid){$('roster-status').textContent='Escolha a turma e o arquivo JSON permitido.';return}
 try{
  const raw=await file.text(),out=await inspectRoster(cid,raw);
  if(current?.uid!==uid||$('roster-file').files[0]!==file||$('roster-class').value!==cid)return;
  inspected={file,cid,uid,raw};
  $('write-roster').disabled=out.newCount===0||out.total>100;
  $('roster-status').textContent=out.newCount+' novos; '+out.unchanged+' iguais; '+out.conflicts+' divergentes preservados.'+(out.total>100?' Divida o arquivo em blocos de até 100 antes de gravar.':'');
 }catch{$('roster-status').textContent='Não foi possível conferir a lista. Verifique o formato e a conexão.'}
});
$('roster-form').addEventListener('submit',async e=>{
 e.preventDefault();const checked=inspected;
 if(!checked||!current?.admin||current.uid!==checked.uid||$('roster-file').files[0]!==checked.file||$('roster-class').value!==checked.cid||!$('roster-confirm').checked)return;
 resetRoster();
 try{
  const out=await addRoster(checked.cid,checked.raw);
  if(current?.uid===checked.uid)$('roster-status').textContent=out.added+' matrículas novas gravadas; registros existentes preservados.';
 }catch{if(current?.uid===checked.uid)$('roster-status').textContent='Sem confirmação. Confira a lista antes de tentar novamente.'}
});
