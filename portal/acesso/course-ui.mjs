import {openPrivateFiles} from '../live/files-bridge.mjs';
import {listCourseLessons,listCourseDrafts,saveCourseDraft,publishCourseDraft,findCourseDraftForImport} from './course-api.mjs';
import {downloadUrl,normalizeDraft,courseClassAllowed,decodeCourseHandoff} from './course-core.mjs';
const make=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
const labelState={prevista:'Prevista',ministrada:'Ministrada',pendente:'Pendente'};
const shortDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)?d.split('-').reverse().join('/'):null;
function anchor(text,href){
 const a=make('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function readingLink(row){
 try{
  const u=new URL(row.href);
  return u.protocol==='https:'&&!u.username&&!u.password?anchor(row.title+' ↗',u.href):null;
 }catch{return null}
}
export async function renderCourseLessons(container,{profile,cls,isCurrent=()=>true}){
 container.replaceChildren();
 if(profile?.config?.courseLessonsEnabled!==true||!cls||!['admin','historical','student'].includes(cls.role))return;
 const status=make('p','Consultando aulas publicadas.');status.setAttribute('role','status');
 container.append(status);
 try{
  const rows=await listCourseLessons(profile,cls);
  if(!isCurrent()||!container.contains(status))return;
  if(!rows.length){status.textContent='Não há aulas publicadas para esta turma.';return}
  for(const row of rows){
   const article=make('article');article.className='home-notice';
   const date=shortDate(row.date);
   const meta=make('p',date?[date,row.unit,labelState[row.state]].filter(Boolean).join(' · '):row.unit);meta.className='meta';
   const title=make('h2',row.title);
   const desc=make('p',row.description||(row.state==='pendente'?'Registro da aula pendente de atualização.':'Aula prevista.'));
   article.append(meta,title,desc);
   const url=row.downloadVerified===true&&row.state==='ministrada'&&downloadUrl(row.pdfId);
   if(url)article.append(anchor('Baixar slides (PDF) ↗',url));
   if(Array.isArray(row.readings)&&row.readings.length){
    const ul=make('ul');
    for(const read of row.readings){
     if(typeof read?.title!=='string'||!read.title)continue;
     const li=make('li');li.append(readingLink(read)??make('span',read.title));ul.append(li);
    }
    if(ul.childElementCount)article.append(make('h3','Leituras'),ul);
   }
   container.append(article);
  }
  status.remove();
 }catch{if(isCurrent()&&container.contains(status))status.textContent='Não foi possível consultar as aulas no servidor. Tente novamente.'}
}
function field(form,label,element){
 const el=make(element),l=make('label',label+' '); l.append(el);form.append(l);return el;
}
const option=(select,value,text)=>{const o=make('option',text);o.value=value;select.append(o)};
function button(text,type='button'){const b=make('button',text);b.type=type;return b}
function labelCheck(host,text){
 const box=make('input');box.type='checkbox';
 const label=make('label');label.append(box,' '+text);host.append(label);return box;
}
function adminModules(host,profile){
 const section=make('details');section.append(make('summary','Curso e leituras: registro das aulas'));
 const form=make('form'), term=field(form,'Oferta','select'), drafts=field(form,'Rascunho salvo','select');
 const scope=field(form,'Turma','select'), id=field(form,'Referência comum do encontro (ex.: saussure-01)','input');
 const date=field(form,'Data da aula','input'), time=field(form,'Horário de término real (Maceió)','input');
 date.type='date'; time.type='time';
 const state=field(form,'Estado','select');Object.entries(labelState).forEach(([v,t])=>option(state,v,t));
 const unit=field(form,'Unidade','input'), title=field(form,'Título','input');
 const description=field(form,'Conteúdos efetivamente ministrados','textarea');description.rows=5;
 const reading=field(form,'Leituras: um título por linha, com URL opcional após |','textarea');reading.rows=4;
 const pdf=field(form,'PDF final no Drive institucional (ID ou link restrito)','input');
 const original=field(form,'Original no Drive institucional (opcional)','input');
 const seed=field(form,'Importar metadados JSON de uma aula como rascunho (sem publicação)','textarea');seed.rows=4;
 const help=make('p','Planejamento não substitui o registro de conteúdos ministrados. Para turmas com datas ou conteúdos diferentes, use a mesma referência e salve a variante correspondente.');
 const importBtn=button('Preencher com JSON'), copy=button('Usar referência comum em outra turma'), save=button('Salvar rascunho','submit');
 copy.hidden=true;form.append(importBtn,copy,help,save);
 const below=make('fieldset');below.append(make('legend','Publicar rascunho salvo'));
 const targets=make('div');below.append(targets);
 const acl=labelCheck(below,'Conferi que o PDF final é o correto, o Drive está restrito e o endereço funciona nas contas autorizadas e falha nas não autorizadas.');
 const confirm=labelCheck(below,'Confirmo a publicação desta revisão para as turmas marcadas.');
 const publish=button('Publicar nas turmas marcadas');publish.className='primary';below.append(publish);below.hidden=true;
 const verifyPublish=button('Verificar PDF no Drive e publicar ↗');verifyPublish.className='primary';verifyPublish.textContent='Conferir permissões do PDF';verifyPublish.hidden=profile.config?.courseVerifyEnabled!==true;below.append(verifyPublish);
 const finalize=button('Publicar após conferência');finalize.className='primary';finalize.hidden=true;below.append(finalize);
 const aclPolicy=make('p','A publicação do PDF está bloqueada até a verificação de permissões do Drive ser habilitada.');aclPolicy.hidden=true;below.append(aclPolicy);
 verifyPublish.onclick=async()=>{if(busy||!stored||below.hidden||!confirm.checked){say('Confirme a publicação do rascunho salvo.');return}
  busyState(true);try{const targetIds=[...targets.querySelectorAll('input:checked')].map(x=>x.value);await openPrivateFiles('course',{payload:JSON.stringify({term:stored.term,scope:stored.scope,lessonId:stored.lessonId,revision:stored.revision,targetIds})})}
  catch(e){say(e.message||'Serviço indisponível.');busyState(false)}};
 const status=make('p');status.setAttribute('role','status');section.append(form,below,status);host.replaceChildren(section);
 const active=profile.classes.filter(c=>(c.status??'active')==='active'&&courseClassAllowed(profile.config,c));
 for(const t of [...new Set(active.map(c=>c.term))].sort().reverse())option(term,t,t);
 let stored=null,loaded=[],generation=0,busy=false;
 const alive=()=>host.contains(section);
 const say=t=>{if(alive())status.textContent=t};
 function scopes(){
  scope.replaceChildren();option(scope,'TODAS','TODAS (referência comum)');
  for(const c of active.filter(x=>x.term===term.value))option(scope,c.id,c.label||c.id);
 }
 function setDraft(d){
  stored=d?.revision?d:null;below.hidden=!stored;acl.checked=confirm.checked=false;
  const hasPdf=!!stored?.pdfId,auto=hasPdf&&profile.config?.courseVerifyEnabled===true;
  const manual=hasPdf&&!auto&&profile.config?.courseManualAclAllowed===true;
  verifyPublish.hidden=!auto;finalize.hidden=!auto;publish.hidden=hasPdf&&!manual;acl.parentElement.hidden=!manual;
  aclPolicy.hidden=!hasPdf||auto||manual;
  if(!d){id.value=date.value=time.value=unit.value=title.value=description.value=reading.value=pdf.value=original.value='';state.value='prevista'}
  else{
   scope.value=d.scope;id.value=d.lessonId;date.value=d.date;time.value=d.completedTime;
   state.value=d.state;unit.value=d.unit;title.value=d.title;description.value=d.description;
   reading.value=d.readings.map(x=>x.title+(x.href?' | '+x.href:'')).join('\n');pdf.value=d.pdfId;original.value=d.originalId;
  }
  id.readOnly=!!stored;scope.disabled=!!stored;
  copy.hidden=!stored||stored.scope!=='TODAS';
  targets.replaceChildren();
  if(stored){
   const cs=active.filter(c=>c.term===stored.term&&(stored.scope==='TODAS'||stored.scope===c.id));
   for(const c of cs){const check=labelCheck(targets,c.label||c.id);check.value=c.id;check.checked=true}
  }
 }
 async function load(){
  const nonce=++generation;setDraft(null);scopes();drafts.replaceChildren();option(drafts,'','Nova aula');
  if(!term.value){form.hidden=true;say('Não há oferta ativa disponível para este editor.');return}
  const selected=term.value;say('Consultando rascunhos no servidor.');
  try{
   const rows=await listCourseDrafts(profile,selected);if(nonce!==generation||!alive())return;
   loaded=rows;rows.forEach((r,i)=>option(drafts,String(i),r.date+' · '+r.title+' · '+r.scope));say('');
  }catch(e){if(nonce===generation)say(e.message||'Não foi possível carregar rascunhos.')}
 }
 function input(){
  return normalizeDraft({term:term.value,scope:scope.value,lessonId:id.value,date:date.value,completedTime:time.value,
   state:state.value,unit:unit.value,title:title.value,description:description.value,pdfId:pdf.value,originalId:original.value,
   readings:reading.value.split('\n').map(x=>x.trim()).filter(Boolean).map(line=>{
    const idx=line.indexOf('|');return idx<0?{title:line,href:''}:{title:line.slice(0,idx),href:line.slice(idx+1).trim()};
   })});
 }
 function dirty(){if(stored){below.hidden=true;confirm.checked=acl.checked=false}}
 form.addEventListener('input',e=>{if(![seed,term,drafts].includes(e.target))dirty()});
 term.onchange=()=>{if(!busy)void load()};
 drafts.onchange=()=>{if(!busy)setDraft(drafts.value===''?null:loaded[Number(drafts.value)])};
 copy.onclick=()=>{
  if(!stored||stored.scope!=='TODAS'||busy)return;
  const c=active.find(x=>x.term===stored.term);
  if(!c)return;
  setDraft({...stored,revision:0,scope:c.id,pdfId:'',originalId:''});
  drafts.value='';say('Variante preparada. Confira a turma, a data, o conteúdo e o acesso ao arquivo antes de salvar.');
 };
 importBtn.onclick=async()=>{
  if(busy)return;
  // A verified server lookup distinguishes a new record from an existing revision.
  // Import fills fields only; it never inherits the publication or Drive ACL confirms.
  busyState(true);
  try{
   const row=decodeCourseHandoff(seed.value);
   if(!active.some(x=>x.term===row.term))throw Error('Oferta não localizada.');
   if(row.scope!=='TODAS'&&!active.some(x=>x.term===row.term&&x.id===row.scope))throw Error('Turma fora da oferta.');
   const nonce=++generation;
   const [prior, rows]=await Promise.all([findCourseDraftForImport(profile,row),listCourseDrafts(profile,row.term)]);
   if(nonce!==generation||!alive())return;
   term.value=row.term;scopes();loaded=rows;drafts.replaceChildren();option(drafts,'','Rascunho importado');
   loaded.forEach((r,i)=>option(drafts,String(i),r.date+' · '+r.title+' · '+r.scope));
   setDraft(prior?{...row,revision:prior.revision}:row);below.hidden=true;
   seed.value='';
   say(prior?'Importação preparada sobre a revisão '+prior.revision+'. Confira as alterações antes de salvar uma nova versão. Nada foi gravado ou publicado.':'Metadados preenchidos. Confira a referência, turma e conteúdo antes de salvar. Nenhum dado foi gravado.');
  }catch(e){say(e.message||'Não foi possível conferir o rascunho no servidor.')}
  finally{busyState(false)}
 };
 function busyState(value){
  busy=value;save.disabled=publish.disabled=verifyPublish.disabled=finalize.disabled=term.disabled=drafts.disabled=importBtn.disabled=value;
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busyState(true);
  try{
   const result=await saveCourseDraft(profile,input(),stored?.revision??0);if(!alive())return;
   const nonce=++generation;
   loaded=loaded.filter(x=>x.term===result.term&&(x.scope!==result.scope||x.lessonId!==result.lessonId));
   loaded.push(result);drafts.replaceChildren();option(drafts,'','Nova aula');
   loaded.forEach((r,i)=>option(drafts,String(i),r.date+' · '+r.title+' · '+r.scope));drafts.value=String(loaded.length-1);
   if(nonce===generation){setDraft(result);say('Rascunho salvo e confirmado no servidor. Ainda não foi publicado.')}
  }catch(e){say(e.message||'Não foi possível confirmar a gravação.')}
  finally{busyState(false)}
 };
 finalize.onclick=async()=>{
  if(busy||!stored||below.hidden||!confirm.checked){say('Confirme a publicação do rascunho salvo.');return}
  busyState(true);
  try{
   const targetIds=[...targets.querySelectorAll('input:checked')].map(x=>x.value);
   const result=await publishCourseDraft(profile,{draft:stored,targetIds,verified:true});
   say(result.published.length?result.published.length+' turma(s) com publicação confirmada.':'Nenhuma publicação nova. Versões existentes preservadas.');
   confirm.checked=false;
  }catch(e){say(e.message||'Não foi possível confirmar a publicação.')}
  finally{busyState(false)}
 };
 publish.onclick=async()=>{
  if(busy||!stored||below.hidden||!confirm.checked){say('Confirme a publicação do rascunho salvo.');return}
  if(stored.pdfId&&(profile.config?.courseVerifyEnabled===true||profile.config?.courseManualAclAllowed!==true)){say('Use o fluxo autorizado de verificação das permissões.');return}
  busyState(true);
  try{
   const targetIds=[...targets.querySelectorAll('input:checked')].map(x=>x.value);
   const result=await publishCourseDraft(profile,{draft:stored,targetIds,aclConfirmed:acl.checked});
   say((result.published.length?result.published.length+' turma(s) com publicação confirmada. ':'Nenhuma publicação nova. ')+(result.preserved.length?result.preserved.length+' versão(ões) existente(s) preservada(s).':''));
   confirm.checked=false;acl.checked=false;
  }catch(e){say(e.message||'Não foi possível confirmar a publicação.')}
  finally{busyState(false)}
 };
 void load();
}
export function renderCourseAdmin(container,{profile}){
 container.replaceChildren();
 if(profile?.admin&&profile.config?.courseLessonsEnabled===true)adminModules(container,profile);
}
