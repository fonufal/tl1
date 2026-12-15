import {context,watchAuth,login,logout,loadOwn,loadOffice,storeWindow,storeLocation,storeCorrection,registeredHistory,requestReview,reviewRequests}
  from './firebase.mjs';
import {PHASES,TIMES,LABELS,totals,matrix,effectiveHistory} from './core.mjs';

const stage=document.querySelector('#stage'), exit=document.querySelector('#signout');
let self=null, selected='', epoch=0;
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=s=>String(s??'').split('-').reverse().join('/');
const courses=c=>escape([c.label??c.id,c.term].filter(Boolean).join(' · '));
const option=(value,label)=>'<option value="'+escape(value)+'">'+escape(label)+'</option>';
function page(title,html) {
  stage.innerHTML='<section class="freq-page"><p class="meta">TEORIA LINGUÍSTICA 1 · HOMOLOGAÇÃO</p><h1><span class="cut" data-word="'+title+'">'+title+'</span></h1>'+html+'</section>';
}
function report(message) { const e=document.querySelector('#feedback');if(e)e.textContent=message; }
function currentClass(){return self?.classes.find(c=>c.id===selected);}
function form(id,handler) {
  document.querySelector('#'+id)?.addEventListener('submit',async e=>{
    e.preventDefault();
    const button=e.currentTarget.querySelector('button[type=submit]'), ticket=epoch;
    button.disabled=true; report('Verificando com o servidor…');
    try {await handler(new FormData(e.currentTarget));}
    catch(err){if(ticket===epoch)report(err.message||'Não foi possível confirmar a operação.');}
    finally {button.disabled=false;}
  });
}
function selectClass(){
  if(!self.admin)return '';
  return '<label for="turma">Turma</label><select id="turma">'+self.classes.map(c=>option(c.id,c.label??c.id)).join('')+'</select>';
}
function selector(){
  const s=document.querySelector('#turma'); if(s){ s.value=selected;s.onchange=()=>{selected=s.value;load();}; }
}
function showHistory(items) {
  const x=totals(items),archived=currentClass()?.role==='historical';
  const links=self.classes.filter(c=>c.role==='historical'&&c.id!==selected).map(c=>'<li><a href="?arquivo='+encodeURIComponent(c.id)+'">'+courses(c)+'</a></li>').join('');
  const archive=(archived&&self.activeClassId?'<p><a href="./candidata.html">Voltar à turma atual</a></p>':'')+(links?'<h2>Ofertas anteriores</h2><ul>'+links+'</ul>':'');
  page('FREQUÊNCIA',selectClass()+'<div class="freq-grid"><div><div class="freq-stats"><div><small>Presenças</small><b>'+x.present+'</b></div><div><small>Faltas</small><b>'+x.absent+'</b></div><div><small>Frequência</small><b>'+(x.defined?Math.round(100*x.present/x.defined)+'%':'—')+'</b></div></div><p class="freq-note">Tempos definidos: '+x.defined+' · Pendentes: '+x.pending+'. O SIGAA continua sendo o registro oficial.</p><p>'+(self.config?.attendanceAutoEnabled===true?'Chamadas por QR dependem da janela habilitada pelo professor.':'Chamadas por QR indisponíveis nesta homologação.')+' Informe somente o necessário para conferir uma etapa.</p><form id="review-form" class="call-state"><h2>Solicitar conferência</h2><label for="review-date">Data do encontro</label><input id="review-date" name="date" type="date" required><label for="review-phase">Tempos</label><select id="review-phase" name="phase">'+PHASES.map(p=>option(p,TIMES[p])).join('')+'</select><label for="review-reason">Motivo (sem dados sensíveis)</label><textarea id="review-reason" name="reason" maxlength="500" required></textarea><div class="freq-actions"><button class="primary" type="submit">Enviar solicitação</button></div><p id="feedback" role="status"></p></form></div><div><h2>Meu histórico</h2><ul>'+items.sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(i=>'<li>'+escape(date(i.date))+' · '+escape(TIMES[i.phase])+' · '+escape(LABELS[i.state])+(i.origin==='admin'?' (administrativo)':'')+'</li>').join('')+'</ul>'+(items.length?'':'<p>Nenhum registro confirmado para esta turma.</p>')+'</div></div>');
  selector();
  if(archive)stage.querySelector('.freq-page').insertAdjacentHTML('beforeend',archive);
  if(archived)document.querySelector('#review-form')?.remove();
  const id=selected,ticket=epoch;
  form('review-form',async d=>{
    const created=await requestReview(id,{date:d.get('date'),phase:d.get('phase'),reason:d.get('reason')});
    if(epoch===ticket)report(created?'Solicitação confirmada. Ela não é comprovante de presença.':'Já há uma solicitação registrada para esta etapa.');
  });
}
function point(){
  return new Promise((resolve,reject)=>{
    if(!navigator.geolocation){reject(Error('Dispositivo sem geolocalização.'));return;}
    navigator.geolocation.getCurrentPosition(({coords:c})=>resolve({latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy}),
      ()=>reject(Error('Não foi possível capturar a posição do local. Confira a permissão e tente novamente.')),
      {enableHighAccuracy:true,maximumAge:0,timeout:15000});
  });
}
function showOffice({windows,locations,members}){
  const dates=[...new Set(windows.map(w=>w.date))].sort();
  page('CHAMADA',selectClass()+'<p>'+courses(currentClass())+'</p><p class="freq-note">O QR só registra presença quando o serviço está habilitado e a janela está aberta. Nenhuma ausência é criada automaticamente.</p><p id="feedback" role="status" aria-live="polite"></p><div class="freq-grid"><div><form id="local-form" class="call-state"><h2>Local da turma</h2><label for="local-id">Identificador do local</label><input id="local-id" name="id" type="text" required maxlength="64" pattern="[A-Za-z0-9_-]+"><label for="local-name">Nome do local</label><input id="local-name" name="name" required maxlength="100"><label for="raio">Raio experimental, em metros</label><input id="raio" name="radius" required type="number" min="1" max="500" value="50"><div class="freq-actions"><button id="captar" type="button" class="secondary">Capturar local atual</button><button type="submit" class="primary">Salvar local</button></div><p id="precisao" class="freq-note"></p></form><form id="janela-form" class="call-state"><h2>Janelas programadas</h2><label for="dia">Data</label><input id="dia" name="date" type="date" required><label for="etapa">Etapa</label><select id="etapa" name="phase">'+PHASES.map(p=>option(p,TIMES[p])).join('')+'</select><label for="hora">Hora de Maceió</label><input id="hora" name="time" type="time" required><label for="minutos">Minutos</label><input id="minutos" name="minutes" type="number" min="1" max="60" value="3" required><label for="local">Local</label><select id="local" name="locationId" required>'+locations.map(l=>option(l.id,l.name)).join('')+'</select><label><input name="cancelled" type="checkbox"> Cancelar esta etapa</label><div class="freq-actions"><button type="submit" class="primary">Salvar etapa</button></div></form><h2>Etapas cadastradas</h2><ul>'+windows.map(w=>'<li>'+escape(date(w.date))+' · '+escape(TIMES[w.phase])+(w.cancelled?' · Cancelada':'')+' · versão '+escape(w.version??0)+'</li>').join('')+'</ul></div><div><form id="pendencias-form" class="call-state"><h2>Solicitações de conferência</h2><label for="pendencias-etapa">Etapa</label><select id="pendencias-etapa" name="window" required>'+windows.filter(w=>!w.cancelled).map(w=>option(w.id,date(w.date)+' · '+TIMES[w.phase])).join('')+'</select><div class="freq-actions"><button type="submit" class="secondary">Consultar</button></div><ul id="pendencias"></ul></form><form id="correcao-form" class="call-state"><h2>Conferir ou lançar presença</h2><label for="member">Estudante vinculado</label><select id="member" name="uid" required>'+members.filter(m=>m.id).map(m=>option(m.id,(m.name??'Sem nome')+(m.status==='Ativo'?'':' · '+m.status))).join('')+'</select><label for="data-correcao">Encontro</label><select id="data-correcao" name="date" required>'+dates.map(d=>option(d,date(d))).join('')+'</select><label for="tempos">Tempos</label><select id="tempos" name="phase">'+[...PHASES,'both'].map(p=>option(p,TIMES[p]??'Todos os quatro tempos')).join('')+'</select><label for="resultado">Resultado conferido</label><select id="resultado" name="state"><option value="present">Presença</option><option value="absent">Falta após conferência</option></select><label for="motivo">Motivo (não inclua dados sensíveis)</label><textarea id="motivo" name="reason" rows="3" maxlength="500" required></textarea><div class="freq-actions"><button type="submit" class="primary">Salvar e confirmar</button></div></form><div class="call-state"><h2>Matriz da turma</h2><p>Exportação privada para conferência. Célula vazia significa etapa indefinida ou cancelada; a matriz inclui vínculos sem primeiro ingresso e históricos a conferir. Não lançar no SIGAA sem validação.</p><button id="exportar" type="button" class="secondary">Baixar CSV</button></div></div></div>');
  selector();
  const id=selected,ticket=epoch;
  let locationCandidate;
  document.querySelector('#captar').onclick=async()=>{
    locationCandidate=null;
    try {
      const candidate=await point();
      if(epoch!==ticket)return;
      locationCandidate=candidate;
      document.querySelector('#precisao').textContent='Precisão informada: '+Math.round(candidate.accuracy)+' m. Confira se está no local antes de salvar.';
    }catch(err){if(epoch===ticket)report(err.message);}
  };
  form('local-form',async d=>{
    if(!locationCandidate)throw Error('Capture e confira o local antes de salvar.');
    await storeLocation(id,d.get('id'),{...locationCandidate,name:d.get('name'),radius:Number(d.get('radius'))});
    if(epoch===ticket)await load('Local confirmado pelo servidor.');
  });
  form('janela-form',async d=>{
    await storeWindow(id,{date:d.get('date'),phase:d.get('phase'),time:d.get('time'),minutes:Number(d.get('minutes')),locationId:d.get('locationId'),cancelled:d.has('cancelled')});
    if(epoch===ticket)await load('Janela salva.');
  });
  form('pendencias-form',async d=>{
    const window=windows.find(w=>w.id===d.get('window'));
    if(!window)throw Error('Selecione uma etapa.');
    const rows=await reviewRequests(id,window.id);
    const states=await Promise.all(rows.map(r=>registeredHistory(id,r.id)));
    if(epoch!==ticket)return;
    const target=document.querySelector('#pendencias');
    target.replaceChildren(...rows.map((r,i)=>{
      const li=document.createElement('li'),student=members.find(m=>m.id===r.id),resolution=states[i].find(x=>x.id===window.id);
      li.textContent=(student?.name??'Vínculo indisponível')+' · '+(resolution?LABELS[resolution.state]:'Aguardando conferência')+' · '+r.reason;
      return li;
    }));
    report(rows.length?'Solicitações consultadas.':'Nenhuma solicitação para esta etapa.');
  });
  form('correcao-form',async d=>{
    const written=await storeCorrection(id,{uid:d.get('uid'),date:d.get('date'),phases:d.get('phase')==='both'?PHASES:[d.get('phase')],state:d.get('state'),reason:d.get('reason')});
    if(epoch===ticket)report(written.length?'Resultado confirmado pelo servidor.':'Sem alteração: resultado já registrado.');
  });
  document.querySelector('#exportar').onclick=async e=>{
    const b=e.currentTarget;b.disabled=true;
    try {
      const data=[];
      for(const m of members) data.push({name:m.name,officialId:m.officialId,status:m.status,history:m.id?effectiveHistory(await registeredHistory(id,m.id),windows):[]});
      if(epoch!==ticket)return;
      const url=URL.createObjectURL(new Blob([matrix(data,dates)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
      a.href=url;a.download='frequencia-conferencia.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      report('CSV privado preparado. Confira registros indefinidos antes de usar no SIGAA.');
    }catch(err){if(epoch===ticket)report(err.message);}finally{b.disabled=false;}
  };
}
async function load(message=''){
  const ticket=++epoch;
  const snapshot=self, classId=selected;
  try {
    const data=snapshot.admin?await loadOffice(classId):await loadOwn(classId);
    if(ticket!==epoch)return;
    if(snapshot.admin)showOffice(data); else showHistory(data);
    report(message);
  }catch(err){
    if(ticket!==epoch)return;
    page('FREQUÊNCIA','<p role="status">'+escape(err.message||'Não foi possível confirmar os dados no servidor.')+'</p>');
  }
}
watchAuth(async user=>{
  const ticket=++epoch;self=null;selected='';exit.hidden=!user;
  if(!user){page('FREQUÊNCIA','<p>Acesso à frequência em homologação. Os QR Codes ainda não registram presença.</p><button id="entrar" class="primary" type="button">Entrar com Google ↗</button><p id="feedback" role="status"></p>');document.querySelector('#entrar').onclick=async()=>{try{await login();}catch(err){if(ticket===epoch)report('Não foi possível entrar com Google.');}};return;}
  page('FREQUÊNCIA','<p role="status">Verificando autorização no servidor…</p>');
  try {
    const ctx=await context();if(ticket!==epoch)return;
    if(!ctx.classes.length)throw Error('Nenhuma turma autorizada.');
    const requested=new URLSearchParams(location.search).get('arquivo');
    self=ctx;selected=ctx.classes.find(x=>x.id===requested&&x.role==='historical')?.id||ctx.activeClassId||ctx.mainClassId||ctx.classes[0].id;
    const chosen=ctx.classes.find(x=>x.id===selected);
    if(!ctx.admin&&!['student','historical'].includes(chosen?.role))throw Error('A frequência não está disponível para esta conta.');
    await load();
  }catch(err){if(ticket===epoch)page('FREQUÊNCIA','<p role="status">'+escape(err.message)+'</p>');}
});
exit.onclick=async()=>{++epoch;stage.replaceChildren();await logout();};
