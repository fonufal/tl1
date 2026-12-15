// Candidate entry + real UI + deterministic store fixture; not a Firestore rules test.
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs/promises'), path=require('node:path'), http=require('node:http');
const {chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'../../..'), content={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html'};
const fixture=`
 const p=new URL(location.href).searchParams,role=p.get('role')||'student';
 let active=null,own=null,joined=false,cb=null,logged=true,bank=[];
 const lobby={runId:'r1',title:'Atividade fictícia',total:1,phase:'lobby',index:-1};
 const step={...lobby,index:0,phase:'question',stepId:'s001',type:'reconsider',prompt:'Enunciado fictício para conferência',options:['Alfa','Beta'],confidenceEnabled:true,openedAt:{toMillis:()=>Date.now()},seconds:30};
 export const context=async()=>({uid:'fixture',admin:role==='admin',activeClassId:role==='student'?'a':null,mainClassId:'a',classes:[{id:'a',label:'Turma de teste',term:'HOM',role,scopes:role==='monitor'?['quiz']:[]},...(role==='student'?[{id:'archive',status:'archived',label:'Oferta anterior',term:'ANT',role:'historical'}]:[])],config:{quizEnabled:true,quizMonitorEnabled:role==='monitor'}});
 let watcher;
 export const watchAuth=f=>{watcher=f;setTimeout(()=>f({uid:'fixture'}),0);return ()=>{}};
 export const login=async()=>watcher({uid:'fixture'});
 export const logout=async()=>{logged=false;watcher(null)};
 export const watchLive=(c,f)=>{cb=f;active=role==='student'?lobby:['projector','monitor'].includes(role)?step:null;setTimeout(()=>f(active,false),0);return ()=>{}};
 export const getJoined=async()=>joined;
 export const ownAnswer=async()=>own;
 export const acknowledge=async()=>{joined=true;setTimeout(()=>{active=step;cb(active,false)},20);return true};
 export const answer=async(c,v,choice,confidence)=>{own={choice,confidence};return {saved:own,same:true}};
 export const listActivities=async()=>bank;
 export const saveVersion=async(pkg,defaultSeconds,scope)=>{bank.push({id:'fixture',package:pkg,status:'draft',scope,defaultSeconds});return 'fixture'};
 export const history=async c=>c==='archive'?[]:[{id:'r2',title:'Sessão fictícia anterior',summary:{sent:0,steps:1,evaluated:0,correct:0},detailsReleased:false}];
 export const counts=async()=>({participants:1,answered:0});
 export const approveDraft=async()=>{bank[0].status='approved'};
 export const activate=async()=>{cb(active=lobby,false)};
 export const next=async()=>{cb(active=step,false)};
 export const close=async()=>{cb(active={...step,phase:'result',correct:1,explanation:'Justificativa fictícia',aggregate:{counts:[0,1],answered:1,missing:0,participants:1}},false)};
 export const finish=async()=>{cb(active={...step,phase:'ended'},false)};
 export const extend=async()=>{};
 export const monitorAction=async(c,v,action)=>{if(role!=='monitor')throw Error('Denied');cb(active=action==='close'?{...v,phase:'closed'}:{...v,seconds:v.seconds+30},false);return true};
 `;
test('Entrada aprovada, controles e privacidade de apresentação em Chromium desktop e celular emulado', async()=>{
 const server=http.createServer(async(req,res)=>{
  try{const p=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!p.startsWith(root+path.sep))throw Error();
   res.setHeader('Content-Type',content[path.extname(p)]||'application/octet-stream');res.end(p.endsWith('/live-store.js')?fixture:await fs.readFile(p));}
  catch{res.statusCode=404;res.end();}
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 let browser;
 try{
  browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
  const url='http://127.0.0.1:'+server.address().port+'/portal/em-questao/homologacao.html';
  const phone=await browser.newContext(devices['Pixel 7']), desktop=await browser.newContext({viewport:{width:1366,height:768}});
  const errors=[];
  const s=await phone.newPage();s.on('pageerror',e=>errors.push(e.message));
  await s.goto(url+'?role=student&turma=archive#student');
  assert.equal(await s.locator('#class').count(),0);
  await s.getByRole('button',{name:'Entrar na atividade'}).click();
  await s.getByRole('button',{name:'A Alfa'}).click();
  await s.getByLabel('Confiança na resposta',{exact:false}).selectOption('high');
  await s.getByRole('button',{name:'Enviar resposta'}).click();
  await s.getByRole('heading',{name:'Resposta registrada'}).waitFor();
  await s.goto(url+'?role=student#admin');await s.getByRole('heading',{name:'ACESSO RESTRITO'}).waitFor();
  await s.goto(url+'?role=student#mine');await s.getByText('Sessão fictícia anterior').waitFor();
  assert.equal(await s.getByRole('button',{name:'Abrir detalhes'}).count(),0);
  const projector=await desktop.newPage();projector.on('pageerror',e=>errors.push(e.message));
  await projector.goto(url+'?role=projector#project');await projector.getByText('Enunciado fictício para conferência').waitFor();
  assert.equal(await projector.getByRole('button',{name:'Encerrar respostas'}).count(),0);
  assert.equal(await projector.getByText('Resposta esperada').count(),0);
  assert.equal(await projector.getByRole('button',{name:'Tela cheia'}).count(),1);
  const mon=await desktop.newPage();mon.on('pageerror',e=>errors.push(e.message));
  await mon.goto(url+'?role=monitor#monitor');await mon.getByRole('button',{name:'Prorrogar 30 segundos'}).waitFor();
  assert.equal(await mon.getByRole('link',{name:'Banco'}).count(),0);
  await mon.getByRole('button',{name:'Prorrogar 30 segundos'}).click();
  mon.on('dialog',d=>d.accept());await mon.getByRole('button',{name:'Encerrar coleta de respostas'}).click();
  await mon.getByText('Aguardando apuração docente',{exact:true}).waitFor();
  await mon.goto(url+'?role=monitor#admin');await mon.getByRole('heading',{name:'ACESSO RESTRITO'}).waitFor();
  const t=await desktop.newPage();t.on('pageerror',e=>errors.push(e.message));
  await t.goto(url+'?role=admin#builder');await t.getByLabel('Título',{exact:true}).fill('Pacote em rascunho');
  await t.getByLabel('Unidade',{exact:true}).fill('Unidade fictícia');
  await t.getByLabel('Fonte da atividade').fill('Fonte fictícia');
  await t.getByLabel('Tópico').fill('Tópico fictício');
  await t.getByLabel('Enunciado').fill('Enunciado fictício');
  await t.getByLabel('Alternativas (uma por linha; 2 a 8)').fill('Alfa\nBeta');
  await t.getByLabel('Índice da alternativa esperada (0 = A)').fill('1');
  await t.getByLabel('Justificativa').fill('Explicação fictícia');
  await t.getByLabel('Fonte da questão').fill('Fonte da questão fictícia');
  await t.getByRole('button',{name:'Aplicar edição'}).click();
  await t.getByRole('button',{name:'Salvar versão em rascunho'}).click();
  await t.getByText('Pacote em rascunho').waitFor();
  t.on('dialog',d=>d.accept());await t.getByRole('button',{name:'Aprovar'}).click();
  await t.getByText('v1 · Aprovada · TODAS').waitFor();
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(ok=>server.close(ok))}
});
