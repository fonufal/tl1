import {auth,context,login,logout,inspectRoster,addRoster,listRoster,manageRoster,publishedNotices,publishNotice,watchAuth} from '../live/firebase.js';
const $=id=>document.getElementById(id);
const pages=['home','curso','apresentacoes','frequencia','questao','voz','apoio','atendimento','avisos','admin'];
const modules={
 apresentacoes:{flag:'presentationsEnabled',scope:'presentations',route:'../apresentacoes/live.html',label:'Apresentações'},
 frequencia:{flag:'attendanceCandidate',scope:'attendance',route:'../frequencia/candidata.html',label:'Frequência'},
 questao:{flag:'quizEnabled',scope:'quiz',route:'../em-questao/homologacao.html',label:'EM QUESTÃO'},
 voz:{flag:'voiceStudyEnabled',scope:'study',route:'../../voz-alta-preview.html',label:'Teoria em Voz Alta'},
};
let current=null,epoch=0,courseRouteEpoch=0;
const create=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
function link(title,href){const n=create('a',title+' ↗');n.href=href;return n}
function safeCourseURL(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}
}
function selected(){const id=current?.isStudent?current.activeClassId:$('class-choice').value;return current?.classes.find(c=>c.id===id)}
function updateClassChooser(ctx){
 const chooser=$('class-choice'),hidden=ctx.isStudent||ctx.classes.length<2;
 chooser.hidden=hidden;chooser.disabled=hidden;
 if(chooser.labels?.length)chooser.labels[0].hidden=hidden;
 chooser.value=ctx.mainClassId??ctx.classes[0]?.id??'';
}
async function renderCourseRoute(page){
 const op=++courseRouteEpoch,profile=current,cls=selected();
 const lessons=$('course-lessons'),panel=$('course-admin');
 for(const element of [lessons,panel])element.replaceChildren();
 if(!cls||profile?.config?.courseLessonsEnabled!==true||!['curso','admin'].includes(page))return;
 try {
  const tools=await import('./course-ui.mjs');
  const isCurrent=()=>op===courseRouteEpoch&&current===profile&&selected()?.id===cls?.id;
  if(!isCurrent())return;
  if(page==='curso')await tools.renderCourseLessons(lessons,{profile,cls,isCurrent});
  if(page==='admin'&&profile.admin)tools.renderCourseAdmin(panel,{profile});
 } catch {
  if(op===courseRouteEpoch&&current===profile)(page==='curso'?lessons:panel).append(create('p','Não foi possível abrir o registro das aulas.'));
 }
}
function renderRoute(focus=false){refreshBooking();
 if(!current)return;
 const requested=location.hash.slice(1);
 const page=pages.includes(requested)&&(requested!=='admin'||current.admin)?requested:'home';
 for(const id of pages)$(id).hidden=id!==page;
 void renderCourseRoute(page);
 const nav=$('private').querySelector('nav.nav');nav.hidden=page==='home';
 if(focus){const h=$(page).querySelector('h1');h.tabIndex=-1;h.focus()}
}
function visibleModule(key,m,cls,teacher=false){
 if(!cls)return null;
 if(current.config[m.flag]!==true){
  if(key==='voz'&&(!teacher||current.admin))return link(m.label+' (estudo local)','../../voz-alta.html');
  return null;
 }
 if(key==='frequencia'&&!current.admin&&['monitor','projector'].includes(cls.role))return null;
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
  if(cls.role==='monitor'){if(current.config.quizMonitorEnabled!==true||!cls.scopes.includes('quiz'))return null;route+='#monitor';}
  else if(teacher||cls.role==='projector')route+=cls.role==='projector'?'#project':'#admin';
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
 $('student-greeting').textContent=cls.name?'Olá, '+cls.name.trim().split(/\s+/)[0]+'!':current.admin?'Olá, professor!':'Olá!';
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
 ++courseRouteEpoch;
 ++epoch;current=null;$('private').hidden=true;$('landing').hidden=false;
 for(const id of ['latest-notice','notices','course-items','student-greeting','class-choice','notice-scope','teacher-modules','roster-class','course-lessons','course-admin','offer-admin'])$(id).replaceChildren();
 $('home').querySelector('.student-context').textContent='';
 $('course-support').textContent='';refreshBooking();$('notice-form').reset();$('roster-form').reset();$('roster-status').textContent='';$('write-roster').disabled=true;
}
watchAuth(async u=>{
 const op=++authEpoch;clearPrivate();
 $('login').disabled=Boolean(u);$('login').firstChild.textContent='ENTRAR COM GOOGLE ';
 if(!u){$('login-note').textContent='Entre com a conta Google autorizada pela disciplina.';return}
 const stages={token:'Validando sessão Google',config:'Consultando configuração do portal',assignment:'Consultando a turma autorizada',roles:'Verificando papéis e vínculos',classes:'Consultando turmas',binding:'Confirmando vínculo discente',confirmation:'Relendo confirmação do servidor',ready:'Autorização confirmada'};
 let timer;const progress=key=>{
  if(op!==authEpoch)return;
  clearTimeout(timer);const label=stages[key]||'Verificando o vínculo no servidor';
  $('login-note').textContent=label+'.';
  if(key!=='ready')timer=setTimeout(()=>{if(op===authEpoch)$('login-note').textContent=label+'. A resposta está demorando; o acesso ainda não foi confirmado.'},10000);
 };
 progress('token');
 try{
  const ctx=await context({onStage:progress});if(op!==authEpoch)return;
  current=ctx;
  if(!ctx.classes.length&&!ctx.admin)throw Error('Não há turma configurada para este perfil.');
  $('roster-tools').hidden=!ctx.classes.length;
  $('notice-form').hidden=!ctx.classes.some(c=>c.status!=='archived');
  if(ctx.admin&&ctx.config.facultyWorkspaceEnabled===true&&ctx.config.pilotOnly===false){
   $('student-greeting').textContent='Olá, professor!';
   const {renderOfferAdmin}=await import('./offer-admin.mjs');if(op!==authEpoch)return;
   renderOfferAdmin($('offer-admin'),ctx,()=>current?.uid===ctx.uid);
   if(!ctx.classes.length&&!location.hash)location.hash='admin';
  }
  for(const cls of ctx.classes){const o=create('option',[cls.term,cls.label].filter(Boolean).join(' / '));o.value=cls.id;$('class-choice').append(o)}
  updateClassChooser(ctx);
  $('teacher-nav').hidden=!ctx.admin;
  if(ctx.admin){
   const all=create('option','TODAS as turmas ativas');all.value='TODAS';$('notice-scope').append(all);
   for(const cls of ctx.classes){const o=create('option',[cls.term,cls.label].filter(Boolean).join(' / '));o.value=cls.id;$('roster-class').append(o);if(cls.status!=='archived')$('notice-scope').append(o.cloneNode(true))}
   $('roster-class').value=ctx.classes.find(c=>c.term===ctx.config.activeTerm&&(!c.status||c.status==='active'))?.id??ctx.classes[0]?.id??'';
  }
  $('landing').hidden=true;$('private').hidden=false;renderRoute();void renderClass();
 }catch(e){
  if(op!==authEpoch)return;
  clearPrivate();$('login-note').textContent=['permission-denied','portal/not-allowed'].includes(e?.code)?'Esta conta não tem acesso ao portal. Troque de conta ou consulte o professor.':e?.code==='unavailable'?'Sem conexão com o servidor. Tente novamente.':e?.code?'Não foi possível confirmar o vínculo. Tente novamente.':String(e.message||'Falha ao confirmar o vínculo.');
  $('login').firstChild.textContent='TROCAR CONTA ';
  $('login').disabled=false;
 }finally{clearTimeout(timer)}
});
$('login').addEventListener('click',async()=>{
 $('login').disabled=true;
 try{await login()}
 catch(e){$('login-note').textContent=e?.code==='auth/popup-blocked'?'Permita a janela do Google neste navegador ou tente em outro navegador.':'Não foi possível entrar. Tente novamente.'}
 finally{$('login').disabled=false}
});
$('logout').addEventListener('click',async()=>{clearPrivate();try{await logout()}catch{$('login-note').textContent='Não foi possível encerrar a sessão. Tente sair novamente.'}});
$('class-choice').addEventListener('change',()=>{if(!current?.isStudent){void renderClass();renderRoute()}});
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

function rosterPanel(){
 const form=$('roster-form'),clazz=$('roster-class');
 $('roster-tools').querySelector('summary').textContent='Turmas e estudantes';
 const old=form.querySelector('label[for="roster-file"]');
 old.textContent='Carregar lista (CSV, TSV, TXT ou JSON)';
 const file=$('roster-file');file.required=false;file.accept='.csv,.tsv,.txt,.json,text/plain,text/csv,text/tab-separated-values,application/json';
 let p=form.querySelector('p');p.textContent='Informe apenas e-mails se for o que você tem. Nome e matrícula são opcionais. A lista é processada em lotes internos; ausências na lista não revogam acesso.';
 const group=create('fieldset'),legend=create('legend','Inclusão individual');group.append(legend);
 const field=(tag,id,label,type)=>{
  const l=create('label',label),x=create(tag);l.htmlFor=id;x.id=id;if(type)x.type=type;
  return [l,x];
 };
 const [elabel,email]=field('input','roster-email','E-mail Google autorizado','email');
 const [nlabel,name]=field('input','roster-name','Nome (opcional)','text');
 const [rlabel,registration]=field('input','roster-registration','Matrícula (opcional)','text');
 email.maxLength=254;name.maxLength=120;registration.maxLength=80;
 group.append(elabel,email,nlabel,name,rlabel,registration);old.before(group);
 const [llabel,lines]=field('textarea','roster-paste','Ou cole uma lista de e-mails, CSV ou JSON');
 lines.rows=5;lines.maxLength=150000;p.before(llabel,lines);
 clazz.labels[0].textContent='Oferta / turma';
 form.querySelector('label[for="roster-class"]')?.setAttribute('for','roster-class');
 $('roster-confirm').parentElement.lastChild.textContent=' Confirmo a lista e a turma selecionada.';
 $('write-roster').textContent='Adicionar ou regularizar vínculos';
 const listPanel=create('section'),heading=create('h3','Cadastro por oferta e turma'),show=create('button','Consultar cadastro');
 const rows=create('div'), diagnostics=create('ul'), output=$('roster-status');
 show.type='button';listPanel.append(heading,show,rows);form.after(listPanel);output.after(diagnostics);
 let pending=null,busy=false,request=0;
 const reset=()=>{
  request++;pending=null;$('roster-confirm').checked=false;$('write-roster').disabled=true;output.textContent='';diagnostics.replaceChildren();
 };
 const same=({cid,uid,file:oldFile,email:oldEmail,name:oldName,registration:oldReg,lines:oldLines})=>current?.uid===uid&&clazz.value===cid&&file.files[0]===oldFile&&email.value===oldEmail&&name.value===oldName&&registration.value===oldReg&&lines.value===oldLines;
 const clearRows=()=>rows.replaceChildren();
 for(const x of [email,name,registration,lines])x.addEventListener('input',reset);
 file.addEventListener('change',reset);
 clazz.addEventListener('change',()=>{reset();clearRows()});
 watchAuth(()=>{reset();clearRows()});
 const writableClass=()=>current?.classes.some(c=>c.id===clazz.value&&c.term===current.config.activeTerm&&(!c.status||c.status==='active'));
 const getInput=async()=>{
  const snap={cid:clazz.value,uid:current.uid,file:file.files[0],email:email.value,name:name.value,registration:registration.value,lines:lines.value};
  const sources=[Boolean(snap.file),Boolean(snap.lines.trim()),Boolean(snap.email.trim()||snap.name.trim()||snap.registration.trim())].filter(Boolean).length;
  if(!snap.cid||sources!==1||snap.file?.size>150000)throw Error('Use apenas uma entrada por vez: e-mail individual, lista colada ou arquivo de até 150 kB.');
  const raw=snap.file?await snap.file.text():snap.lines.trim()?snap.lines:JSON.stringify([{email:snap.email,name:snap.name,registration:snap.registration}]);
  return {...snap,raw};
 };
 $('inspect-roster').addEventListener('click',async()=>{
  if(!current?.admin||busy)return;reset();if(!writableClass()){output.textContent='Selecione uma turma ativa da oferta vigente para alterar o cadastro.';return}
  const req=request;
  try{
   const inp=await getInput(), result=await inspectRoster(inp.cid,inp.raw);
   if(req!==request||!same(inp))return;
   pending=inp;
   for(const i of result.invalid)diagnostics.append(create('li','Linha '+i+': endereço ou formato inválido.'));
   for(const i of result.duplicates)diagnostics.append(create('li','Linha '+i+': duplicata idempotente.'));
   for(const x of result.conflicts){
    const labels=(x.classIds||[]).map(id=>current.classes.find(c=>c.id===id)?.label||'outra turma autorizada');
    diagnostics.append(create('li','Linha '+x.line+': '+(x.reason||'Metadados diferentes da linha '+x.withLine+'.')+(labels.length?' ('+labels.join(', ')+')':'')));
   }
   $('write-roster').disabled=result.invalid.length>0||result.conflicts.length>0||result.newCount+result.indexCount===0;
   output.textContent=result.newCount+' novos; '+result.indexCount+' vínculos anteriores a indexar; '+result.unchanged+' já registrados; '+result.duplicates.length+' duplicatas; '+result.invalid.length+' inválidos; '+result.conflicts.length+' conflitos.';
  }catch(e){if(req===request&&current?.admin)output.textContent=e?.code?'Não foi possível conferir a lista com o servidor.':(e.message||'Não foi possível conferir a lista.')}
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();const inp=pending;if(!inp||!current?.admin||!same(inp)||!$('roster-confirm').checked||busy||$('write-roster').disabled)return;
  busy=true;reset();try{
   if(same(inp))output.textContent='Conferindo a lista no servidor antes de gravar…';
   const result=await addRoster(inp.cid,inp.raw,({confirmed,total})=>{
    if(same(inp)&&confirmed<total)output.textContent=confirmed+' de '+total+' endereços conferidos em lotes confirmados…';
   });
   if(same(inp)){form.reset();clazz.value=inp.cid;clearRows();output.textContent=result.added+' novos; '+result.indexed+' vínculos anteriores regularizados; '+result.unchanged+' já registrados. Confirmação do servidor recebida.'}
  }catch(e){if(same(inp))output.textContent=e?.code?'O servidor não confirmou. Confira a lista novamente.':(e.message||'O servidor não confirmou.')}
  finally{busy=false}
 });
 async function refresh(){
  if(!current?.admin||busy||!clazz.value)return;const cid=clazz.value,uid=current.uid;
  clearRows();rows.append(create('p','Consultando o cadastro privado…'));
  try{
   const records=await listRoster(cid);
   if(current?.uid!==uid||clazz.value!==cid)return;
   clearRows();
   if(!records.length){rows.append(create('p','Nenhum e-mail registrado nesta turma.'));return}
   for(const record of records){
    const details=create('details'),summary=create('summary',record.email+(record.active?'':' · inativo'));
    details.append(summary,create('p',[record.name,record.registration].filter(Boolean).join(' · ')));
    if(record.issue){
     const names=(record.conflictingClasses||[]).map(id=>current.classes.find(c=>c.id===id)?.label||'outra turma');
     details.append(create('p',record.issue+(names.length?' ('+names.join(', ')+')':'')));
    }
    if(writableClass()){
     const editor=create('form'),[nameLabel,newName]=field('input','name-'+records.indexOf(record),'Nome (opcional)','text'),[regLabel,newReg]=field('input','registration-'+records.indexOf(record),'Matrícula (opcional)','text');
     newName.maxLength=120;newReg.maxLength=80;newName.value=record.name;newReg.value=record.registration;
     const action=(label,name)=>{const btn=create('button',label);btn.type='button';btn.dataset.action=name;return btn};
     const edit=action('Salvar metadados','edit'), state=action(record.active?'Desativar acesso':'Reativar acesso',record.active?'revoke':'reactivate');
     editor.append(nameLabel,newName,regLabel,newReg,edit,state);
     const [tl,t]=field('select','move-'+records.indexOf(record),'Transferir para');
     const term=current.classes.find(c=>c.id===cid)?.term;
     const other=current.classes.filter(c=>c.id!==cid&&c.term===term&&(!c.status||c.status==='active'));
     if(record.active&&other.length){
      const first=create('option','Selecione a turma de destino');first.value='';t.append(first);
      for(const c of other){const o=create('option',c.label||c.id);o.value=c.id;t.append(o)}
      editor.append(tl,t,action('Transferir','transfer'));
     }
     editor.addEventListener('submit',e=>e.preventDefault());
     editor.addEventListener('click',async e=>{
      const kind=e.target.dataset.action;if(!kind||busy||current?.uid!==uid||clazz.value!==cid)return;
      if(kind==='transfer'&&!t.value){output.textContent='Selecione a turma de destino.';return}
      if(kind!=='edit'&&!confirm(kind==='transfer'?'Confirma a transferência de turma sem apagar o histórico?':kind==='revoke'?'Desativar o acesso deste e-mail sem apagar o histórico?':'Reativar o acesso deste e-mail?'))return;
      busy=true;reset();for(const b of editor.querySelectorAll('button'))b.disabled=true;
      try{await manageRoster(cid,record.email,{action:kind,to:t.value,name:newName.value,registration:newReg.value});if(current?.uid===uid&&clazz.value===cid)output.textContent='Alteração confirmada no servidor.'}
      catch(err){if(current?.uid===uid&&clazz.value===cid)output.textContent=err?.code?'O servidor não confirmou a alteração.':err.message}
      finally{busy=false;for(const b of editor.querySelectorAll('button'))b.disabled=false}
      if(current?.uid===uid&&clazz.value===cid)await refresh();
     });
     details.append(editor);
    }
    rows.append(details);
   }
  }catch{if(current?.uid===uid&&clazz.value===cid)rows.replaceChildren(create('p','Não foi possível consultar o cadastro privado.'))}
 }
 show.addEventListener('click',refresh);
}
rosterPanel();

function refreshBooking(){const b=$('booking-open'),s=$('booking-status');if(!b||!s)return;const cfg=current?.config,url=cfg?.bookingUrl;const ok=current?.isStudent===true&&cfg?.bookingEnabled===true&&typeof url==='string'&&/^https:\/\/script\.google\.com\/(?:a\/macros\/fale\.ufal\.br\/s\/|macros\/s\/)[A-Za-z0-9_-]+\/exec$/.test(url);b.disabled=!ok;s.textContent=ok?'Selecione o formato e um horário livre. O acesso usa sua sessão atual.':'Agendamento ainda não disponível para esta conta ou oferta.'}
$('booking-open')?.addEventListener('click',async()=>{const b=$('booking-open');b.disabled=true;try{const fresh=await context();const url=fresh.config?.bookingUrl;if(!fresh.isStudent||fresh.config.bookingEnabled!==true||typeof url!=='string'||!/^https:\/\/script\.google\.com\/(?:a\/macros\/fale\.ufal\.br\/s\/|macros\/s\/)[A-Za-z0-9_-]+\/exec$/.test(url)||!auth.currentUser)throw Error('Agendamento não autorizado.');const actor=auth.currentUser.uid;const token=await auth.currentUser.getIdToken(true);if(auth.currentUser?.uid!==actor||fresh.uid!==actor)throw Error('A sessão mudou.');const form=document.createElement('form');form.method='POST';form.action=url;const x=document.createElement('input');x.type='hidden';x.name='token';x.value=token;form.append(x);document.body.append(form);form.submit();form.remove();}catch(_){refreshBooking();$('booking-status').textContent='Não foi possível confirmar a sessão. Volte ao início e tente novamente.'}});
window.addEventListener('hashchange',refreshBooking);watchAuth(()=>setTimeout(refreshBooking,1000));
