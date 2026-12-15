// Integration browser test with real Firebase SDK and both emulators; no live credentials.
// Requires firebase@11.10.0, @firebase/rules-unit-testing, esbuild and Playwright Chromium.
// From repo root, wrap in firebase emulators:exec --project demo-tl1-quiz-private
// with a local-only config enabling Auth and Firestore, then execute this file via Node.
// Uses TL1_RULESET if supplied, otherwise the checked-in candidate rules. Never use real data.
// CHROMIUM_PATH may point to an alternate executable. Text assertions inspect DOM, not layout.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {dirname,extname,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,Timestamp} from 'firebase/firestore';
import {build} from 'esbuild';
const require=createRequire(import.meta.url),{chromium,devices}=require('playwright');
const project='demo-tl1-quiz-private',root=process.cwd();
const authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST, firestoreHost=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(authHost||'')||!/^127\.0\.0\.1:\d+$/.test(firestoreHost||''))throw Error('Emuladores Auth e Firestore locais obrigatórios.');
const term='HOM', authOrigin='http://'+authHost;
const users={A:{sub:'fixture-pilot-a',email:'fixture.a@example.test',email_verified:true},B:{sub:'fixture-pilot-b',email:'fixture.b@example.test',email_verified:true}};
async function emulatorIdentity(user){
 const resp=await fetch(authOrigin+'/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestUri:authOrigin,postBody:new URLSearchParams({providerId:'google.com',id_token:JSON.stringify(user)}).toString(),returnSecureToken:true})});
 const body=await resp.json();
 if(!resp.ok||!body.localId)throw Error('Falha na identidade de teste: '+(body.error?.message||resp.status));
 return body.localId;
}
const {A,B}=Object.fromEntries(await Promise.all(Object.entries(users).map(async ([k,v])=>[k,await emulatorIdentity(v)])));
assert.notEqual(A,B);
const rules=await readFile(process.env.TL1_RULESET||resolve(root,'portal/live/firestore.candidate.rules'),'utf8');
const env=await initializeTestEnvironment({projectId:project,firestore:{rules}});
const classDoc=(db,c,...path)=>doc(db,'portalV2Classes',c,...path);
const author=(db,c,u,r='same-run',...p)=>classDoc(db,c,'histories',u,'quiz',r,...p);
const summary={steps:2,sent:1,correct:1,evaluated:1};
const claims=v=>({email:v.email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
let server,browser;
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async x=>{
  const db=x.firestore();
  await setDoc(doc(db,'portalV2Config','current'),{enabled:true,activeTerm:term,classIds:['a','b','archive'],quizEnabled:true});
  for(const [c,uid,user,label] of [['a',A,users.A,'Turma A'],['b',B,users.B,'Turma B']]){
   await setDoc(classDoc(db,c),{label,term,status:'active'});
   await setDoc(doc(db,'portalV2Offers',term,'emailAssignments',user.email),{classId:c,active:true});
   await setDoc(classDoc(db,c,'eligibleEmails',user.email),{active:true,name:'',uid:''});
   await setDoc(author(db,c,uid),{title:'Resumo privado '+c.toUpperCase(),summary,completedAt:Timestamp.now(),detailsReleased:true,releasedStepIds:['p1']});
   await setDoc(author(db,c,uid,'same-run','released','p1'),{prompt:'Enunciado privado '+c.toUpperCase(),type:'reconsider',options:['A','B'],choice:0,correct:0,explanation:'Justificativa apenas '+c.toUpperCase()});
   await setDoc(author(db,c,uid,'waiting'),{title:'Aguardando liberação '+c.toUpperCase(),summary,completedAt:Timestamp.now(),detailsReleased:false});
   await setDoc(author(db,c,uid,'waiting','released','p1'),{prompt:'NÃO LIBERADO '+c.toUpperCase()});
  }
  await setDoc(classDoc(db,'archive'),{label:'Oferta anterior',term:'ARCH',status:'archived'});
  await setDoc(classDoc(db,'archive','members',A),{email:users.A.email,name:'',historicalAccess:true});
  await setDoc(author(db,'archive',A),{title:'Resumo histórico A',summary,completedAt:Timestamp.now(),detailsReleased:false});
 });
 const testSource=resolve(root,'portal/live/firebase.js'),storeSource=resolve(root,'portal/em-questao/live-store.js');
 const [fHost,fPort]=firestoreHost.split(':');
 const bundled=await build({
  entryPoints:[resolve(root,'portal/em-questao/live-ui.js')],bundle:true,format:'esm',write:false,
  nodePaths:[dirname(dirname(require.resolve('firebase/package.json')))],
  plugins:[{name:'emulator-only',setup(build){
   build.onResolve({filter:/^https:\/\/www\.gstatic\.com\/firebasejs\//},async args=>{
    const key=args.path.match(/firebase-(app|auth|firestore)\.js$/)?.[1];
    if(!key)throw Error('SDK inesperado');return build.resolve('firebase/'+key,{kind:'import-statement',resolveDir:dirname(testSource)});
   });
   build.onLoad({filter:/firebase\.js$/},async args=>{
    if(args.path!==testSource)return;
    let js=await readFile(args.path,'utf8');
    js=js.replace("import {getAuth,","import {connectAuthEmulator,signInWithCredential,getAuth,").replace("import {getFirestore,","import {connectFirestoreEmulator,getFirestore,")
      .replace("import {FIREBASE_CONFIG} from '../../apresentacoes/firebase-config.js';","const FIREBASE_CONFIG="+JSON.stringify({apiKey:'fake-key',authDomain:'localhost',projectId:project,appId:'demo-app'})+";")
      .replace('export const auth=getAuth(app),db=getFirestore(app);','export const auth=getAuth(app),db=getFirestore(app);\nconnectAuthEmulator(auth,'+JSON.stringify(authOrigin)+',{disableWarnings:true});connectFirestoreEmulator(db,'+JSON.stringify(fHost)+','+Number(fPort)+');')
      .replace(/^export const login=.*$/m,'export const login=()=>signInWithCredential(auth,GoogleAuthProvider.credential(JSON.stringify('+JSON.stringify(users)+'[window.__quizPersona])));');
    assert.match(js,/connectFirestoreEmulator\(db,/);assert.match(js,/window\.__quizPersona/);
    return {contents:js,loader:'js',resolveDir:dirname(args.path)};
   });
   build.onLoad({filter:/live-store\.js$/},async args=>{
    if(args.path!==storeSource)return;
    const js=await readFile(args.path,'utf8');
    return {contents:js.replace('return rows.filter(s=>s.exists()).map(s=>s.data());','if(window.__delayQuizDetails){window.__quizDetailsRead=true; await new Promise(r=>window.__resumeQuizDetails=r)} return rows.filter(s=>s.exists()).map(s=>s.data());'),loader:'js',resolveDir:dirname(args.path)};
   });
  }}],
 });
 const assets={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mjs':'text/javascript'};
 server=createServer(async(req,res)=>{
  try{
   const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
   if(!path.startsWith(resolve(root,'portal')+'/'))throw Error();
   res.setHeader('content-type',assets[extname(path)]||'text/plain');
   res.end(path===resolve(root,'portal/em-questao/live-ui.js')?bundled.outputFiles[0].text:await readFile(path));
  }catch{res.statusCode=404;res.end('Não encontrado')}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 const desktop=await browser.newContext({viewport:{width:1400,height:900}}),mobile=await browser.newContext(devices['Pixel 7']);
 desktop.setDefaultTimeout(12000);mobile.setDefaultTimeout(12000);
 const errors=[];
 const p1=await desktop.newPage(),p2=await mobile.newPage();
 for(const p of [p1,p2])p.on('pageerror',err=>errors.push(err.message));
 const url='http://127.0.0.1:'+server.address().port+'/portal/em-questao/homologacao.html?turma=b#mine';
 async function login(p,who){
  await p.evaluate(value=>window.__quizPersona=value,who);
  await p.getByRole('button',{name:/Entrar com Google/i}).click();
  await p.getByText('Resumo privado '+who,{exact:true}).waitFor({state:'attached'});
 }
 async function leave(p){
  await p.getByRole('button',{name:'Sair',exact:true}).click();
  await p.getByRole('button',{name:/Entrar com Google/i}).waitFor();
  for(const text of ['Resumo privado A','Resumo privado B','Enunciado privado A','Enunciado privado B'])assert.equal(await p.getByText(text,{exact:true}).count(),0);
 }
 await p1.goto(url);await p2.goto(url);
 await login(p1,'A');await login(p2,'B');
 for(const [p,own,other] of [[p1,'A','B'],[p2,'B','A']]){
  assert.equal(await p.getByText('Resumo privado '+other,{exact:true}).count(),0);
  assert.equal(await p.getByRole('button',{name:'Abrir detalhes'}).count(),1);
  assert.equal(await p.locator('#class').count(),0);
  await p.getByRole('button',{name:'Abrir detalhes'}).click();
  await p.getByText('Enunciado privado '+own,{exact:true}).waitFor({state:'attached'});
  assert.equal(await p.getByText('Enunciado privado '+other,{exact:true}).count(),0);
  assert.equal(await p.getByText('NÃO LIBERADO '+own,{exact:true}).count(),0);
 }
 // Independent device + same Google identity, with no site data transferred.
 await leave(p2);await login(p2,'A');
 await p2.getByText('Resumo histórico A',{exact:true}).waitFor({state:'attached'});
 await p2.getByRole('button',{name:'Abrir detalhes'}).click();
 await p2.getByText('Enunciado privado A',{exact:true}).waitFor({state:'attached'});
 // Same device account switch with the old Firestore read delayed after completion.
 await p1.getByRole('button',{name:'Voltar',exact:true}).click();
 await p1.evaluate(()=>window.__delayQuizDetails=true);
 await p1.getByRole('button',{name:'Abrir detalhes'}).click();
 await p1.waitForFunction(()=>window.__quizDetailsRead===true);
 await leave(p1);await login(p1,'B');
 await p1.evaluate(()=>{window.__delayQuizDetails=false;window.__resumeQuizDetails()});
 await p1.getByRole('button',{name:'Abrir detalhes'}).click();
 await p1.getByText('Enunciado privado B',{exact:true}).waitFor({state:'attached'});
 assert.equal(await p1.getByText('Enunciado privado A',{exact:true}).count(),0);
 // The database denies other users even if they supply the exact known path.
 const a=env.authenticatedContext(A,claims(users.A)).firestore(), b=env.authenticatedContext(B,claims(users.B)).firestore();
 await assertSucceeds(getDoc(author(a,'a',A,'same-run','released','p1')));
 await assertFails(getDoc(author(a,'a',A,'waiting','released','p1')));
 await assertFails(getDoc(author(a,'b',B)));
 await assertFails(getDoc(author(a,'b',B,'same-run','released','p1')));
 await assertFails(getDocs(collection(b,'portalV2Classes','a','histories',A,'quiz')));
 await assertFails(getDoc(author(b,'archive',A)));
 await assertFails(getDoc(author(env.unauthenticatedContext().firestore(),'a',A)));
 assert.deepEqual(errors,[]);
 console.log('PASS quiz privado: regras + Auth emulada + interface em Chromium desktop/Android simulado; conta cruzada, sem detalhe pré-liberação, histórico próprio, persistência e troca em voo verificados.');
}finally{
 await browser?.close();
 if(server)await new Promise(r=>server.close(r));
 await env.cleanup();
}
