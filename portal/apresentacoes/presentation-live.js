import {peerResultStatus} from './peer-core.mjs';
import * as peer from './peer-store.mjs';
import {openPrivateFiles} from '../live/files-bridge.mjs';
import * as svc from './presentation-firebase.js';
import {remaining,toCsv,validId,presentationClasses,presentationTargets,externalDeliveryLink} from './presentation-core.mjs';
const stage=document.querySelector('#stage'),nav=document.querySelector('#nav'),logout=document.querySelector('#logout');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(value,label,current)=>'<option value="'+esc(value)+'"'+(current===value?' selected':'')+'>'+esc(label)+'</option>';
const id=(route,...parts)=>[route,...parts.map(encodeURIComponent)].join('/');
const link=(route,label)=>'<a class="secondary" href="#'+esc(route)+'">'+esc(label)+' ↗</a>';
const button=(label,key,primary=false,off=false)=>'<button type="button" id="'+key+'" class="'+(primary?'primary':'secondary')+'"'+(off?' disabled':'')+'>'+esc(label)+'</button>';
let ctx=null,activeView=null,epoch=0,unsub=null,serverClock=null;
const heading=(h,m='')=>(m?'<p class="meta">'+esc(m)+'</p>':'')+'<h1 class="long" aria-label="'+esc(h)+'"><span class="cut" data-word="'+esc(h)+'">'+esc(h)+'</span></h1>';
function set(markup,cls=''){
 let section=stage.firstElementChild;
 if(cls==='projection'&&section===document.fullscreenElement&&section?.classList.contains('projection'))section.innerHTML=markup;
 else stage.innerHTML='<section class="module-screen '+cls+'">'+markup+'</section>';
 stage.setAttribute('aria-busy','false');
}
const grid=(left,right)=>'<div class="module-grid"><div>'+left+'</div><div>'+right+'</div></div>';
const actions=(...a)=>'<div class="module-actions">'+a.join('')+'</div>';
const notice='<p id="status" class="module-status" role="status" aria-live="polite"></p>';
function tell(message){const s=document.querySelector('#status');if(s)s.textContent=message;}
function go(h){if(location.hash==='#'+h)render();else location.hash=h;}
function fail(e){console.warn('Apresentações:',e?.code||'blocked');return (e?.code==='permission-denied'?'Operação não autorizada, ou a janela já foi encerrada.':e?.code==='unavailable'?'Sem confirmação do servidor. Verifique sua conexão.':e?.message||'Não foi possível concluir.');}
function action(el,fn){
 if(!el)return;
 el.addEventListener('click',async()=>{
  if(el.disabled)return;
  el.disabled=true;tell('Aguardando confirmação do servidor…');
  try{await fn();}catch(e){tell(fail(e));}finally{if(el.isConnected)el.disabled=false;}
 });
}
const bind=(key,fn)=>action(document.getElementById(key),fn);
function form(key,fn){
 document.getElementById(key)?.addEventListener('submit',async e=>{
  e.preventDefault();
  const f=e.currentTarget,data=new FormData(f),b=f.querySelector('[type=submit]');
  b.disabled=true;tell('Aguardando confirmação do servidor…');
  try{await fn(data);}catch(err){tell(fail(err));}finally{if(b.isConnected)b.disabled=false;}
 });
}
function csv(rows,name){
 const address=URL.createObjectURL(new Blob([toCsv(rows)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=address;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(address),500);
}
const classes=()=>ctx?.classes??[];
const student=c=>ctx?.activeClassId===c&&classes().some(x=>x.id===c&&x.role==='student');
const historyAccess=c=>classes().some(x=>x.id===c&&(!x.role||['student','historical'].includes(x.role)));
const scope=(c,a)=>ctx?.admin||ctx?.roles?.[c]?.activityIds?.includes(a);
const projection=c=>ctx?.admin||classes().some(x=>x.id===c&&x.role==='projector')||ctx?.roles?.[c]?.projector===true;
const classLabel=c=>classes().find(x=>x.id===c)?.label??'Turma autorizada';
const classList=()=>classes().filter(x=>!x.role||['student','admin'].includes(x.role));
const labels=a=>(a.mode==='group'?'Em grupo':'Individual')+' · '+(a.kind==='oral'?'Apresentação em sala':'Entrega de conteúdo')+(a.date?' · '+a.date.split('-').reverse().join('/'):'');
function index(rows){return rows.length?'<div class="module-index">'+rows.join('')+'</div>':'<div class="empty">Não há nenhuma atividade prevista no momento.</div>';}
function row(a,dest,extra=''){return '<div><div><strong>'+esc(a.name)+'</strong><small>'+esc(labels(a))+(a.published?'':' · RASCUNHO')+'</small></div>'+link(dest,'Abrir')+extra+'</div>';}
function navSet(){
 if(!ctx){nav.replaceChildren();return;}
 if(ctx.prepareOnly){nav.innerHTML='<a href="#admin">Professor · preparação</a>';return;}
 const items=[['landing','Apresentações']];
 if(classes().some(x=>historyAccess(x.id)))items.push(['mine','Minhas apresentações']);
 if(ctx.admin)items.push(['admin','Professor']);else if(Object.values(ctx.roles??{}).some(x=>x.activityIds?.length))items.push(['grading','Monitoria']);
 if(!ctx.admin)for(const x of classes().filter(y=>projection(y.id)))items.push([id('project',x.id),'Projeção']);
 nav.innerHTML=items.map(([dest,label])=>'<a href="#'+esc(dest)+'">'+esc(label)+'</a>').join('');
}
function blocked(message,signin=false){
 set(heading('APRESENTAÇÕES')+grid('<p>'+esc(message)+'</p>',actions(signin?button('Entrar com Google','login',true):link('landing','Voltar'))+notice));
 if(signin)bind('login',()=>svc.login());
}
async function render(){
 const version=++epoch; if(unsub){unsub();unsub=null;} serverClock=null;
 let [view,c,a]=location.hash.slice(1).split('/');view||='landing';
 if(view!=='project'&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 if(!ctx)return;
 for(const x of nav.querySelectorAll('a'))if(x.hash.slice(1).split('/')[0]===view)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');
 try{
  if(c&&!validId(c)||a&&a!=='new'&&!validId(a))throw Error('Endereço inválido.');
  if(ctx.prepareOnly){if(view==='prepare-import'&&ctx.admin)return prepareImport();if(view==='landing'||view==='admin')return await landing(version,true);if(view==='edit'&&ctx.admin&&presentationClasses(ctx).some(x=>x.id===c))return await editor(version,c,a);blocked('Somente os rascunhos docentes estão disponíveis.');return;}
  if(view==='landing')return await landing(version, false);
  if(view==='mine')return await mine(version);
  if(view==='admin'&&ctx.admin)return await landing(version,true);
  if(view==='edit'&&ctx.admin)return await editor(version,c,a);
  if(view==='grading'&&((c&&a&&scope(c,a))||!c))return await grading(version,c,a);
  if(view==='activity'&&student(c))return await activity(version,c,a);
  if(view==='topics'&&student(c))return await choose(version,c,a);
  if(view==='submit'&&student(c))return await submission(version,c,a);
  if(view==='peer'&&student(c))return await peerStudent(version,c,a);
  if(view==='offer-reservations'&&ctx.admin)return offerReservations(version,c,a);
  if(view==='peer-admin'&&ctx.admin)return await peerAdmin(version,c,a);
  if(view==='control'&&ctx.admin)return liveView(version,view,c,a);
  if(view==='project'&&projection(c))return liveView(version,view,c);
  if(view==='rate'&&!c){
   const c=ctx?.activeClassId;
   if(c&&student(c))return liveView(version,view,c);
   blocked('Não há turma ativa associada a esta conta.');
   return;
  }
  if(view==='rate'&&student(c))return liveView(version,view,c);
  if(view==='results'&&ctx.admin)return await resultView(version,c);
  blocked('Não há autorização para esta tela.');
 }catch(e){if(version===epoch)blocked(fail(e));}
}
async function landing(v,admin){
 const cs=ctx.prepareOnly?presentationClasses(ctx):classList().filter(x=>admin||student(x.id));
 const results=await Promise.all(cs.map(async c=>({c,activities:await svc.activities(c.id,{admin})})));
 if(v!==epoch)return;
 const modules=results.map(({c,activities})=>{
  const rows=activities.map(a=>{
   const extra=admin&&!ctx.prepareOnly?link(id(a.kind==='oral'?'control':'grading',c.id,a.id),a.kind==='oral'?'Sessão':'Entregas')+(a.peerReviewCount>0?link(id('peer-admin',c.id,a.id),'Avaliações por pares'):'')+link(id(a.reservationScope==='offer'?'offer-reservations':'grading',c.id,a.id),'Reservas'):'';
   return row(a,id(admin?'edit':'activity',c.id,a.id),extra);
  });
  return '<h2>'+esc(classLabel(c.id))+'</h2>'+index(rows)+(admin||!activities.some(x=>x.kind==='oral')?'':actions(link(id('rate',c.id),'Avaliação ao vivo')));
 }).join('')||(ctx.prepareOnly?'<p>Nenhuma oferta vigente configurada. A importação de AV1 e AV2 ficará disponível quando as duas turmas ativas forem definidas. Nada será publicado.</p>':'<p>Nenhuma turma ativa.</p>');
 const task=admin?[...presentationClasses(ctx).slice(0,1).map(x=>link(id('edit',x.id,'new'),'Nova atividade')),...(ctx.prepareOnly?[link('prepare-import','Importar AV1 e AV2 (rascunhos)')]:[])]:[link('mine','Minhas apresentações')];
 set(heading(admin?'ATIVIDADES':'APRESENTAÇÕES',admin?'ÁREA DOCENTE':'ATIVIDADES DA DISCIPLINA')+
  grid('<h2>'+(admin?'Gerenciar atividades':'Atividades da disciplina')+'</h2><p>'+ (ctx.prepareOnly?'PREPARAÇÃO DOCENTE PRIVADA · Nenhum acesso discente. Somente rascunhos; a publicação permanece indisponível.':'Somente atividades publicadas são exibidas aos estudantes.')+'</p>'+actions(...task)+notice,modules));
}
function prepareImport(){
 if(presentationClasses(ctx).length!==2){set(heading('IMPORTAR AV1 E AV2','PREPARAÇÃO PRIVADA')+grid('<h2>Aguardando oferta vigente</h2><p>O importador está pronto. Configure duas turmas ativas da oferta no Portal para importar os rascunhos. Nesta situação não é feita nenhuma gravação nem publicação.</p>',actions(link('admin','Voltar'))));return;}
 set(heading('IMPORTAR AV1 E AV2','PREPARAÇÃO PRIVADA')+grid('<p>Importe o pacote docente selecionado, sem publicar. O catálogo 383 artigos é compartilhado pelas duas turmas; AV2 usa 51 perguntas por turma. Nenhum dado de aluno é importado. Datas permanecem em aberto.</p><form id="prepare-import"><label class="field"><span>Pacote JSON</span><input name="file" type="file" accept=".json,application/json" required></label><button class="primary" type="submit">Criar rascunhos ↗</button></form>'+notice,actions(link('admin','Voltar'))));
 form('prepare-import',async f=>{const file=f.get('file');if(!file||file.size>1024*1024)throw Error('Pacote inválido.');const bundle=JSON.parse(await file.text());if(!confirm('Criar os dois rascunhos nas duas turmas da oferta vigente, sem publicar?'))return;await svc.importPreparationBundle(bundle);go('admin')});
}
async function offerReservations(v,c,a){
 const [acts,rows]=await Promise.all([svc.activities(c,{ids:[a]}),svc.deliveryRows(c,a)]);if(v!==epoch)return;
 const x=acts[0];if(x?.reservationScope!=='offer')throw Error('Atividade indisponível.');
 set(heading('RESERVAS AV1','DOCENTE')+'<p>Para cancelar uma escolha, retire previamente a publicação das duas turmas. A reserva só pode ser cancelada se não houve entrega nem distribuição.</p>'+index(rows.map((r,i)=>'<div><div><strong>'+esc(r.reservation.topic)+'</strong><small>'+esc(r.participants.map(m=>m.name).join(', '))+'</small></div>'+(!x.published&&!x.locked&&!r.submission?button('Cancelar reserva','cancel-offer-'+i):'')+'</div>'))+actions(link('admin','Voltar'))+notice);
 rows.forEach((r,i)=>bind('cancel-offer-'+i,async()=>{const reason=prompt('Motivo do cancelamento (registro privado)');if(reason){await svc.cancelReservation(c,a,r.reservation.id,reason);render()}}));
}
async function activeData(v,c,a,includeCatalog=false){
 const [all,cl]=await Promise.all([svc.activities(c),svc.ownClaim(c,a)]);
 if(v!==epoch)return null;
 const activity=all.find(x=>x.id===a);
 if(!activity)throw Error('Atividade indisponível.');
 const t=activity.reservationScope==='offer'&&!includeCatalog?(cl?[await svc.ownTopic(c,a,cl.topicId)].filter(Boolean):[]):activity.commonDelivery?(cl?[{id:cl.topicId,label:'Trabalho individual',position:0}]:[]):await svc.topics(c,a);
 if(v!==epoch)return null;
 return {activity,topics:t.sort((x,y)=>x.position-y.position),claim:cl};
}
async function activity(v,c,a){
 const d=await activeData(v,c,a);if(!d)return;
 const x=d.activity,t=d.topics.find(y=>y.id===d.claim?.topicId);
 const group=d.claim&&x.mode==='group'&&d.claim.role==='owner';
 const review=x.peerReviewCount>0&&ctx.config?.peerDeliveryEnabled===true?await peer.ownPeers(c,a):null;if(v!==epoch)return;
 set(heading('ATIVIDADE',labels(x))+grid('<h2>'+esc(x.name)+'</h2><p>'+esc(x.instructions)+'</p>'+(t?'<div class="notice"><strong>Seu tópico</strong><p>'+esc(t.label)+'</p><p>Alterações somente pelo professor.</p></div>':'')+actions(t?(x.kind==='delivery'?link(id('submit',c,a),'Entregar trabalho'):link(id('rate',c),'Acompanhar sessão')):(x.commonDelivery?button('Entregar trabalho','common-delivery',true):link(id('topics',c,a),'Selecionar tópico')),(review?link(id('peer',c,a),'Avaliar trabalhos'):''),link('landing','Voltar')), '<div class="empty"><h2>Orientações</h2><p>'+ (x.commonDelivery?'A atividade é individual, com uma entrega por estudante.':'A reserva é exclusiva para cada atividade.')+'</p>'+(review?'<h2>Minha atividade</h2><p>'+ (review.delivered?'Entrega confirmada':'Entrega pendente')+'</p><p>'+ (review.progress?review.progress.given+' / '+review.progress.required+' avaliações realizadas':x.peerReviewCount+' avaliações obrigatórias após distribuição')+'</p><p>'+ (review.delivered&&review.progress?.complete?'Atividade cumprida. Consulte o histórico após a liberação.':'Atividade ainda não cumprida.')+'</p>':'')+''+(group?button('Gerar convite de uso único','invite',true)+'<p>Envie o código apenas ao integrante que deve confirmar sua participação.</p>':'')+'</div>'+notice));
 if(x.commonDelivery&&!d.claim)bind('common-delivery',async()=>{await svc.reserveCommon(c,a);go(id('submit',c,a))});
 if(group)bind('invite',async()=>tell('Código de uso único: '+await svc.createInvite(c,a,t.id)));
}
async function choose(v,c,a){
 const d=await activeData(v,c,a,true);if(!d)return;
 if(d.claim){go(id('activity',c,a));return;}
 const x=d.activity;if(x.commonDelivery){go(id('activity',c,a));return;}
 set(heading('TÓPICOS',x.name)+grid('<h2>Selecione seu tópico</h2><p>O tópico ficará indisponível para os demais.</p>'+(x.mode==='group'?'<form id="join"><label class="field"><span>Convite de grupo</span><input name="code" required autocomplete="off"></label><button type="submit" class="secondary">Confirmar participação ↗</button></form>':'')+notice, '<label class="field"><span>Filtrar tópicos</span><input id="search"></label><div id="topics"></div>'+actions(link(id('activity',c,a),'Voltar'))));
 const search=document.querySelector('#search'),rows=document.querySelector('#topics');
 const draw=()=>{
  const q=search.value.trim().toLocaleLowerCase('pt-BR');
  rows.innerHTML=index(d.topics.filter(t=>[t.label,t.doi,t.year,...(t.authors??[])].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR').includes(q)).map(t=>'<div><div><strong>'+esc(t.label)+'</strong>'+(t.doi?'<small>'+esc((t.authors??[]).join('; '))+' · <a href="'+esc(t.url)+'" target="_blank" rel="noopener noreferrer">Ler artigo ↗</a></small>':'')+'<small>'+(t.taken?'Reservado':'Disponível')+'</small></div>'+button('Reservar','t-'+t.id,false,t.taken)+'</div>'));
  for(const t of d.topics)bind('t-'+t.id,async()=>{
   if(!confirm('Confirmar a reserva de '+t.label+'?')){tell('Reserva não alterada.');return;}
   await svc.reserve(c,a,t.id);go(id('activity',c,a));
  });
 };
 draw();search.addEventListener('input',draw);
 form('join',async f=>{await svc.joinGroup(c,a,String(f.get('code')).trim());go(id('activity',c,a));});
}
async function submission(v,c,a){
 const d=await activeData(v,c,a);if(!d)return;
 if(!d.claim||d.activity.kind!=='delivery')throw Error('Selecione seu tópico antes de entregar.');
 const t=d.claim.topicId,s=await svc.ownSubmission(c,a,t);if(v!==epoch)return;
 const x=d.activity;
 if(s?.destination==='drive-public'){
  const recorded=s.submittedAt?.toDate?.(), when=recorded&&!Number.isNaN(+recorded)?recorded.toLocaleString('pt-BR',{timeZone:'America/Maceio'}):'';
  set(heading('ENTREGA',x.name)+grid('<h2>'+esc(x.name)+'</h2><p>'+esc(x.instructions)+'</p>'+actions(link(id('activity',c,a),'Voltar')),'<div class="notice"><h2>Entrega registrada</h2><p>O PDF permanece no seu Google Drive. Mantenha o acesso e o conteúdo até o fim da avaliação.</p>'+(when?'<p>Registro no servidor: '+esc(when)+' (Maceió)</p>':'')+'<p>SHA-256: <span style="overflow-wrap:anywhere">'+esc(s.sha256)+'</span></p></div>'));return;
 }
 if(!s&&ctx.config?.publicDrivePdfEnabled===true&&x.format!=='link'){
  const links=x.format==='both'?'<h2>Entregar vídeo por link</h2><form id="public-other-link"><label class="field"><span>Link HTTPS</span><input name="link" type="url" required maxlength="2048"></label><label class="check"><input type="checkbox" name="restricted" required> Confirmei o acesso durante a avaliação.</label><p>Para PDF, use exclusivamente o Google Drive.</p><button type="submit" class="primary">Registrar link ↗</button></form>':'';
  set(heading('ENTREGAR TRABALHO',x.name)+grid('<h2>'+esc(x.name)+'</h2><p>'+esc(x.instructions)+'</p>'+actions(link(id('activity',c,a),'Voltar')),'<h2>PDF no Google Drive</h2><p>Compartilhe o arquivo como «Qualquer pessoa com o link — Leitor». O portal confere o acesso e a integridade do PDF antes de registrar a entrega.</p>'+actions(button('Conferir e entregar PDF ↗','public-drive-delivery',true))+links+notice));
  bind('public-drive-delivery',()=>openPrivateFiles('public-delivery',{classId:c,activityId:a,topicId:t}));
  form('public-other-link',async f=>{const url=externalDeliveryLink(String(f.get('link')));if(/^https:\/\/(?:drive|docs)\.google\.com\//.test(url))throw Error('Use a entrega de PDF pelo Google Drive.');const saved=await svc.submit(c,a,t,{destination:'external',format:'link',link:url,confirmRestricted:f.has('restricted')});if(!saved)throw Error('Sem confirmação da entrega.');render()});return;
 }
 if(!s&&x.peerReviewCount>0){
  const pdf=x.format!=='link',external=x.format!=='pdf',canPdf=pdf&&ctx.config?.directPdfEnabled===true&&ctx.config?.filesServiceUrl&&ctx.config?.peerPrivateViewerEnabled===true;
  const intro='<h2>'+esc(x.name)+'</h2><p>'+esc(x.instructions)+'</p><p>Seu trabalho ficará disponível somente aos avaliadores designados durante o prazo. As notas e comentários serão registrados aqui no portal.</p>'+actions(link(id('activity',c,a),'Voltar'));
  const upload=pdf?'<h2>Enviar PDF</h2><p>Envie o PDF diretamente (até 10 MiB). Se estiver no Google Drive ou no Docs, exporte-o como PDF. Não compartilhe o original com os avaliadores.</p>'+actions(button('Enviar PDF ↗','peer-upload',true,!canPdf))+(!canPdf?'<p>O envio privado ainda está indisponível. Procure o docente.</p>':''):'';
  const links=external?'<h2>Entregar por link</h2><form id="peer-link-delivery"><label class="field"><span>Link HTTPS do vídeo ou arquivo externo</span><input name="link" type="url" required maxlength="2048"></label><label class="check"><input type="checkbox" name="restricted" required> Confirmei que o material abre em janela anônima, sem login, senha ou pedido de autorização.</label><p>O portal não controla permissões ou registros de acesso de serviços externos. Para arquivos Google, utilize o envio privado de PDF quando permitido nesta atividade.</p><button class="primary" type="submit">Registrar entrega ↗</button></form>':'';
  set(heading('ENTREGA',x.name)+grid(intro,upload+links+notice));
  bind('peer-upload',async()=>{await openPrivateFiles('delivery',{classId:c,activityId:a,topicId:t})});
  form('peer-link-delivery',async f=>{const url=externalDeliveryLink(String(f.get('link')));if(/^https:\/\/(?:drive|docs)\.google\.com\//.test(url))throw Error('Envie o PDF pelo portal; não use link direto do Google Drive ou Docs.');const saved=await svc.submit(c,a,t,{destination:'external',format:'link',link:url,confirmRestricted:f.has('restricted')});if(!saved)throw Error('Sem confirmação da entrega.');render()});
  return;
 }
 set(heading('ENTREGA',x.name)+grid('<h2>'+esc(d.topics.find(y=>y.id===t)?.label)+'</h2><p>'+esc(x.instructions)+'</p>'+actions(link(id('activity',c,a),'Voltar')),s?'<div class="notice"><h2>Registro de entrega confirmado</h2><p>O portal registrou a referência; o arquivo permanece no '+(s.destination==='sigaa'?'SIGAA':s.destination==='external'?'serviço de origem':'Drive')+'.</p><p>'+esc(s.reference||'Acesso aos avaliadores conforme as permissões do arquivo.')+'</p></div>':'<form id="delivery"><label class="field"><span>Formato</span><select name="format">'+(x.format!=='link'?opt('pdf','PDF'): '')+(x.format!=='pdf'?opt('link','Link'): '')+'</select></label><label class="field"><span>Destino</span><select name="destination" id="destination">'+opt('drive','Arquivo ou link restrito no Drive')+(x.format!=='pdf'?opt('external','Link de vídeo ou arquivo'):'')+(x.peerReviewCount>0?'':opt('sigaa','Entrega já realizada no SIGAA'))+'</select></label><div id="drive-fields"><p>Para PDF, prefira o envio direto. Para arquivos e vídeos, cole o link correspondente. O material deve ficar acessível aos avaliadores durante o prazo de avaliação.</p><p><a class="secondary" href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener noreferrer">Abrir Drive em outra aba ↗</a></p><label class="field"><span>Link restrito do arquivo</span><input type="url" name="link" placeholder="https://…" required></label><label class="check"><input type="checkbox" name="restricted" required> O material pode ser acessado pelos avaliadores autorizados. Para arquivos privados, use permissões restritas; vídeos externos podem ser não listados.</label><p>Não publique arquivos privados. Vídeos não listados podem ser acessados por quem obtiver o link. A conferência de acesso precede a distribuição.</p></div><div hidden id="reference"><p><a class="secondary" href="https://sigaa.sig.ufal.br/" target="_blank" rel="noopener noreferrer">Abrir SIGAA em outra aba ↗</a></p><label class="field"><span>Referência da entrega já realizada no SIGAA</span><input name="reference" maxlength="240" disabled></label></div><button class="primary" type="submit">Registrar entrega ↗</button>'+notice+'</form>'));
 if(!s&&x.format!=='link'&&ctx.config?.directPdfEnabled===true&&ctx.config?.filesServiceUrl){
  const direct=document.createElement('button');direct.type='button';direct.className='primary';direct.textContent='Enviar PDF diretamente ↗';
  direct.onclick=async()=>{direct.disabled=true;try{await openPrivateFiles('delivery',{classId:c,activityId:a,topicId:t})}catch(e){tell(fail(e));direct.disabled=false}};
  document.querySelector('#delivery')?.prepend(direct);
 }
 const select=document.querySelector('#destination');
 if(select)select.onchange=()=>{
  const drive=select.value!=='sigaa',driveFields=document.querySelector('#drive-fields'),reference=document.querySelector('#reference');
  driveFields.hidden=!drive;reference.hidden=drive;
  for(const input of driveFields.querySelectorAll('input'))input.disabled=!drive;
  const field=reference.querySelector('input');field.disabled=drive;field.required=!drive;
  const format=document.querySelector('#delivery [name=format]');if(select.value==='external'){format.value='link';if(format.value!=='link')tell('Esta atividade aceita somente PDF.');}
 };
 form('delivery',async f=>{const ret=await svc.submit(c,a,t,{destination:f.get('destination'),format:f.get('format'),reference:f.get('reference'),link:f.get('link'),confirmRestricted:f.has('restricted')});if(!ret)throw Error('Sem confirmação da entrega.');render();});
}
async function editor(v,c,a){
 const writable=presentationClasses(ctx);
 if(!writable.some(x=>x.id===c))throw Error('Turma não autorizada.');
 const creating=a==='new',x=creating?{kind:'oral',mode:'individual',format:'both',seconds:180,ratingSeconds:30,peer:true,scope:[c]}:(await svc.activities(c,{admin:true})).find(y=>y.id===a);
 if(!x)throw Error('Atividade indisponível.');
 const offer=x.reservationScope==='offer';
 const topics=creating||x.commonDelivery||offer?[]:(await svc.topics(c,a)).sort((l,r)=>l.position-r.position);if(v!==epoch)return;
 set(heading('CONFIGURAÇÃO','ÁREA DOCENTE')+'<form id="editor">'+grid(
 '<label class="field"><span>Nome da atividade</span><input name="name" maxlength="180" required value="'+esc(x.name)+'"></label><label class="field"><span>Tipo de atividade</span><select name="kind">'+opt('oral','Apresentação em sala',x.kind)+opt('delivery','Entrega de conteúdo',x.kind)+'</select></label><label class="field"><span>Modalidade</span><select name="mode">'+opt('individual','Individual',x.mode)+opt('group','Em grupo',x.mode)+'</select></label><label class="field"><span>Data da apresentação ou prazo da entrega (até o fim do dia, em Maceió)</span><input type="date" name="date" value="'+esc(x.date)+'"></label><label class="field"><span>Orientações e critérios</span><textarea required name="instructions" maxlength="6000">'+esc(x.instructions)+'</textarea></label>',
 '<label class="field"><span>Turmas</span><select name="scope"'+(creating?'':' disabled')+'>'+[opt('TODAS','TODAS as turmas ativas da oferta',creating||x.scope.length>1?'TODAS':c),...writable.map(y=>opt(y.id,classLabel(y.id),!creating?c:null))].join('')+'</select></label><label class="field"><span>Tópicos elegíveis, um por linha (vazio para entrega individual comum com avaliação por pares)</span><textarea name="topics"'+(offer?' disabled aria-label="Catálogo global: não editável neste formulário"':'')+'>'+esc(topics.map(t=>t.label).join('\n'))+'</textarea></label><div class="field-row" id="oral-settings"><label class="field"><span>Duração da apresentação (segundos)</span><input type="number" name="seconds" min="60" max="1800" required value="'+x.seconds+'"></label><label class="field"><span>Avaliação (segundos)</span><input type="number" name="rating" min="10" max="300" required value="'+x.ratingSeconds+'"></label></div><label class="check"><input type="checkbox" name="peer"'+((x.kind==='delivery'?x.peerReviewCount>0:x.peer)?' checked':'')+'> Avaliação por pares</label><div id="peer-delivery-settings"><label class="field"><span>Avaliações obrigatórias por estudante (entregas individuais)</span><input name="peerCount" type="number" min="1" max="10" value="'+esc(x.peerReviewCount||3)+'"></label><label class="field"><span>Prazo de avaliação (até o fim do dia, Maceió)</span><input name="peerDate" type="date" value="'+esc(x.peerDeadline?new Date(x.peerDeadline.toMillis()-4*3600000).toISOString().slice(0,10):'')+'"></label></div><label class="field"><span>Formato de entrega</span><select name="format">'+opt('both','PDF e/ou link',x.format)+opt('pdf','PDF',x.format)+opt('link','Link',x.format)+'</select></label>')+
 actions('<button type="submit" class="primary">Salvar atividade ↗</button>',!creating&&!ctx.prepareOnly?button(x.published?'Retirar da página':'Publicar atividade','publish'):'',link('admin','Voltar'))+notice+'</form>');
 const editorForm=document.querySelector('#editor'),settings=document.querySelector('#peer-delivery-settings');
 const updatePeer=()=>{const oral=editorForm.elements.kind.value==='oral';settings.hidden=oral||!editorForm.elements.peer.checked;document.querySelector('#oral-settings').hidden=!oral;};editorForm.elements.kind.addEventListener('change',updatePeer);editorForm.elements.peer.addEventListener('change',updatePeer);updatePeer();
 form('editor',async f=>{
  const scope=presentationTargets(ctx,creating?f.get('scope'):x.scope);
  const date=f.get('date');
  const peerDate=f.get('peerDate');if(peerDate&&(!Number.isFinite(Date.parse(peerDate+'T00:00:00Z'))||new Date(peerDate+'T00:00:00Z').toISOString().slice(0,10)!==peerDate))throw Error('Data de avaliação inválida.');if(!ctx.prepareOnly&&f.get('kind')==='delivery'&&f.has('peer')&&ctx.config?.peerDeliveryEnabled!==true)throw Error('Avaliação de entregas ainda não habilitada.');
  const input={peerReviewCount:Number(f.get('peerCount')),peerDeadlineMillis:peerDate?Date.parse(peerDate+'T23:59:59.999-03:00')+1:null,name:f.get('name'),instructions:f.get('instructions'),kind:f.get('kind'),mode:f.get('mode'),format:f.get('format'),seconds:Number(f.get('seconds')),ratingSeconds:Number(f.get('rating')),peer:f.has('peer'),date,deadlineMillis:date?Date.parse(date+'T23:59:59.999-03:00')+1:null,topics:String(f.get('topics')??'').split('\n').map(y=>y.trim()).filter(Boolean)};
  const saved=await svc.saveActivity(scope,input,{id:creating?null:a});go(id('edit',scope[0],saved));if(!creating)tell('Atividade salva.');
 });
 if(!creating&&!ctx.prepareOnly)bind('publish',async()=>{if(!confirm(x.published?'Retirar esta atividade da página?':'Disponibilizar esta atividade às turmas selecionadas?')){tell('Publicação não alterada.');return;}await svc.setPublished(x.scope,a,!x.published);render();});
}
async function grading(v,c,a){
 if(!c||!a){
  const staff=Object.entries(ctx.roles??{}).filter(([,r])=>r.activityIds?.length),sets=await Promise.all(staff.map(async ([key,r])=>[key,await svc.activities(key,{ids:r.activityIds})]));
  if(v!==epoch)return;
  set(heading('ENTREGAS','MONITORIA')+index(sets.flatMap(([key,items])=>items.map(x=>row(x,id('grading',key,x.id))))));
  return;
 }
 const [activities,rows]=await Promise.all([svc.activities(c,{ids:[a]}),svc.deliveryRows(c,a)]);if(v!==epoch)return;
 const x=activities[0];if(!x)throw Error('Atividade indisponível.');
 if(x.peerReviewCount>0){if(ctx.admin)return peerAdmin(v,c,a);set(heading('ENTREGAS')+'<p>Esta atividade é avaliada pelos pares. A gestão dos resultados é docente.</p>'+actions(link('grading','Voltar')));return;}
 set(heading(x.kind==='delivery'?'ENTREGAS':'RESERVAS','DOCENTE / MONITORIA')+'<h2>'+esc(x.name)+'</h2><div class="module-table"><table><thead><tr><th>Estudante / grupo</th><th>Tópico</th><th>Entrega</th><th>Devolutiva</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><td>'+esc(r.participants.map(m=>m.name).join(', '))+'</td><td>'+esc(r.reservation.topic)+'</td><td>'+(r.submission?(r.submission.destination==='drive-public'?button('Conferir e abrir PDF','public-admin-pdf-'+i):r.submission.link?'<a target="_blank" rel="noopener noreferrer" href="'+esc(r.submission.link)+'">Abrir link restrito</a>':esc(r.submission.reference)): 'Pendente')+'</td><td>'+(r.review?.confirmed?'Devolutiva confirmada':r.submission?'<form id="review-'+i+'"><label>Nota <input name="grade" type="number" min="0" max="10" step=".1" required value="'+esc(r.review?.grade)+'"></label><label class="field"><span>Devolutiva</span><textarea name="note" maxlength="3000">'+esc(r.review?.note)+'</textarea></label><button type="submit" class="secondary">Salvar devolutiva</button></form>':'—')+(ctx.admin&&r.review&&!r.review.confirmed?button('Confirmar e liberar','release-'+i):'')+(ctx.admin&&!r.submission&&!x.published?button('Cancelar reserva','cancel-'+i):'')+'</td></tr>').join('')+'</tbody></table></div>'+actions(ctx.admin?button('Baixar CSV','csv',true):'',link(ctx.admin?'admin':'grading','Voltar'))+'<p>Exportação privada, sem integração com o SIGAA. Confira nomes e matrículas na fonte oficial.</p>'+notice);
 rows.forEach((r,i)=>{
  if(r.submission?.destination==='drive-public')bind('public-admin-pdf-'+i,()=>openPrivateFiles('public-admin-view',{classId:c,activityId:a,topicId:r.reservation.id}));
  form('review-'+i,async f=>{await svc.writeReview(c,a,r.reservation.id,Number(f.get('grade')),String(f.get('note')));render();});
  bind('release-'+i,async()=>{if(!confirm('Liberar esta devolutiva aos integrantes?'))return;await svc.releaseDelivery(c,a,r.reservation.id,{...r,activityTitle:x.name});render();});
  bind('cancel-'+i,async()=>{const reason=prompt('Motivo do cancelamento (registro privado)');if(!reason)return;await svc.cancelReservation(c,a,r.reservation.id,reason);render();});
 });
 bind('csv',()=>{csv([['Estudante/grupo','Tópico','Entrega','Data','Nota confirmada','Estado'],...rows.map(r=>[r.participants.map(p=>p.name).join(' / '),r.reservation.topic,r.submission?.link||r.submission?.reference,r.submission?.submittedAt?.toDate().toISOString(),r.review?.confirmed?r.review.grade:'',r.submission?'Entregue':'Pendente'])],'tl1-entregas.csv');tell('CSV gerado para controle privado.');});
}
const phase=d=>({ready:'AGUARDANDO',present:'APRESENTANDO',rating:'AVALIAÇÃO ABERTA',next:'PRÓXIMO',done:'CONCLUÍDA'})[d?.phase]??'SEM SESSÃO';
function tick(){
 if(!serverClock)return;
 const d=serverClock.data,secs=d.phase==='rating'?d.ratingSeconds:d.seconds;
 const n=d.phase==='ready'?secs:['present','rating'].includes(d.phase)?remaining(d.openedAt?.toMillis(),secs):0;
 const value=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 for(const node of stage.querySelectorAll('[data-clock]'))node.textContent=value;
 if(n===0&&d.phase==='rating'){
  const b=stage.querySelector('#send');if(b)b.disabled=true;
  const q=stage.querySelector('#rating-expired');if(q)q.hidden=false;
 }
 if(n===0&&serverClock?.onEnd&&['present','rating'].includes(d.phase)&&!serverClock.fired){
  serverClock.fired=true;serverClock.onEnd().catch(e=>tell(fail(e)));
 }
}
setInterval(tick,250);
function liveView(v,view,c,a){
 if(!c||!validId(c))throw Error('Selecione a turma.');
 const show=async(s,offline,stamp)=>{
  if(v!==epoch||activeView!==stamp)return;
  if(!s||offline){
   serverClock=null;set(heading(view==='project'?'PROJEÇÃO':view==='rate'?'AVALIAÇÃO':'SESSÃO')+'<p>'+(offline?'Aguardando conexão com o servidor.':'Nenhuma sessão confirmada.')+'</p>'+actions(view==='control'&&a&&!offline?button('Sortear e preparar sessão','prepare',true):'',link('landing','Voltar'))+notice);
   bind('prepare',()=>svc.prepareSession(c,a));return;
  }
  const mode=view==='control'?'CONTROLADOR':view==='project'?'PROJEÇÃO':'SESSÃO AO VIVO';
  if(view==='control'&&a&&s.activityId!==a&&s.phase!=='done'){
   set(heading('SESSÃO',mode)+'<p>Outra atividade está em sessão nesta turma.</p>'+actions(link(id('control',c,s.activityId),'Abrir sessão corrente')));return;
  }
  const clock='<div class="timer-big" data-clock aria-label="Tempo restante"></div>';
  if(view==='project'){
   set(heading(s.phase==='rating'?'AVALIAÇÃO':s.phase==='done'?'CONCLUÍDA':'APRESENTAÇÃO',s.title)+'<p class="meta">'+phase(s)+' · '+Math.min(s.index+1,s.total)+' / '+s.total+'</p><div class="project-name">'+esc(s.name)+'</div><div class="project-topic">'+esc(s.topic)+'</div>'+clock+'<div class="project-next">'+(s.next?'A SEGUIR · '+esc(s.next.name)+' — '+esc(s.next.topic):'')+'</div>'+(s.phase==='rating'?'<img width="180" height="180" alt="QR da tela de avaliação" src="./avaliacao-qr.svg">'+actions(link(id('rate',c),'Avaliar')):'')+actions(button('Tela cheia','full'),button('Sair da tela cheia','exit-full'))+notice,'projection');
   bind('full',()=>stage.firstElementChild.requestFullscreen());
   bind('exit-full',()=>document.fullscreenElement?document.exitFullscreen():Promise.resolve());
  }else if(view==='control'){
   const order=await svc.sessionOrder(c,s.sessionId);if(v!==epoch||activeView!==stamp)return;
   set(heading('SESSÃO',s.title)+grid('<p class="meta">'+phase(s)+'</p><h2>'+esc(order?.order?.[s.index]?.name||'Sessão concluída')+'</h2><p>'+esc(s.topic)+'</p>'+clock+actions(button('Iniciar','start',true,s.phase!=='ready'),button('Encerrar etapa','end',false,!['present','rating'].includes(s.phase)),button('Próximo','next',false,s.phase!=='next'))+actions(link(id('project',c),'Projeção em tela cheia'),link(id('rate',c),'Tela de avaliação'))+notice,'<h2>Ordem da sessão</h2>'+index(order?.order?.map((o,i)=>'<div><div><strong>'+esc(o.name)+'</strong><small>'+esc(o.topic)+'</small></div><span>'+(i<s.index?'Concluído':i===s.index?'Atual':i+1)+'</span></div>')??[])+actions(button('Sortear ordem','shuffle',false,!(s.phase==='ready'&&s.index===0||s.phase==='done')),link(id('results',c),'Resultados'))));
   for(const act of ['start','end','next'])bind(act,()=>svc.changePhase(c,s,act));
   bind('shuffle',()=>svc.prepareSession(c,a||s.activityId));
  }else{
   const [vote,cl]=await Promise.all([s.roundId?svc.ownVote(c,s.roundId):null,svc.ownClaim(c,s.activityId)]);if(v!==epoch||activeView!==stamp)return;
   const canRate=s.peer&&s.phase==='rating'&&!vote&&cl?.topicId!==s.topicId;
   set(heading('AVALIAÇÃO',s.title)+grid('<p class="meta">'+phase(s)+'</p><h2>'+esc(s.topic)+'</h2>'+clock, '<div class="empty">'+(!s.peer?'<p>Esta atividade não utiliza avaliação por pares.</p>':vote?'<h2>Avaliação registrada</h2><p>Nota enviada: '+vote.score+'</p>':canRate?'<h2>Avalie a apresentação</h2><div class="score-grid">'+Array.from({length:11},(_,i)=>'<button type="button" data-score="'+i+'" aria-pressed="false">'+i+'</button>').join('')+'</div>'+button('Enviar avaliação ↗','send',true,true)+'<p hidden id="rating-expired">Janela encerrada.</p>':cl?.topicId===s.topicId?'<p>Você está no grupo desta apresentação.</p>':'<p>Aguarde a abertura da avaliação.</p>')+'</div>'+notice));
   let score=null;
   for(const b of stage.querySelectorAll('[data-score]'))b.onclick=()=>{
    score=Number(b.dataset.score);for(const x of stage.querySelectorAll('[data-score]'))x.setAttribute('aria-pressed',String(x===b));
    const send=document.querySelector('#send');send.disabled=remaining(s.openedAt?.toMillis(),s.ratingSeconds)<=0;
   };
   bind('send',async()=>{await svc.rate(c,s,score);show(s,false,stamp);});
  }
  serverClock={data:s,onEnd:view==='control'?()=>svc.changePhase(c,s,'expire'):null};tick();
 };
 unsub=svc.watchPresentation(c,view==='project'?'projection':'current',(s,offline)=>{
   const stamp=Symbol();activeView=stamp;
   show(s,offline,stamp).catch(e=>{if(v===epoch&&activeView===stamp)blocked(fail(e));});
 },e=>{if(v===epoch)blocked(fail(e));});
}
async function resultView(v,c){
 const live=await svc.loadPresentation(c);if(!live)throw Error('Não há sessão nesta turma.');
 const rows=await svc.results(c,live);if(v!==epoch)return;
 set(heading('RESULTADOS',live.title)+'<div class="module-table"><table><thead><tr><th>Apresentador</th><th>Tópico</th><th>Recebidas / esperadas</th><th>Média</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.topic)+'</td><td>'+r.received+' / '+r.expected+'</td><td>'+esc(r.mean??'—')+'</td></tr>').join('')+'</tbody></table></div>'+actions(button('Baixar CSV','csv'),button('Liberar resultados','release',true,live.phase!=='done'),link(id('control',c,live.activityId),'Voltar'))+'<p>A ausência de avaliação não é convertida em zero. Confira o resultado antes de lançar no SIGAA.</p>'+notice);
 bind('csv',()=>{csv([['Apresentador','Tópico','Recebidas','Esperadas','Média'],...rows.map(r=>[r.name,r.topic,r.received,r.expected,r.mean])],'tl1-avaliacoes.csv');tell('CSV gerado para controle privado.');});
 bind('release',async()=>{if(!confirm('Liberar os resultados aos apresentadores?'))return;await svc.releaseOral(c,live,rows);tell('Resultados liberados.');});
}
async function mine(v){
 const data=await Promise.all(classes().filter(x=>historyAccess(x.id)).map(async c=>[c,await svc.history(c.id)]));
 if(v!==epoch)return;
 set(heading('MINHAS APRESENTAÇÕES')+index(data.flatMap(([c,rows])=>rows.map(r=>'<div><div><strong>'+esc(r.title)+'</strong><small>'+esc(classLabel(c.id))+' · '+esc(r.topic)+'</small><p>'+(r.kind==='oral'?(r.mean===null?'Sem média de pares':esc(r.mean)+' / 10')+' · '+r.received+' / '+r.expected+' avaliações':esc(r.grade)+' / 10')+'</p>'+(r.note?'<p>'+esc(r.note)+'</p>':'')+(Array.isArray(r.peerReviews)?'<p>Avaliações recebidas: '+r.peerReviews.map(x=>esc(x.grade)).join(' · ')+'</p>'+r.peerReviews.filter(x=>x.note).map(x=>'<p>'+esc(x.note)+'</p>').join(''):'')+'</div></div>')))+'<p>A média dos pares não equivale necessariamente à nota oficial no SIGAA. A identidade dos avaliadores não é exibida no resultado.</p>'+actions(link('landing','Voltar')));
}
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
logout.addEventListener('click',()=>svc.logout().catch(e=>blocked(fail(e))));
svc.watchAuth(async user=>{
 const run=++epoch;
 ctx=null;navSet();if(unsub){unsub();unsub=null;} serverClock=null;
 document.querySelector('#identity').replaceChildren();logout.hidden=!user;
 if(!user){blocked('Use a conta Google autorizada para sua turma.',true);return;}
 set(heading('APRESENTAÇÕES')+'<p>Verificando autorização no servidor…</p>');
 try{
  const fetched=await svc.presentationContext();
  if(run!==epoch)return;
  ctx=fetched;document.querySelector('#identity').textContent=classes().find(x=>x.name)?.name??'Sessão autenticada';navSet();render();
 }catch(e){if(run===epoch)blocked(fail(e));}
});

async function peerStudent(v,c,a){
 const x=await peer.ownPeers(c,a);if(v!==epoch)return;
 if(!x.assignment){set(heading('AVALIAÇÃO DOS TRABALHOS')+'<p>' + (!x.delivered?'Apenas estudantes que entregaram o trabalho recebem avaliações.':x.state?.phase==='prepared'||!x.state?'A distribuição será liberada após o prazo de entrega e a conferência dos materiais.':'Não há avaliações atribuídas a esta conta.')+'</p>'+actions(link(id('activity',c,a),'Voltar')));return;}
 const material=r=>{
  if(!x.active||!r.submission)return null;
  if(r.submission.destination==='drive-public'&&r.submission.format==='pdf')return {type:'public-pdf'};
   if(r.submission.destination==='drive'&&r.submission.format==='pdf'&&ctx.config?.peerPrivateViewerEnabled===true)return {type:'pdf'};
  if(r.submission.destination!=='external')return null;
  try{const url=externalDeliveryLink(r.submission.link);if(/^https:\/\/(?:drive|docs)\.google\.com\//.test(url))return null;return {type:'external',url}}catch(_){return null}
 };
 const receipt=r=>{
  const when=r.score.submittedAt?.toDate?.();
  const date=when&&!Number.isNaN(when.getTime())?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Maceio'}).format(when):'Horário não disponível';
  return '<div class="notice" role="status"><strong>Avaliação registrada — '+esc(r.score.grade)+' / 10</strong><p>Registro confirmado no servidor · '+esc(date)+'</p>'+(r.score.note?'<p>Seu comentário: '+esc(r.score.note)+'</p>':'<p>Sem comentário.</p>')+'</div>';
 };
 const rows=x.items.map((r,i)=>{
  const m=material(r),open=m?.type==='public-pdf'?actions(button('Conferir e abrir PDF ↗','public-pdf-'+i)):m?.type==='pdf'?actions(button('Abrir PDF privado ↗','peer-pdf-'+i)):m?.type==='external'?'<p><a href="'+esc(m.url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Abrir material externo ↗</a></p><p>O serviço externo possui sua própria política de identificação e acesso.</p>':'';
  const entry=r.score?receipt(r):x.active&&m?.type==='public-pdf'?'<p>A nota será registrada no visualizador, após nova conferência do arquivo.</p>':x.active&&m?'<form id="peer-score-'+i+'"><label>Nota de 0 a 10 <input name="grade" type="number" min="0" max="10" step=".1" required></label><label class="field"><span>Comentário (opcional)</span><textarea name="note" maxlength="1500"></textarea></label><p>Não inclua seu nome ou outros dados que revelem sua identidade.</p><button type="submit" class="primary">Registrar avaliação ↗</button></form>':x.active?'<p>Material indisponível. Procure o docente antes de avaliar.</p>':'<p>Avaliação não realizada; período encerrado.</p>';
  return '<div><div><strong>Trabalho '+(i+1)+'</strong>'+open+entry+'</div></div>';
 });
 set(heading('AVALIAÇÃO DOS TRABALHOS',x.activity.name)+'<h2>Orientações e critérios</h2><p>'+esc(x.activity.instructions)+'</p><p class="meta">'+x.progress.given+' / '+x.progress.required+' avaliações concluídas</p><p>'+(x.delivered&&x.progress.complete?'Atividade cumprida. Consulte seu histórico após a liberação dos resultados.':'A atividade só estará cumprida após a entrega e todas as avaliações obrigatórias.')+'</p>'+index(rows)+actions(link(id('activity',c,a),'Voltar'))+notice);
 x.items.forEach((r,i)=>{
  if(material(r)?.type==='public-pdf')bind('public-pdf-'+i,()=>openPrivateFiles('public-peer-view',{classId:c,activityId:a,topicId:r.id}));
   if(material(r)?.type==='pdf')bind('peer-pdf-'+i,()=>openPrivateFiles('peer-view',{classId:c,activityId:a,topicId:r.id}));
  form('peer-score-'+i,async f=>{if(!confirm('Confirmar esta nota? A avaliação não poderá ser alterada pelo estudante.'))return;await peer.scorePeer(c,a,r.id,Number(f.get('grade')),String(f.get('note')));render()});
 });
}
async function peerAdmin(v,c,a){
 const [x,act,receipt]=await Promise.all([peer.peerOffice(c,a),svc.activities(c,{ids:[a]}),peer.peerReceiptStatus(c,a)]);if(v!==epoch)return;
 const activity=act[0];if(!activity?.peerReviewCount)throw Error('Atividade sem avaliação de entregas.');
 const phase=x.state?.phase;
 const safeMaterial=link=>{try{const parsed=new URL(link);return parsed.protocol==='https:'&&!parsed.username&&!parsed.password?parsed.href:''}catch{return ''}};
 set(heading('AVALIAÇÃO POR PARES',activity.name)+'<p>'+activity.peerReviewCount+' avaliações obrigatórias por participante. Distribuição exclusivamente nesta turma.</p><p class="meta">'+esc(({prepared:'Distribuição preparada; conferir acessos',resetting:'Recomposição pendente de limpeza',open:'Avaliação aberta',closed:'Avaliação encerrada',released:'Resultados liberados'})[phase]||'Aguardando fim das entregas')+'</p>'+actions(!phase?button('Distribuir trabalhos','prepare-peer',true):phase==='prepared'?(receipt.open?button('Abrir avaliações (recibo verificado)','finalize-open',true):button('Conferir acessos','open-peer',true))+(!x.state?.openedAt?button('Recompor distribuição','reset-peer'):''):phase==='resetting'?(receipt.reset?button('Finalizar recomposição (recibo verificado)','finalize-reset',true):button('Conferir limpeza','reset-peer',true)):phase==='open'?button('Encerrar avaliações','close-peer',true):phase==='closed'?button('Liberar resultados completos','release-peer',true):'',link('admin','Voltar'))+(['prepared','open','closed'].includes(phase)?'<form id="extend-peer"><label>Prorrogar prazo de avaliação <input name="date" type="date" required></label><button type="submit" class="secondary">Prorrogar ↗</button></form>':'')+(x.rows.length?'<div class="module-table"><table><thead><tr><th>Estudante</th><th>Entrega</th><th>Avaliações feitas</th><th>Recebidas</th><th>Média</th><th>Situação</th></tr></thead><tbody>'+x.rows.map((r,i)=>'<tr><td>'+esc(r.name)+'</td><td>'+(r.delivered?'Confirmada'+(r.destination==='drive-public'?'<br>'+button('Conferir e abrir PDF','public-peer-admin-'+i):safeMaterial(r.material)?'<br><a href="'+esc(safeMaterial(r.material))+'" target="_blank" rel="noopener noreferrer">Abrir trabalho ↗</a>':''):'Pendente')+'</td><td>'+(r.assigned?r.given+' / '+r.required:'—')+'</td><td>'+(r.assigned?r.received+' / '+r.expected:'—')+'</td><td>'+esc(r.mean??'—')+'</td><td>'+esc(peerResultStatus(r)+(r.active?'':' · vínculo inativo'))+'</td></tr>').join('')+'</tbody></table></div>'+actions(button('Baixar CSV privado','peer-csv')):'')+(x.pending?.length?'<h2>Avaliações ainda não realizadas</h2><div class="module-table"><table><thead><tr><th>Avaliador</th><th>Trabalho de</th></tr></thead><tbody>'+x.pending.map(r=>'<tr><td>'+esc(r.reviewerName)+'</td><td>'+esc(r.authorName)+'</td></tr>').join('')+'</tbody></table></div>':'')+'<p>Confira os materiais pelos links da tabela antes de abrir as avaliações. Não se atribui zero automaticamente por avaliação não recebida. Pendências exigem decisão docente. Nenhuma média parcial é liberada como nota final.</p>'+notice);
 x.rows.forEach((r,i)=>{if(r.destination==='drive-public'&&r.topicId)bind('public-peer-admin-'+i,()=>openPrivateFiles('public-admin-view',{classId:c,activityId:a,topicId:r.topicId}))});
 bind('prepare-peer',async()=>{if(!confirm('Encerrar distribuição sobre as entregas válidas e congelar a configuração?'))return;await peer.preparePeers(c,a);render()});
 bind('open-peer',async()=>{await openPrivateFiles('peer',{classId:c,activityId:a})});
 bind('reset-peer',async()=>{if(!confirm('Arquivar a distribuição nunca aberta e retirar os acessos anteriores, sem apagar trabalhos?'))return;if(phase==='prepared')await peer.beginPeerReset(c,a);await openPrivateFiles('peer-reset',{classId:c,activityId:a})});
 bind('finalize-open',async()=>{await peer.finalizePeerOpen(c,a);render()});
 bind('finalize-reset',async()=>{await peer.finalizePeerReset(c,a);render()});
 bind('close-peer',async()=>{await peer.closePeers(c,a);render()});
 bind('release-peer',async()=>{if(!confirm(x.pending?.length?'Há avaliações faltantes. Apenas resultados completos serão liberados; uma prorrogação posterior preservará as notas já publicadas e permitirá apenas avaliações ainda não realizadas. Liberar mesmo assim?':'Liberar resultados completos?'))return;await peer.releasePeers(c,a);render()});
 form('extend-peer',async f=>{if(!confirm('Prorrogar o prazo, preservando as avaliações e resultados já liberados?'))return;await peer.extendPeerDeadline(c,a,String(f.get('date')));render()});
 bind('peer-csv',()=>csv([['Estudante','Tópico','Entrega','Avaliações feitas','Obrigatórias','Recebidas','Esperadas','Média completa','Situação'],...x.rows.map(r=>[r.name,r.topic,r.delivered?'Sim':'Não',r.assigned?r.given:'',r.required,r.assigned?r.received:'',r.expected,r.mean??'',peerResultStatus(r)])],'tl1-avaliacao-pares.csv'));
}
