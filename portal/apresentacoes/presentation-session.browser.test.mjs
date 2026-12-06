// Execute só em emuladores vazios e isolados: a suíte limpa o namespace demo-tl1-portal.
// Use configuração local com auth + firestore em 127.0.0.1, portas exclusivas.
// firebase emulators:exec --project demo-tl1-portal --config <config-local> --only auth,firestore \
//   'node portal/apresentacoes/presentation-session.browser.test.mjs'
// SDK ESM do CDN: firebase-app.js, firebase-auth.js e firebase-firestore.js, versão 11.10.0.
// Em Chromium empacotado (@sparticuz), configure FONTCONFIG_PATH se necessário.
// Integração local: emuladores auth + firestore, projeto fixo demo-tl1-portal.
// Indique TL1_FIREBASE_SDK_DIR com SDK ESM 11.10.0 e TL1_CHROMIUM com seu executável.
// Dependências de teste: firebase, @firebase/rules-unit-testing e playwright-core.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {initializeApp,deleteApp} from 'firebase/app';
import {connectAuthEmulator,getAuth,GoogleAuthProvider,signInWithCredential} from 'firebase/auth';
import {doc,writeBatch,Timestamp} from 'firebase/firestore';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const config={projectId:'demo-tl1-portal',apiKey:'demo-tl1-session',authDomain:'localhost'};
const authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST,dbHost=process.env.FIRESTORE_EMULATOR_HOST;
assert.match(authHost??'',/^127\.0\.0\.1:\d+$/);
assert.match(dbHost??'',/^127\.0\.0\.1:\d+$/);
const sdk=resolve(process.env.TL1_FIREBASE_SDK_DIR),sdkPath='/__sdk__/',fixture='/__signin__.html';
assert.ok(process.env.TL1_CHROMIUM);
const allowed=new Set([authHost,dbHost]),cdn='https://www.gstatic.com/firebasejs/11.10.0/';
const users=['alfa','beta','prof'].map((sub,i)=>({sub:'tl1-pilot-'+sub,email:sub+'@pilot-test.invalid.ufal.br',label:'Pessoa Fictícia '+i,c:'browser-'+sub}));
const [a,b,prof]=users,term='browser-fixture',activity='entrega-ficticia',topic='topico-ficticio';
const feedback='Devolutiva exclusiva de Alfa',grade=8.7,history='/portal/apresentacoes/live.html#mine';
const app=initializeApp(config,'synthetic-fixture');
const auth=getAuth(app);connectAuthEmulator(auth,'http://'+authHost,{disableWarnings:true});
const env=await initializeTestEnvironment({projectId:config.projectId,firestore:{rules:await readFile(resolve(root,'portal/live/firestore.candidate.rules'),'utf8')}});
const cred=p=>GoogleAuthProvider.credential(JSON.stringify({sub:p.sub,email:p.email,email_verified:true}));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css'};
const server=createServer(async (req,res)=>{
 try{
  const p=new URL(req.url,'http://127.0.0.1').pathname,base=p.startsWith(sdkPath)?sdk:root,f=resolve(base,p.startsWith(sdkPath)?p.slice(sdkPath.length):'.'+p);
  assert.ok(f.startsWith(base+sep));
  let data=p===fixture?'<!doctype html><meta charset="utf-8"><title>Fixture TL1</title>':p==='/apresentacoes/firebase-config.js'?'export const FIREBASE_CONFIG='+JSON.stringify(config)+';':await readFile(f);
  if(['.js','.mjs','.html'].includes(extname(p)))data=String(data).replaceAll(cdn,sdkPath);
  if(p==='/portal/live/firebase.js')data+='\nimport {connectAuthEmulator as fixtureAuth} from "/__sdk__/firebase-auth.js";\nimport {connectFirestoreEmulator as fixtureDb} from "/__sdk__/firebase-firestore.js";\nfixtureAuth(auth,"http://'+authHost+'",{disableWarnings:true});fixtureDb(db,"127.0.0.1",'+Number(dbHost.split(':')[1])+');';
  res.writeHead(200,{'Content-Type':mime[extname(p)]??'application/octet-stream','Cache-Control':'no-store'}).end(data);
 }catch{res.writeHead(404).end();}
});
async function seed(){
 for(const p of users)p.uid=(await signInWithCredential(auth,cred(p))).user.uid;
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore(),batch=writeBatch(db),cls=(c,...p)=>doc(db,'portalV2Classes',c,...p);
  batch.set(doc(db,'admins',prof.uid),{active:true});
  batch.set(doc(db,'portalV2Config','current'),{enabled:true,activeTerm:term,classIds:[a.c,b.c],presentationsEnabled:true,attendanceCandidate:true,quizEnabled:true,voiceStudyEnabled:true});
  for(const p of [a,b]){
   batch.set(cls(p.c),{label:p.label,term,status:'active'});
   batch.set(cls(p.c,'eligibleEmails',p.email),{name:p.label,active:true,uid:''});
   batch.set(doc(db,'portalV2Offers',term,'emailAssignments',p.email),{classId:p.c,active:true});
  }
  const at=Timestamp.fromMillis(Date.now()-1000);
  batch.set(cls(a.c,'presentationActivities',activity),{name:'Apresentação fictícia',published:true,kind:'delivery',mode:'individual',format:'both',locked:false,seconds:180,ratingSeconds:30,scope:[a.c]});
  batch.set(cls(a.c,'presentationActivities',activity,'reviews',topic),{grade,note:feedback,reviewedBy:prof.uid,reviewedAt:at,confirmed:false});
  await batch.commit();
 });
}
async function signIn(page,origin,p){
 await page.goto(origin+fixture);
 const uid=await page.evaluate(async({sub,email})=>{
  const {auth}=await import('/portal/live/firebase.js');
  const {GoogleAuthProvider,signInWithCredential}=await import('/__sdk__/firebase-auth.js');
  const credential=GoogleAuthProvider.credential(JSON.stringify({sub,email,email_verified:true}));
  return (await signInWithCredential(auth,credential)).user.uid;
 },p);
 assert.equal(uid,p.uid);
}
async function visit(page,origin,dest,uid){
 await page.goto(origin+dest);
 const found=await page.evaluate(async()=>{const {auth}=await import('/portal/live/firebase.js');await auth.authStateReady();return auth.currentUser?.uid??null;});
 assert.equal(found,uid,'Sessão da rota '+dest);
}
async function visible(page,s){
 const text=page.getByText(s,{exact:true});
 await text.waitFor({state:'attached'});
 assert.equal(await text.evaluate(el=>!el.closest('[hidden]')&&getComputedStyle(el).visibility!=='hidden'),true);
}
let browser;
try{
 await env.clearFirestore();
 await seed();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const host='127.0.0.1:'+server.address().port,origin='http://'+host;
 allowed.add(host);
 browser=await chromium.launch({executablePath:process.env.TL1_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function device(viewport,isMobile){
  const ctx=await browser.newContext({viewport,isMobile,hasTouch:isMobile});
  await ctx.route('**/*',r=>allowed.has(new URL(r.request().url()).host)?r.continue():r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(12000);return page;
 }
 const desktop=await device({width:1440,height:900},false);
 const phone=await device({width:390,height:844},true);
 const teacher=await device({width:1200,height:850},false);
 await signIn(desktop,origin,a);
 await visit(desktop,origin,'/portal/acesso/index.html',a.uid);
 await visible(desktop,'Olá, '+a.label+'!');
 assert.equal(await desktop.locator('#class-choice').isHidden(),true);
 console.log('PASS entrada institucional e seleção automática da turma');
 await visit(desktop,origin,'/portal/apresentacoes/live.html',a.uid);
 await desktop.getByRole('link',{name:'Minhas apresentações',exact:true}).waitFor({state:'attached'});
 console.log('PASS sessão compartilhada em Apresentações');
 await visit(desktop,origin,'/portal/frequencia/candidata.html',a.uid);
 await desktop.locator('#signout').waitFor({state:'attached'});
 assert.equal(await desktop.locator('#entrar').count(),0);
 console.log('PASS sessão compartilhada em Frequência');
 await visit(desktop,origin,'/portal/em-questao/homologacao.html?turma='+b.c,a.uid);
 await visible(desktop,'Quando o professor iniciar uma sessão para sua turma, esta página será atualizada.');
 assert.equal(await desktop.locator('#signin').count(),0);
 console.log('PASS sessão compartilhada em EM QUESTÃO');
 await visit(desktop,origin,'/voz-alta-preview.html#estudo',a.uid);
 await desktop.getByText('Histórico da conta conferido. Na lista abaixo aparecem apenas registros confirmados na conta.',{exact:true}).waitFor({state:'attached'});
 console.log('PASS sessão compartilhada em Teoria em Voz Alta');

 await signIn(teacher,origin,prof);
 await teacher.evaluate(async({c,activity,topic,uid,grade,note})=>{
  const api=await import('/portal/apresentacoes/presentation-firebase.js');
  await api.releaseDelivery(c,activity,topic,{review:{grade,note},participants:[{id:uid}],activityTitle:'Apresentação fictícia',reservation:{topic:'Tópico fictício'}});
 },{c:a.c,activity,topic,uid:a.uid,grade,note:feedback});
 await visit(desktop,origin,history,a.uid);
 await visible(desktop,feedback);
 await desktop.locator('#logout').evaluate(b=>b.click());
 const signin=p=>p.getByRole('button',{name:'Entrar com Google',exact:true}).waitFor({state:'attached'});
 await signin(desktop);
 assert.equal(await desktop.getByText(feedback,{exact:true}).count(),0);
 await visit(desktop,origin,'/portal/acesso/index.html',null);
 await desktop.locator('#landing').waitFor({state:'attached'});
 await visit(phone,origin,history,null);
 await signin(phone);
 await signIn(phone,origin,a);
 await visit(phone,origin,history,a.uid);
 await visible(phone,feedback);
 await phone.locator('#logout').evaluate(b=>b.click());
 await signin(phone);
 console.log('PASS histórico do servidor reaparece em novo contexto após sair e entrar');

 await signIn(desktop,origin,b);
 await visit(desktop,origin,'/portal/acesso/index.html',b.uid);
 await visible(desktop,'Olá, '+b.label+'!');
 await visit(desktop,origin,history,b.uid);
 await desktop.getByRole('heading',{name:'MINHAS APRESENTAÇÕES',exact:true}).waitFor({state:'attached'});
 assert.equal(await desktop.getByText(feedback,{exact:true}).count(),0);
 await desktop.evaluate(async({c,uid,activity})=>{
  const {db}=await import('/portal/live/firebase.js');
  const {doc,getDocFromServer}=await import('/__sdk__/firebase-firestore.js');
  try{await getDocFromServer(doc(db,'portalV2Classes',c,'histories',uid,'presentations',activity));}
  catch(e){if(e.code==='permission-denied')return;throw e;}
  throw Error('A avaliação foi acessada por outro titular');
 },{c:a.c,uid:a.uid,activity});
 console.log('PASS outra turma não consegue ler o histórico');
}finally{
 if(browser)await browser.close();
 if(server.listening)await new Promise(r=>server.close(r));
 await deleteApp(app);
 await env.cleanup();
}
