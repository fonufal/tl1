const idPattern=/^[A-Za-z0-9_-]{1,120}$/;
export function validId(x){return typeof x==='string'&&idPattern.test(x);}
function str(x,n){return typeof x==='string'&&x.trim().length>0&&x.trim().length<=n;}
function bounded(x,min,max){return Number.isInteger(x)&&x>=min&&x<=max;}
export function validGrade(x){return typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=10;}
export function presentationClasses(ctx){
 if(!ctx?.admin||typeof ctx.config?.activeTerm!=='string'||!ctx.config.activeTerm)return [];
 return (ctx.classes??[]).filter(x=>validId(x.id)&&x.role==='admin'&&x.term===ctx.config.activeTerm&&(!x.status||x.status==='active'));
}
export function presentationTargets(ctx,scope='TODAS'){
 const classes=presentationClasses(ctx),ids=[...new Set(classes.map(x=>x.id))];
 const targets=scope==='TODAS'?ids:Array.isArray(scope)?[...new Set(scope)]:[scope];
 if(!targets.length||targets.length>2||targets.some(id=>!ids.includes(id)))throw Error('Escolha uma ou duas turmas ativas da oferta vigente.');
 return targets;
}
export function activityInput(x){
 if(!str(x.name,180)||!str(x.instructions,6000)||!['oral','delivery'].includes(x.kind)||!['individual','group'].includes(x.mode)||!['pdf','link','both'].includes(x.format)||!bounded(x.seconds,60,1800)||!bounded(x.ratingSeconds,10,300)||!Array.isArray(x.topics)||(x.topics.length<1&&!(x.kind==='delivery'&&x.mode==='individual'&&x.peer===true))||x.topics.length>180||x.topics.some(t=>!str(t,500)))throw Error('Preencha todos os campos e informe de 1 a 180 tópicos.');
 const topics=x.topics.map(t=>t.trim());
 if(new Set(topics.map(t=>t.normalize('NFKC').toLocaleLowerCase('pt-BR'))).size!==topics.length)throw Error('Remova tópicos duplicados.');
 if(x.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!Number.isFinite(Date.parse(x.date+'T00:00:00Z'))||new Date(x.date+'T00:00:00Z').toISOString().slice(0,10)!==x.date))throw Error('Data civil inválida.');
 if(x.kind==='delivery'&&(!Number.isFinite(x.deadlineMillis)||x.deadlineMillis<=0))throw Error('Informe o prazo de entrega.');
 const peerDelivery=x.kind==='delivery'&&x.peer===true,peerReviewCount=peerDelivery?Number(x.peerReviewCount??3):0;
 if(peerDelivery&&(!bounded(peerReviewCount,1,10)||x.mode!=='individual'||!Number.isFinite(x.peerDeadlineMillis)||x.peerDeadlineMillis<=x.deadlineMillis))throw Error('Avaliação de entregas: atividade individual, 1 a 10 avaliações e prazo posterior à entrega.');
 return {commonDelivery:peerDelivery&&topics.length===0,peerReviewCount,peerDeadlineMillis:peerReviewCount?x.peerDeadlineMillis:null,name:x.name.trim(),instructions:x.instructions.trim(),kind:x.kind,mode:x.mode,format:x.format,seconds:x.seconds,ratingSeconds:x.ratingSeconds,peer:x.peer===true,date:x.date||'',deadlineMillis:x.kind==='delivery'?x.deadlineMillis:null,topics};
}
export function restrictedLink(input,format='link'){
 let url;
 try{url=new URL(input.trim());}catch{throw Error('Informe um endereço HTTPS do Drive institucional ou do SIGAA.');}
 const host=url.hostname.toLowerCase();
 if(url.protocol!=='https:'||url.username||url.password||url.port||input.length>2048||!['drive.google.com','docs.google.com','sigaa.sig.ufal.br','sigaa.ufal.br'].includes(host))throw Error('Use somente link HTTPS do Drive ou SIGAA, com acesso restrito.');
 if(format==='pdf'){
  const id=host==='drive.google.com'?(url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{1,160})(?:\/(?:view|preview|edit))?\/?$/)?.[1]??(url.pathname==='/open'?url.searchParams.get('id'):null)):null;
  if(!id||!/^[A-Za-z0-9_-]{1,160}$/.test(id))throw Error('Para PDF, use o link privado do arquivo no Drive, ou registre uma entrega já feita no SIGAA.');
  // Save only the canonical identifier; URL sharing parameters are not authorization.
  return 'https://drive.google.com/file/d/'+id+'/view';
 }
 if(host==='drive.google.com'&&!/^\/(?:file\/d\/[A-Za-z0-9_-]+(?:\/.*)?|open)$/.test(url.pathname))throw Error('Compartilhe o arquivo, não a pasta.');
 return url.href;
}
export function voteSummary(votes,expected){
 const scores=votes.filter(v=>validGrade(v.score)).map(v=>v.score);
 return {expected:Math.max(0,expected),received:scores.length,mean:scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length*100)/100:null};
}
export function shuffled(items,random=Math.random){
 const out=[...items];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
 return out;
}
export function remaining(openedAtMs,seconds,now=Date.now()){
 if(!Number.isFinite(openedAtMs)||!Number.isFinite(seconds))return 0;
 return Math.max(0,Math.ceil((openedAtMs+seconds*1000-now)/1000));
}
function csvCell(v){return '"'+String(v??'').replace(/^[\s\uFEFF]*[=+\-@\t\r\n]/,"'$&").replace(/"/g,'""')+'"';}
export function toCsv(rows){return '\ufeff'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');}

export function externalDeliveryLink(input){
 let u;try{u=new URL(String(input).trim())}catch{throw Error('Informe um link HTTPS válido.')}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>2048||!u.hostname.includes('.')||/^(?:localhost|.*\.(?:local|internal))$/i.test(u.hostname)||/^[\d.]+$/.test(u.hostname))throw Error('Use um endereço HTTPS de arquivo ou vídeo.');
 if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(u.hostname)){
  const v=u.hostname==='youtu.be'?u.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/)?.[1]:u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
  if(!v||!/^[A-Za-z0-9_-]{11}$/.test(v))throw Error('Informe o endereço de um vídeo do YouTube.');
  return 'https://www.youtube.com/watch?v='+v;
 }
 if(u.hostname==='drive.google.com'||u.hostname==='docs.google.com')return restrictedLink(u.href,'link');
 return u.href;
}
