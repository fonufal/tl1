import * as fb from './live-store.js';
import {ABC,CONF,TYPES,escapeHtml as e,validateBatch,validatePackage,moveStep,csv,controllerWork} from './model.mjs';
const stage=document.querySelector('#stage'),nav=document.querySelector('#live-nav'),status=document.querySelector('#live-status');
let ctx=null, cid='', live=null, synced=false, sub, scopeVersion=0, ownVersion=0, ownKey='', joined=false, stored=null, selected=null, confidence='', waiting=false, lastAuto='', listening=false, bank=[], listing=[], editor=null, stageId='', history=[], detail=null, report=null, counts=null, refreshId=0;
const empty=()=>({version:1,title:'',unit:'',source:'',questions:[],steps:[]});
const route=()=>location.hash.slice(1)||'student';
const setRoute=x=>{if(route()===x)onRoute();else location.hash=x};
const title=s=>'<h1'+(s.length>10?' class="long"':'')+'><span class="cut" data-word="'+e(s)+'">'+e(s)+'</span></h1>';
const head=(role,t)=>'<p class="meta">'+e(role)+'</p>'+title(t);
const msg=t=>status.textContent=t||'';
const button=(id,s,primary=false,disabled=false)=>'<button type="button" id="'+id+'" class="'+(primary?'primary':'secondary')+'"'+(disabled?' disabled':'')+'>'+e(s)+'</button>';
const link=(hash,s)=>'<a class="secondary" href="#'+hash+'">'+e(s)+'</a>';
const on=(id,fn)=>document.getElementById(id)?.addEventListener('click',fn);
const escOptions=(list,value)=>list.map(([k,v])=>'<option value="'+e(k)+'"'+(k===value?' selected':'')+'>'+e(v)+'</option>').join('');
const actions=(...x)=>'<div class="eq-actions">'+x.join('')+'</div>';
const selectedClass=()=>ctx?.classes.find(x=>x.id===cid);
const isActiveClass=x=>x?.active!==false&&(!x?.status||x.status==='active');
const canProject=()=>ctx?.admin||selectedClass()?.canProject===true||selectedClass()?.role==='projector';
const quizEnabled=()=>ctx?.config?.enabled===true&&ctx.config.quizEnabled===true;
// A confirmed faculty workspace can prepare private drafts independently of the classroom module.
const prepareEnabled=()=>ctx?.admin===true&&(quizEnabled()||(ctx.config?.facultyWorkspaceEnabled===true&&ctx.config?.pilotOnly===false));
const preparationRoute=r=>['admin','bank','builder','import'].includes(r);
const routeAllowed=r=>r==='mine'||quizEnabled()||(prepareEnabled()&&preparationRoute(r));
let bankUnit='',bankBlock='';
const canMonitor=()=>!ctx?.admin&&ctx?.config?.quizMonitorEnabled===true&&selectedClass()?.role==='monitor'&&selectedClass()?.scopes?.includes('quiz')&&isActiveClass(selectedClass());
const canAnswer=()=>Boolean(ctx&&!ctx.admin&&ctx.activeClassId===cid&&selectedClass()?.role==='student');
// Deep links identify a teacher-controlled block; the URL is not authorization.
// No private activity lookup or selection is performed for students.
const qrBlockRanges=Object.freeze({'01':'ABC','02':'ABCD','03':'ABCDEFG','05':'ABCD','06':'ABC','07':'ABCDE','08':'ABCD','09':'ABCDEF','10':'ABC'});
function requestedQRBlock(){
 const values=new URLSearchParams(location.search).getAll('bloco');
 if(!values.length)return null;
 const m=values.length===1?/^(0[12356789]|10)-([A-G])$/.exec(values[0]):null;
 return m&&qrBlockRanges[m[1]]?.includes(m[2])?m[1]+'-'+m[2]:'';
}
const blockFromLiveTitle=v=>{
 const m=/^Aula (\d{2}) · Bloco ([A-Z]) — .+/.exec(typeof v?.title==='string'?v.title:'');
 return m?m[1]+'-'+m[2]:null;
};
const qrMatches=v=>{const requested=requestedQRBlock();return requested===null||Boolean(requested)&&blockFromLiveTitle(v)===requested};
const qrLabel=()=>{const requested=requestedQRBlock();return requested?'Aula '+requested.slice(0,2)+' · Bloco '+requested.slice(3):''};
const qrBadge=()=>route()==='student'&&qrLabel()?'<p class="meta">'+e(qrLabel())+'</p>':'';
const studentRunAllowed=v=>Boolean(quizEnabled()&&canAnswer()&&isActiveClass(selectedClass())&&navigator.onLine&&synced&&v?.runId&&['lobby','question','closed','result','finalizing'].includes(v.phase)&&qrMatches(v));
const studentRunCurrent=v=>studentRunAllowed(v)&&studentRunAllowed(live)&&v.runId===live.runId&&v.title===live.title;
const studentActionReady=(v,phase)=>route()==='student'&&studentRunCurrent(v)&&live.phase===phase&&(phase==='lobby'||v.stepId===live.stepId);
const ts=x=>x?.toMillis?.()??0;
const nowMs=()=>Date.now();
function remain(){const now=ctx?.admin&&Number.isFinite(serverNow())?serverNow():nowMs();return Math.max(0,Math.ceil((ts(live?.openedAt)+1000*(live?.seconds??0)-now)/1000))}
function show(html,mode=''){
 const f=document.fullscreenElement;
 if(f?.classList.contains('eq-project')&&mode==='eq-project'){f.innerHTML=html;return}
 stage.innerHTML='<section class="eq-page '+mode+'">'+html+'</section>';
}
function emitError(err){console.warn('Operação Em questão não confirmada.',err?.code||'application');msg(err?.code==='permission-denied'?'Operação não autorizada ou prazo encerrado.':err?.code==='unavailable'?'Não foi possível confirmar com o servidor. Tente novamente quando estiver on-line.':err?.message||'Operação não confirmada.')}
let workGeneration=0,signingOut=false,reconnectTimer=null,clockSample=null,clockPending=false,nextClockSample=0;
function resetClock(){clockSample=null;clockPending=false;nextClockSample=0}
function serverNow(){return clockSample?clockSample.server+performance.now()-clockSample.monotonic:NaN}
async function work(fn){
 if(waiting)return;
 const generation=++workGeneration;waiting=true;msg('');stage.setAttribute('aria-busy','true');
 try{await fn()}catch(err){if(generation===workGeneration)emitError(err)}
 finally{if(generation===workGeneration){waiting=false;stage.removeAttribute('aria-busy');render()}}
}
function subscribe(){
 clearTimeout(reconnectTimer);reconnectTimer=null;
 sub?.();sub=null;resetClock();scopeVersion++;ownVersion++;ownKey='';stageId='';live=null;synced=false;joined=false;stored=null;counts=null;lastAuto=null;listening=false;
 if(!ctx||!cid||!quizEnabled()||(!ctx.admin&&!canAnswer()&&!canProject()&&!canMonitor())){render();return}
 const token=scopeVersion;listening=true;
 sub=fb.watchLive(cid,(value,cached)=>{
  if(token!==scopeVersion||!navigator.onLine)return;
  const wasSynced=synced;
  if(value?.runId!==live?.runId&&!cached)resetClock();
  synced=!cached;live=cached?null:value;
  if(route()==='builder'&&editor)preserveEditor();
  const k=(live?.runId??'')+'/'+(live?.stepId??'');
  if(k!==stageId||cached){stageId=k;joined=false;stored=null;selected=null;confidence='';ownVersion++;ownKey='';counts=null;refreshId++}
  if(!wasSynced&&synced&&status.textContent==='Sem conexão confirmada. Nenhum registro foi declarado concluído.')msg('');
  render();refreshOwn();refreshCounts();
 },err=>{
  if(token!==scopeVersion)return;
  synced=false;live=null;listening=false;ownVersion++;ownKey='';counts=null;refreshId++;render();emitError(err);
  if(['unavailable','deadline-exceeded','aborted','internal'].includes(err?.code)){
   reconnectTimer=setTimeout(()=>{if(token===scopeVersion&&navigator.onLine)subscribe()},3000);
  }
 });
 render();
}
async function refreshOwn(){
 if(!studentRunAllowed(live))return;
 const key=live.runId+'/'+(live.stepId||'')+'/'+live.phase;
 if(ownKey===key)return;ownKey=key;const token=++ownVersion,v=live, c=cid;
 try{
  const inRun=await fb.getJoined(c,v);
  const answer=inRun&&v.stepId?await fb.ownAnswer(c,v):null;
  if(token!==ownVersion||!studentRunCurrent(v))return;
  joined=joined||inRun;if(answer)stored=answer;render();
 }catch(err){if(token===ownVersion){ownKey='';emitError(err)}}
}
async function refreshCounts(){
 if(route()!=='admin'||!ctx?.admin||!synced||!live?.runId||!['lobby','question'].includes(live.phase))return;
 const id=++refreshId, v=live, c=cid;
 try{const n=await fb.counts(c,v);if(id===refreshId&&cid===c&&live?.runId===v.runId&&live?.stepId===v.stepId){counts=n;const el=document.querySelector('#teacher-counts');if(el)el.textContent=n.answered+' respostas / '+n.participants+' participantes'}}catch(err){if(id===refreshId)counts=null}
}
function classChooser(){
 if(!ctx?.admin&&selectedClass()?.role!=='projector'&&!canMonitor())return '';
 if((ctx?.classes.length??0)<2)return '';
 return '<label class="eq-field"><span>Turma</span><select id="class">'+escOptions(ctx.classes.map(x=>[x.id,x.label||x.id]),cid)+'</select></label>';
}
function chooseClassBindings(){document.querySelector('#class')?.addEventListener('change',ev=>{const c=ev.target.value;if(!ctx.classes.some(x=>x.id===c))return;cid=c;history=[];listing=[];report=null;detail=null;subscribe();onRoute()})}
function landing(authenticated=false){
 const requested=route()==='student'?requestedQRBlock():null;
 const waitingBlock=requested?'<h2>'+e(qrLabel())+'</h2><p>Aguarde o professor abrir este bloco para sua turma. A página se atualizará automaticamente quando a atividade correspondente estiver em andamento.</p>':'';
 show('<div class="eq-grid center"><div>'+head('TEORIA LINGUÍSTICA 1','EM QUESTÃO')+qrBadge()+'<p class="lead">Atividade de compreensão, aplicação e discussão de teorias linguísticas, realizada em sala de aula. Compare conceitos e perspectivas teóricas, examine argumentos e interprete evidências.</p><p>As respostas são individuais. Não há classificação, prêmio por velocidade ou nota automática.</p></div><div class="eq-rule">'+(authenticated?classChooser()+(waitingBlock||'<h2>'+(synced?'Nenhuma atividade em andamento':listening?'Aguardando confirmação do servidor':'Sem conexão confirmada')+'</h2><p>Quando o professor iniciar uma sessão para sua turma, esta página será atualizada.</p>')+actions(link('mine','Meus resultados')):'<h2>Entre com sua conta Google autorizada</h2>'+actions(button('signin','Entrar com Google ↗',true,waiting||signingOut)))+'</div></div>');
 on('signin',()=>work(fb.login));chooseClassBindings();
}
const phaseLine=v=>'<p class="meta">'+e(TYPES[v.type]||'Atividade')+' · '+(v.index+1)+' / '+e(v.total)+'</p>';
const timer=()=>'<div class="eq-timer" data-clock aria-label="Tempo restante"></div>';
function drawClock(){const el=document.querySelector('[data-clock]');if(!el)return;const n=remain();el.textContent=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function bars(v){
 const a=v.aggregate;if(!a)return '<p>Aguardando apuração.</p>';
 const n=a.answered||0;
 const b=a.counts.map((x,i)=>'<div class="eq-bar-label"><span>'+ABC[i]+' · '+e(v.options[i])+'</span><strong>'+e(x)+' / '+e(n)+'</strong></div><div class="eq-bar'+(v.correct===i?' correct':'')+'" aria-hidden="true"><span style="width:'+Math.max(0,Math.min(100,100*x/(n||1)))+'%"></span></div>').join('');
 const conf=a.confidence&&v.type!=='hypothesis'?'<h3>Confiança e respostas esperadas</h3><ul>'+Object.entries(a.confidence).map(([k,x])=>'<li>'+e(CONF[k])+': '+e(x.correct)+'/'+e(x.n)+' respostas esperadas</li>').join('')+'</ul>':'';
 const pair=a.paired?'<h3>Comparação pareada</h3><p>'+e(a.paired.n)+' participantes responderam às duas etapas. '+(Number.isInteger(a.paired.changed)?e(a.paired.changed)+' mudaram de resposta. '+(a.paired.hypothesisComparison?'Respostas alinhadas à expectativa: '+e(a.paired.initial)+' antes, '+e(a.paired.final)+' depois; '+e(a.paired.toward)+' passaram à esperada e '+e(a.paired.away)+' fizeram o percurso inverso.':''):'Respostas esperadas: '+e(a.paired.initial)+' antes e '+e(a.paired.final)+' depois.')+' Isso descreve as respostas, sem apontar causa.</p>':'';
 return '<p>'+e(n)+' respostas entre '+e(a.participants)+' participantes · '+e(a.missing)+' sem resposta.</p>'+b+(v.type!=='hypothesis'&&v.correct!=null?'<div class="eq-explanation"><strong>Resposta esperada: '+ABC[v.correct]+'</strong><p>'+e(v.explanation)+'</p></div>':'')+conf+pair;
}
function student(){
 const v=live;
 if(!studentRunAllowed(v)){landing(true);return}
 let body='';
 if(v.phase==='lobby'||!joined){body='<h2>'+e(v.title)+'</h2><p>'+e(selectedClass()?.label)+'</p><p>'+(v.phase==='lobby'?(joined?'Participação confirmada. Aguarde a primeira etapa.':'Confirme sua participação antes da primeira etapa.'):'A entrada de novos participantes terminou. Se você já entrou, aguarde a confirmação do servidor.')+'</p>'+(!joined&&v.phase==='lobby'?button('join','Entrar na atividade ↗',true,waiting):'')}
 else if(v.phase==='result') body=phaseLine(v)+'<h2>'+e(v.prompt)+'</h2><p>'+(stored?'Sua resposta: '+ABC[stored.choice]+' · '+e(v.options[stored.choice]):'Nenhuma resposta confirmada nesta etapa.')+'</p>'+bars(v)+'<p>Aguarde o professor avançar.</p>';
 else if(v.phase==='closed'||v.phase==='finalizing')body='<h2>Respostas encerradas</h2><p>Aguardando a apuração do professor.</p>';
 else if(v.phase==='question'){
  body=phaseLine(v)+'<h2>'+e(v.prompt)+'</h2>'+timer()+(stored?'<div class="eq-status"><h2>Resposta registrada</h2><p>'+ABC[stored.choice]+' · '+e(v.options[stored.choice])+'</p></div>':'<div class="eq-answers">'+v.options.map((option,i)=>'<button type="button" class="eq-option" data-choice="'+i+'" aria-pressed="'+(selected===i)+'"'+(waiting?' disabled':'')+'><span class="letter">'+ABC[i]+'</span>'+e(option)+'</button>').join('')+'</div>'+(v.confidenceEnabled?'<label class="eq-field"><span>Confiança na resposta (opcional)</span><select id="confidence">'+escOptions([['','Não informar'],...Object.entries(CONF)],confidence)+'</select></label>':'')+button('send','Enviar resposta ↗',true,waiting||selected===null)+'<p class="eq-note">O prazo é validado pelo servidor. A resposta só aparece como registrada após confirmação.</p>');
 }
 show('<div class="student-main">'+head('ATIVIDADE EM SALA','EM QUESTÃO')+qrBadge()+classChooser()+body+'</div>');
 chooseClassBindings();drawClock();
 on('join',()=>work(async()=>{if(!studentActionReady(v,'lobby'))return;const k=scopeVersion,c=cid,out=await fb.acknowledge(c,v);if(k!==scopeVersion||!studentRunCurrent(v))return;joined=out;msg(out?'Participação confirmada.':'Participação não confirmada.')}));
 stage.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{if(!studentActionReady(v,'question')||stored)return;selected=Number(b.dataset.choice);for(const t of stage.querySelectorAll('[data-choice]'))t.setAttribute('aria-pressed',String(t===b));if(document.querySelector('#send'))document.querySelector('#send').disabled=false});
 document.querySelector('#confidence')?.addEventListener('change',t=>confidence=t.target.value);
 on('send',()=>work(async()=>{if(!studentActionReady(v,'question')||stored||!Number.isInteger(selected))return;const k=scopeVersion,c=cid,step=v.stepId,r=await fb.answer(c,v,selected,confidence);if(k!==scopeVersion||!studentRunCurrent(v)||step!==live?.stepId)return;stored=r.saved;msg(r.same?'Resposta confirmada.':'Já havia uma resposta confirmada. A primeira foi preservada.')}));
}
function project(){
 const v=live;
 let body='<p>'+e(synced?'Aguardando atividade da turma.':'Aguardando conexão com o servidor.')+'</p>';
 if(synced&&v&&['lobby','question','closed','result','finalizing'].includes(v.phase)){
  body=v.phase==='lobby'?'<h2>'+e(v.title)+'</h2><p>Abra a interface do estudante para participar.</p>':
   v.phase==='question'?phaseLine(v)+'<h2>'+e(v.prompt)+'</h2>'+timer()+v.options.map((x,i)=>'<p class="eq-display-option"><strong class="letter">'+ABC[i]+'</strong>'+e(x)+'</p>').join(''):
   v.phase==='result'?phaseLine(v)+'<h2>'+e(v.prompt)+'</h2>'+bars(v):'<h2>Respostas encerradas</h2><p>Aguardando apuração.</p>';
 }
 show(head('PROJEÇÃO',v?.phase==='result'?'RESULTADOS':'EM QUESTÃO')+classChooser()+body+'<div class="eq-project-tools">'+button('full',document.fullscreenElement?'Sair da tela cheia':'Tela cheia ↗')+'</div>','eq-project');
 chooseClassBindings();drawClock();on('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(stage.firstElementChild?.requestFullscreen)await stage.firstElementChild.requestFullscreen();else msg('Tela cheia indisponível neste navegador.');project()}catch{msg('Não foi possível usar tela cheia.')}});
}
function monitor(){
 const v=live, active=synced&&v?.phase==='question', controls=active?actions(button('monitor-close','Encerrar coleta de respostas',true),button('monitor-extend','Prorrogar 30 segundos',false,v.seconds+30>600)):'';
 show(head('MONITORIA','EM QUESTÃO')+'<div class="eq-grid"><div>'+classChooser()+'<h2>'+e(v?.title||'Sessão da turma')+'</h2><p>'+e(!synced?'Aguardando confirmação do servidor':({lobby:'Aguardando início pelo professor',question:'Respostas abertas',closed:'Aguardando apuração docente',result:'Apuração disponível',finalizing:'Conclusão docente',ended:'Sessão concluída'}[v?.phase]||'Nenhuma sessão ativa'))+'</p>'+(active?phaseLine(v)+timer():'')+(synced&&v?.phase==='result'?bars(v):'')+controls+'</div><div class="eq-rule"><p>A monitoria pode prorrogar a etapa ativa ou encerrar a coleta. A abertura de etapas, a apuração e a publicação dos resultados são atribuições do professor.</p></div></div>');
 chooseClassBindings();drawClock();
 on('monitor-extend',()=>work(()=>fb.monitorAction(cid,v,'extend')));
 on('monitor-close',()=>{if(confirm('Encerrar a coleta de respostas desta etapa?'))work(()=>fb.monitorAction(cid,v,'close'))});
}
function admin(){
 if(!quizEnabled()){
  show(head('ÁREA DOCENTE','PREPARAÇÃO')+'<div class="eq-grid"><div><h2>Banco privado de atividades</h2><p>Prepare e organize os blocos por aula, sem abrir sessões. O módulo ao vivo não está habilitado.</p></div><div class="eq-rule"><h2>Preparar atividade</h2>'+actions(link('bank','Banco'),link('builder','Montar'),link('import','Importar JSON'))+'<p class="eq-note">Importação e edição geram rascunhos privados. Aplicação, projeção e aprovação em sala permanecem indisponíveis.</p></div></div>');
  return;
 }
 const v=live;let controls='';
 if(synced&&v){
  if(v.phase==='lobby')controls=actions(button('next','Abrir primeira etapa ↗',true),button('finish','Encerrar sessão'));
  if(v.phase==='question')controls=actions(button('close','Encerrar respostas ↗',true),button('extend','Prorrogar 30 segundos'));
  if(v.phase==='closed')controls=actions(button('close','Retomar apuração ↗',true));
  if(v.phase==='result')controls=actions((v.index+1<v.total)?button('next','Próxima etapa ↗',true):button('finish','Concluir sessão ↗',true));
  if(v.phase==='finalizing')controls=actions(button('finish','Retomar conclusão ↗',true));
 }
 const ready=synced&&isActiveClass(selectedClass())&&(!v||['idle','ended'].includes(v.phase));
 show(head('ÁREA DOCENTE','CONTROLE')+'<div class="eq-grid"><div>'+classChooser()+'<h2>'+e(v?.title||'Sessão da turma')+'</h2><p>'+e(synced?({lobby:'Aguardando a turma',question:'Respostas abertas',closed:'Respostas encerradas',result:'Apuração disponível',finalizing:'Concluindo sessão',ended:'Sessão concluída'}[v?.phase]||'Nenhuma sessão ativa'):'Sem confirmação do servidor')+'</p><p id="teacher-counts">'+(counts?e(counts.answered)+' respostas / '+e(counts.participants)+' participantes':'')+'</p>'+(v?.phase==='question'?phaseLine(v)+timer():'')+(v?.phase==='result'?bars(v):'')+controls+'</div><div class="eq-rule"><h2>Preparar atividade</h2>'+actions(link('bank','Banco'),link('builder','Montar'),link('import','Importar JSON'))+'<h2>Operação em sala</h2>'+actions(link('project','Projeção'),link('history','Histórico'))+(ready?actions(link('activate','Ativar nesta turma')):'')+'</div></div>');
 chooseClassBindings();drawClock();on('next',()=>work(()=>fb.next(cid,v)));on('close',()=>work(()=>fb.close(cid,v)));on('extend',()=>work(()=>fb.extend(cid,v.runId,v.stepId)));on('finish',()=>work(()=>fb.finish(cid,v)));
}
async function loadBank(){
 const actor=ctx?.uid, generation=authVersion;
 if(!prepareEnabled())return;
 const rows=await fb.listActivities();
 if(actor!==ctx?.uid||generation!==authVersion||!prepareEnabled())return;
 bank=rows;
}
const bankBlockInfo=row=>{
 const p=row.package||{},title=String(p.title||''),unit=String(p.unit||'');
 const t=title.match(/^Aula (\d{2}) · Bloco ([A-Z]) — /),u=unit.match(/^Aula (\d{2}) — /);
 return t&&u&&t[1]===u[1]?{unit:t[1],block:t[2],label:unit}:{unit:'legacy',block:'',label:'Acervo anterior / sem bloco'};
};
const bankSort=(a,b)=>{
 const x=bankBlockInfo(a),y=bankBlockInfo(b);
 return x.unit.localeCompare(y.unit,'pt-BR',{numeric:true})||x.block.localeCompare(y.block,'pt-BR')||
 String(a.package?.title||'').localeCompare(String(b.package?.title||''),'pt-BR')||ts(b.createdAt)-ts(a.createdAt);
};
function draftFrom(row){
 editor={pkg:structuredClone(row?.package||empty()),seconds:row?.defaultSeconds??90,scope:row?.scope||'TODAS',previous:row?.id||null,question:null};
}
function bankPage(activate=false){
 if(!prepareEnabled()||(activate&&!quizEnabled()))return;
 const candidates=(activate?bank.filter(b=>b.status==='approved'&&(b.scope==='TODAS'||b.scope===cid)):bank).slice().sort(bankSort);
 const entries=new Map();
 for(const row of candidates){const x=bankBlockInfo(row);if(!entries.has(x.unit))entries.set(x.unit,x.label)}
 if(bankUnit&&!entries.has(bankUnit)){bankUnit='';bankBlock=''}
 const blocks=[...new Set(candidates.filter(row=>bankBlockInfo(row).unit===bankUnit).map(row=>bankBlockInfo(row).block).filter(Boolean))].sort();
 if(bankBlock&&!blocks.includes(bankBlock))bankBlock='';
 const unitSelect='<label class="eq-field"><span>Aula</span><select id="bank-unit">'+escOptions([['',activate?'Escolha uma aula':'Todas as aulas'],...entries],bankUnit)+'</select></label>';
 const blockSelect=blocks.length?'<label class="eq-field"><span>Bloco</span><select id="bank-block">'+escOptions([['','Todos os blocos'],...blocks.map(b=>[b,'Bloco '+b])],bankBlock)+'</select></label>':'';
 const view=candidates.filter(b=>(!activate||bankUnit)&&(!bankUnit||bankBlockInfo(b).unit===bankUnit)&&(!bankBlock||bankBlockInfo(b).block===bankBlock));
 const emptyText=activate&&!bankUnit?'Escolha a aula antes de ativar um bloco.':'Nenhuma atividade correspondente.';
 const allowApproval=quizEnabled()&&!activate;
 show(head('ÁREA DOCENTE',activate?'ATIVAR':'BANCO')+'<div class="eq-grid"><div>'+(quizEnabled()?classChooser():'')+'<h2>'+(activate?'Turma que está em sala':'Banco privado permanente')+'</h2>'+unitSelect+blockSelect+(!view.length?'<p>'+e(emptyText)+'</p>':'<div class="eq-list">'+view.map((x,i)=>'<div><div><strong>'+e(x.package?.title)+'</strong><small>'+e(x.package?.unit)+' · v'+e(x.version||1)+' · '+e(x.status==='approved'?'Aprovada':'Rascunho')+' · '+e(x.scope)+'</small><small>'+e(x.package?.source)+'</small></div><div>'+button('use-'+i,activate?'Ativar ↗':'Revisar')+(allowApproval&&x.status==='draft'?button('approve-'+i,'Aprovar'):'')+'</div></div>').join('')+'</div>')+'</div><div class="eq-rule"><p>'+(activate?'Confirme a aula, o bloco e a turma antes de abrir. A atividade é aplicada presencialmente.':quizEnabled()?'Toda revisão gera uma versão independente, em rascunho. Uma sessão guarda a versão escolhida.':'Modo docente privado: nenhuma sessão será aberta. Aprovação e ativação estão indisponíveis.')+'</p>'+actions(link('admin','Voltar'),...(!activate?[button('new','Montar atividade',true),link('import','Importar JSON')]:[]))+'</div></div>');
 chooseClassBindings();
 document.getElementById('bank-unit')?.addEventListener('change',ev=>{bankUnit=ev.target.value;bankBlock='';bankPage(activate)});
 document.getElementById('bank-block')?.addEventListener('change',ev=>{bankBlock=ev.target.value;bankPage(activate)});
 for(const [i,x] of view.entries()){
  on('use-'+i,()=>activate?work(async()=>{if(!quizEnabled()||!synced||!isActiveClass(selectedClass())||!bankUnit||bankBlockInfo(x).unit!==bankUnit)throw Error('Aguardando confirmação de uma aula e turma ativas.');const c=cid;await fb.activate(c,x.id);if(c===cid)setRoute('admin')}):(draftFrom(x),setRoute('builder')));
  if(allowApproval)on('approve-'+i,()=>work(async()=>{if(!quizEnabled()||!confirm('Aprovar a versão indicada para aplicação em sala?'))return;await fb.approveDraft(x.id);await loadBank();msg('Versão aprovada. A atividade ainda não foi ativada.')}));
 }
 on('new',()=>{draftFrom(null);setRoute('builder')});
}
const line=(label,name,value='',type='text')=>'<label class="eq-field"><span>'+e(label)+'</span><input type="'+type+'" name="'+name+'" value="'+e(value)+'"></label>';
const area=(label,name,value='')=>'<label class="eq-field"><span>'+e(label)+'</span><textarea name="'+name+'" rows="4">'+e(value)+'</textarea></label>';
const select=(label,name,pairs,value)=>'<label class="eq-field"><span>'+e(label)+'</span><select name="'+name+'">'+escOptions(pairs,value)+'</select></label>';
function preserveEditor(){
 const f=document.forms.metadata;if(!f)return;
 const d=new FormData(f);
 for(const p of ['title','unit','source'])editor.pkg[p]=d.get(p).trim();
 editor.scope=d.get('scope');editor.seconds=Number(d.get('seconds'));
}
function builder(){
 if(!editor)draftFrom(null);const {pkg: p}=editor, q=editor.question==null?null:p.questions[editor.question];
 const bankQuestions=p.questions.map((x,i)=>'<div><div><strong>'+e(x.topic)+'</strong><small>'+e(x.id)+'</small></div>'+button('edit-q-'+i,'Editar')+'</div>').join('');
 const steps=p.steps.map((s,i)=>'<div class="eq-detail"><p><strong>'+String(i+1).padStart(2,'0')+' · '+e(p.questions.find(x=>x.id===s.questionId)?.topic||s.questionId)+'</strong></p><form class="step-form">'+select('Função','type',Object.entries(TYPES),s.type)+line('Segundos (vazio: padrão)','seconds',s.seconds??'','number')+'<label class="eq-check"><input type="checkbox" name="confidence"'+(s.confidence?' checked':'')+'> Confiança opcional</label></form>'+actions(button('up-'+i,'Subir',false,i===0),button('down-'+i,'Descer',false,i===p.steps.length-1),button('rm-'+i,'Retirar'))+'</div>').join('');
 show(head('ÁREA DOCENTE','MONTAR ATIVIDADE')+'<div class="eq-grid"><div><form name="metadata">'+line('Título','title',p.title)+line('Unidade','unit',p.unit)+area('Fonte da atividade','source',p.source)+select('Abrangência','scope',[['TODAS','TODAS'],...ctx.classes.map(x=>[x.id,x.label||x.id])],editor.scope)+line('Tempo padrão (segundos)','seconds',editor.seconds,'number')+'</form><h2>Questões</h2><div class="eq-list">'+bankQuestions+'</div><h3>'+(q?'Editar questão':'Nova questão')+'</h3><form name="question">'+line('Tópico','topic',q?.topic)+area('Enunciado','prompt',q?.prompt)+area('Alternativas (uma por linha; 2 a 8)','options',q?.options?.join('\n'))+line('Índice da alternativa esperada (0 = A)','correct',q?.correct??'','number')+area('Justificativa','explanation',q?.explanation)+area('Fonte da questão','qsource',q?.source)+actions(button('save-q','Aplicar edição',true),...(q?[button('cancel-q','Nova questão')]:[]))+'</form></div><div><h2>Sequência</h2><div id="candidate-steps">'+steps+'</div>'+(p.questions.length?'<label class="eq-field"><span>Reutilizar questão</span><select id="use-question">'+escOptions(p.questions.map(x=>[x.id,x.topic]))+'</select></label>'+actions(button('add-step','Acrescentar etapa')):'<p>Inclua uma questão para montar a primeira etapa.</p>')+actions(button('save-draft','Salvar versão em rascunho ↗',true,waiting),link('bank','Voltar ao banco'))+'<p class="eq-note">O rascunho é privado. A aprovação e a aplicação são separadas.</p></div></div>');
 stage.querySelectorAll('form').forEach(f=>f.onsubmit=ev=>ev.preventDefault());
 for(const [i,f] of [...stage.querySelectorAll('.step-form')].entries())f.onchange=()=>{const d=new FormData(f);Object.assign(p.steps[i],{type:d.get('type'),seconds:d.get('seconds')===''?null:Number(d.get('seconds')),confidence:d.get('confidence')==='on'})};
 for(let i=0;i<p.steps.length;i++){
  on('up-'+i,()=>{preserveEditor();p.steps=moveStep(p.steps,i,i-1);builder()});
  on('down-'+i,()=>{preserveEditor();p.steps=moveStep(p.steps,i,i+1);builder()});
  on('rm-'+i,()=>{preserveEditor();p.steps.splice(i,1);builder()});
 }
 for(let i=0;i<p.questions.length;i++)on('edit-q-'+i,()=>{preserveEditor();editor.question=i;builder()});
 on('cancel-q',()=>{preserveEditor();editor.question=null;builder()});
 on('add-step',()=>{preserveEditor();p.steps.push({questionId:document.querySelector('#use-question').value,type:'question',seconds:null,confidence:false});builder()});
 on('save-q',()=>{
  preserveEditor();const d=new FormData(document.forms.question), index=d.get('correct'),v={id:q?.id||crypto.randomUUID(),topic:d.get('topic').trim(),prompt:d.get('prompt').trim(),options:d.get('options').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),correct:index===''?-1:Number(index),explanation:d.get('explanation').trim(),source:d.get('qsource').trim()};
  try{validatePackage({version:1,title:'Conferência',unit:'Conferência',source:'Conferência',questions:[v],steps:[{questionId:v.id,type:'question'}]})}catch(err){emitError(err);return}
  if(q)p.questions[editor.question]=v;else{p.questions.push(v);p.steps.push({questionId:v.id,type:'question',seconds:null,confidence:false})}
  editor.question=null;msg('Questão conferida. Salve o rascunho para enviá-la ao banco.');builder();
 });
 on('save-draft',()=>work(async()=>{preserveEditor();validatePackage(p);await fb.saveVersion(p,editor.seconds,editor.scope,editor.previous);editor=null;msg('Rascunho confirmado no banco privado.');setRoute('bank')}));
}
function importPage(){
 show(head('ÁREA DOCENTE','IMPORTAR')+'<div class="eq-grid"><div><h2>Atividade preparada fora do portal</h2><p>Cole um pacote JSON v1 ou um lote docente de atividades. Nada é salvo antes da conferência.</p><label class="eq-field"><span>Arquivo JSON</span><input type="file" id="file" accept=".json,application/json"></label><label class="eq-field"><span>JSON da atividade</span><textarea id="json" rows="13"></textarea></label>'+actions(button('verify-json','Conferir importação ↗',true),link('builder','Montar manualmente'))+'</div><div id="import-preview"><h2>Conferência antes de salvar</h2><p>Nenhum pacote conferido.</p></div></div>');
 const input=document.querySelector('#json'), target=document.querySelector('#import-preview');
 let pending=null;
 const reset=()=>{pending=null;target.innerHTML='<h2>Conferência antes de salvar</h2><p>Nenhum pacote conferido.</p>'};
 input.oninput=reset;
 document.querySelector('#file').onchange=async ev=>{reset();const f=ev.target.files?.[0];if(!f)return;if(f.size>750000){msg('O arquivo excede 750 kB.');return}input.value=await f.text();reset()};
 on('verify-json',()=>{
  reset();msg('');
  try{if(new TextEncoder().encode(input.value).length>750000)throw Error('O arquivo excede 750 kB.');const pkg=JSON.parse(input.value);
   if(pkg?.format==='tl1-em-questao-batch-v1'){
    const batch=validateBatch(pkg);pending=batch;
    target.innerHTML='<h2>Lote docente · '+e(batch.activities.length)+' atividades</h2><p>TODAS · rascunhos privados · nenhuma publicação automática</p><div class="eq-list">'+batch.activities.map(p=>'<div><div><strong>'+e(p.title)+'</strong><small>'+e(p.questions.length)+' questões · '+e(p.steps.length)+' etapas</small><details><summary>Conferir conteúdo e gabarito</summary>'+p.questions.map(q=>'<p>'+e(q.prompt)+'</p><ol type="A">'+q.options.map(o=>'<li>'+e(o)+'</li>').join('')+'</ol><p>Resposta esperada: '+ABC[q.correct]+' — '+e(q.explanation)+'</p><small>'+e(q.source)+'</small>').join('')+'</details></div></div>').join('')+'</div>'+actions(button('save-batch','Importar como rascunhos ↗',true))+'<p class="eq-note">Lote retomável; não aprova nem ativa. Validação estrutural não substitui revisão acadêmica.</p>';
    on('save-batch',()=>work(async()=>{if(pending!==batch||!ctx?.admin||!confirm('Importar todos como rascunhos privados?'))return;const result=await fb.saveBatchDrafts(batch,x=>msg(x.added+' novos, '+x.unchanged+' existentes / '+x.total+' atividades.'));pending=null;msg(result.added+' rascunhos importados; '+result.unchanged+' existentes. Nenhum publicado.');await loadBank();setRoute('bank')}));return;
   }
   const steps=validatePackage(pkg);pending=pkg;
   target.innerHTML='<h2>'+e(pkg.title)+'</h2><div class="eq-list">'+steps.map(s=>'<div><div><strong>'+e(TYPES[s.type])+'</strong><p>'+e(s.prompt)+'</p><ol type="A">'+s.options.map(o=>'<li>'+e(o)+'</li>').join('')+'</ol><p>Resposta esperada: '+ABC[s.correct]+'</p><p>'+e(s.explanation)+'</p></div></div>').join('')+'</div>'+actions(button('edit-json','Revisar no construtor ↗',true))+'<p class="eq-note">Validação estrutural. Verifique fontes e conteúdo.</p>';
   on('edit-json',()=>{if(!pending)return;draftFrom(null);editor.pkg=pending;setRoute('builder')});
  }catch(err){emitError(err)}
 });
}
function historyPage(){
 show(head('ÁREA DOCENTE','HISTÓRICO')+classChooser()+(listing.length?'<div class="eq-list">'+listing.map((x,i)=>'<div><div><strong>'+e(x.title)+'</strong><small>Versão '+e(x.version||1)+'</small></div>'+button('r-'+i,'Ver relatório')+'</div>').join('')+'</div>':'<p>Nenhuma sessão concluída nesta turma.</p>')+actions(link('admin','Voltar')));
 chooseClassBindings();listing.forEach((x,i)=>on('r-'+i,()=>setRoute('report/'+encodeURIComponent(x.id))));
}
function reportPage(){
 if(!report){show(head('ÁREA DOCENTE','RELATÓRIO')+'<p>Aguardando a leitura privada do relatório.</p>');return}
 const {run,rows,id}=report;
 show(head('ÁREA DOCENTE','RELATÓRIO')+'<h2>'+e(run.title)+'</h2><p>'+e(selectedClass()?.label)+' · versão '+e(run.version||1)+'</p>'+rows.map(({item,aggregate},i)=>'<details class="eq-detail"><summary>'+String(i+1).padStart(2,'0')+' · '+e(item.prompt)+'</summary>'+bars({aggregate,options:item.options,...(item.type==='hypothesis'?{}:{correct:item.correct,explanation:item.explanation})})+'</details>').join('')+
 actions(button('csv','Exportar relatório CSV'),button('release','Liberar nesta turma após aplicação em todas'),button('override','Decisão explícita de liberação'),link('history','Voltar')));
 on('csv',()=>{
  const file=new Blob([csv([['Turma','Versão','Etapa','Alternativa','Respostas','Total respondentes','Participantes'],...rows.flatMap(({item,aggregate},i)=>item.options.map((x,j)=>[selectedClass()?.label,run.version||1,i+1,x,aggregate.counts[j],aggregate.answered,aggregate.participants]))])],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download='tl1-em-questao-relatorio.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 const release=explicit=>work(async()=>{if(!confirm(explicit?'Liberar mesmo que a outra turma ainda não tenha concluído esta versão?':'Confirmar a liberação dos detalhes individuais desta turma?'))return;const c=selectedClass();await fb.release(cid,id,ctx.classes.filter(x=>x.term===c?.term&&isActiveClass(x)),explicit);msg('Detalhes individuais liberados nesta turma.')});
 on('release',()=>release(false));on('override',()=>release(true));
}
function mine(){
 if(detail){
  show(head('ÁREA DO ESTUDANTE','MEUS RESULTADOS')+detail.map(x=>'<details class="eq-detail"><summary>'+e(x.prompt)+'</summary><p>'+(x.choice===null?'Sem resposta confirmada.':'Sua resposta: '+ABC[x.choice]+' · '+e(x.options[x.choice]))+'</p>'+(x.correct==null?'':'<p>Resposta esperada: '+ABC[x.correct]+' · '+e(x.options[x.correct])+'</p><p>'+e(x.explanation)+'</p><small>'+e(x.source)+'</small>')+'</details>').join('')+actions(button('back-mine','Voltar')));on('back-mine',()=>{detail=null;render()});return;
 }
 show(head('ÁREA DO ESTUDANTE','MEUS RESULTADOS')+classChooser()+(history.length?'<div class="eq-list">'+history.map((x,i)=>'<div><div><strong>'+e(x.title)+'</strong><p>'+e(x.summary?.sent)+' / '+e(x.summary?.steps)+' respostas confirmadas.</p><p>'+e(x.summary?.correct)+' / '+e(x.summary?.evaluated)+' respostas esperadas entre as etapas avaliáveis.</p><small>'+(x.detailsReleased?'Detalhes disponíveis.':'Detalhes aguardando liberação docente.')+'</small></div>'+(x.detailsReleased?button('details-'+i,'Abrir detalhes'):'')+'</div>').join('')+'</div>':'<p>Nenhuma sessão concluída disponível para você.</p>')+actions(link('student','Voltar')));
 chooseClassBindings();history.forEach((x,i)=>on('details-'+i,()=>work(async()=>{
  const authToken=authVersion,routeToken=routeLoad,uid=ctx?.uid;
  const result=await fb.ownDetails(x.classId,x.id);
  if(authToken!==authVersion||routeToken!==routeLoad||ctx?.uid!==uid||route()!=='mine')return;
  if(!result.length)throw Error('Nenhum detalhe disponível.');
  detail=result;
 })));
}
function render(){
 const r=route();
 if(r==='builder'&&editor&&document.forms.metadata)preserveEditor();
 nav.innerHTML=ctx?([...(quizEnabled()?[['student','Estudante']]:[]),['mine','Meus resultados'],...(prepareEnabled()?[['admin','Professor']]:[]),...(quizEnabled()&&canMonitor()?[['monitor','Monitoria']]:[]),...(quizEnabled()&&canProject()?[['project','Projeção']]:[])].map(([n,l])=>'<a href="#'+n+'"'+(r===n?' aria-current="page"':'')+'>'+l+'</a>').join('')+'<button type="button" class="secondary" id="logout">Sair</button>'):'';
 on('logout',async()=>{if(signingOut)return;signingOut=true;resetPrivateState();msg('Encerrando a sessão…');try{await fb.logout()}catch{msg('Não foi possível confirmar a saída. Entre novamente para usar o portal.')}finally{signingOut=false;render()}});
 if(r==='student'&&requestedQRBlock()===''){show(head('EM QUESTÃO','EM QUESTÃO')+'<h2>Endereço de atividade inválido</h2><p>Leia novamente o QR Code apresentado pelo professor.</p>');return}
 if(!ctx){landing();return}
 if(!routeAllowed(r)){show(head('EM QUESTÃO','EM QUESTÃO')+qrBadge()+'<p>O módulo ao vivo não está habilitado.</p>'+actions(prepareEnabled()?link('admin','Professor'):link('mine','Meus resultados')));return}
 if(r==='project'){
  if(!canProject()){show(head('EM QUESTÃO','ACESSO RESTRITO')+'<p>A projeção exige autorização para a turma.</p>');return}
  project();
 }else if(r==='mine')mine();
 else if(r==='student')student();
 else if(r==='monitor'&&canMonitor())monitor();
 else if(!ctx.admin)show(head('EM QUESTÃO','ACESSO RESTRITO')+'<p>Esta área exige autorização docente.</p>');
 else if(r==='admin')admin();else if(r==='bank'||r==='activate')bankPage(r==='activate');
 else if(r==='builder')builder();else if(r==='import')importPage();else if(r==='history')historyPage();else if(r.startsWith('report/'))reportPage();else admin();
 document.title=(stage.querySelector('h1')?.textContent||'Em questão')+' | TL1';
}
let routeLoad=0;
async function onRoute(){
 const id=++routeLoad,r=route(), c=cid;
 if(r!=='mine')detail=null;
 if(!r.startsWith('report/'))report=null;
 render();if(!ctx||!routeAllowed(r)||(!cid&&!(prepareEnabled()&&preparationRoute(r))))return;
 try{
  if(['bank','activate'].includes(r)&&prepareEnabled()){await loadBank()}
  if(r==='history'&&ctx.admin){const out=await fb.listRuns(c);if(id===routeLoad)listing=out.sort((a,b)=>ts(b.completedAt)-ts(a.completedAt))}
  if(r.startsWith('report/')&&ctx.admin){const runId=decodeURIComponent(r.slice(7));if(!/^[a-zA-Z0-9_-]{1,150}$/.test(runId))throw Error('Relatório inválido.');const out=await fb.report(c,runId);if(id===routeLoad)report={...out,id:runId}}
  if(r==='mine'&&!ctx.admin){const groups=await Promise.all(ctx.classes.filter(x=>['student','historical'].includes(x.role)).map(async x=>(await fb.history(x.id,'quiz')).map(row=>({...row,classId:x.id}))));if(id===routeLoad)history=groups.flat().sort((a,b)=>ts(b.completedAt)-ts(a.completedAt))}
  if(id===routeLoad){render();refreshOwn();refreshCounts()}
 }catch(err){if(id===routeLoad)emitError(err)}
}
let authVersion=0;
function resetPrivateState(){
 const token=++authVersion;routeLoad++;workGeneration++;waiting=false;stage.removeAttribute('aria-busy');
 ctx=null;cid='';bank=[];bankUnit='';bankBlock='';editor=null;report=null;detail=null;history=[];listing=[];subscribe();
 return token;
}
fb.watchAuth(async user=>{
 const token=resetPrivateState();
 if(!user){msg('');render();return}
 try{const current=await fb.context();if(token!==authVersion)return;ctx=current;const requestedClass=new URLSearchParams(location.search).get('turma');const target=ctx.classes.find(c=>c.id===requestedClass),requestedStaff=route()==='monitor'&&target?.role==='monitor'&&target.scopes?.includes('quiz')&&ctx.config.quizMonitorEnabled===true||route()==='project'&&target?.role==='projector';cid=(ctx.admin||requestedStaff?target?.id:null)||ctx.activeClassId||ctx.mainClassId||ctx.classes[0]?.id||'';subscribe();onRoute()}catch(err){if(token===authVersion)emitError(err)}
});
addEventListener('hashchange',onRoute);
addEventListener('online',()=>{if(ctx)subscribe()});
addEventListener('offline',()=>{
 scopeVersion++;ownVersion++;refreshId++;workGeneration++;waiting=false;stage.removeAttribute('aria-busy');ownKey='';stageId='';synced=false;live=null;listening=false;counts=null;joined=false;stored=null;selected=null;confidence='';
 sub?.();sub=null;resetClock();clearTimeout(reconnectTimer);reconnectTimer=null;render();msg('Sem conexão confirmada. Nenhum registro foi declarado concluído.');
});
document.addEventListener('fullscreenchange',()=>{if(quizEnabled()&&route()==='project'&&canProject())project()});
async function refreshControllerClock(v,scope,c){
 const now=performance.now();
 if(clockPending||now<nextClockSample)return;
 clockPending=true;nextClockSample=now+15000;
 try{
  const server=await fb.sampleControllerClock(c,v);
  if(scope!==scopeVersion||v.runId!==live?.runId)return;
  const monotonic=performance.now();
  clockSample={server,monotonic};
  nextClockSample=monotonic+120000;
 }catch(err){
  if(scope===scopeVersion&&err?.code!=='unavailable'&&err?.code!=='deadline-exceeded')console.warn('Relógio servidor não confirmado nesta rodada.');
 }finally{
  if(scope===scopeVersion)clockPending=false;
 }
}
setInterval(()=>{
 drawClock();
 if(!quizEnabled()||!ctx?.admin||route()!=='admin'||!synced||waiting||!navigator.onLine)return;
 const v=live,c=cid,scope=scopeVersion,deadline=ctx.config.quizDeadlineCloseEnabled===true;
 if(deadline&&v?.phase==='question')void refreshControllerClock(v,scope,c);
 const task=controllerWork(v,deadline,serverNow());
 if(!task||(lastAuto?.key===task.key&&performance.now()<lastAuto.retryAt))return;
 lastAuto={key:task.key,retryAt:performance.now()+10000};
 work(async()=>{
  try{
   if(task.action==='finish')await fb.finish(c,v);
   else await fb.close(c,v,{deadlineOnly:task.action==='expiry'});
  }catch(err){
   if(scope!==scopeVersion)return;
   // The teacher machine may be ahead; only the Rules clock opens automatic closing.
   if(task.action==='expiry'&&err?.code==='permission-denied')return;
   throw err;
  }
 });
},500);

setInterval(()=>{if(document.visibilityState==='visible')refreshCounts()},20000);
render();
