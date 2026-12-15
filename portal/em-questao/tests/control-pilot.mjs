// Integration browser test with real Firebase SDK and both emulators; no live credentials.
// Requires firebase@11.10.0, @firebase/rules-unit-testing, esbuild and Playwright Chromium.
// From repo root, wrap in firebase emulators:exec --project demo-tl1-quiz-control
// with a local-only config enabling Auth and Firestore, then execute this file via Node.
// Uses TL1_RULESET if supplied, otherwise the checked-in candidate rules. Never use real data.
// CHROMIUM_PATH may point to an alternate executable. Text assertions inspect DOM, not layout.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {dirname,extname,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,serverTimestamp,Timestamp} from 'firebase/firestore';
import {build} from 'esbuild';
const require=createRequire(import.meta.url),{chromium,devices}=require('playwright');
const projectId='demo-tl1-quiz-control',root=process.cwd();
const authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST, firestoreHost=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(authHost||'')||!/^127\.0\.0\.1:\d+$/.test(firestoreHost||''))throw Error('Emuladores Auth e Firestore locais obrigatórios.');
const term='HOM', authOrigin='http://'+authHost;
const users=Object.fromEntries(['A','B','T','P','O'].map(k=>[k,{sub:'fixture-control-'+k,email:k.toLowerCase()+'@example.test',email_verified:true}]));
async function emulatorIdentity(user){
 const resp=await fetch(authOrigin+'/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestUri:authOrigin,postBody:new URLSearchParams({providerId:'google.com',id_token:JSON.stringify(user)}).toString(),returnSecureToken:true})});
 const body=await resp.json();
 if(!resp.ok||!body.localId)throw Error('Falha na identidade de teste: '+(body.error?.message||resp.status));
 return body.localId;
}
const {A,B,T,P,O}=Object.fromEntries(await Promise.all(Object.entries(users).map(async ([k,v])=>[k,await emulatorIdentity(v)])));
assert.notEqual(A,B);
const rules=await readFile(process.env.TL1_RULESET||resolve(root,'portal/live/firestore.candidate.rules'),'utf8');
const env=await initializeTestEnvironment({projectId,firestore:{rules}});
const classDoc=(db,c,...path)=>doc(db,'portalV2Classes',c,...path);
const author=(db,c,u,r='same-run',...p)=>classDoc(db,c,'histories',u,'quiz',r,...p);
const claims=v=>({email:v.email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
let server,browser;
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async x=>{
  const db=x.firestore();
  await setDoc(doc(db,'portalV2Config','current'),{enabled:true,activeTerm:term,classIds:['a','other'],quizEnabled:true,quizDeadlineCloseEnabled:true});
  await setDoc(doc(db,'admins',T),{active:true});
  await setDoc(classDoc(db,'a'),{label:'Turma sintética A',term,status:'active'});
  await setDoc(classDoc(db,'other'),{label:'Outra turma sintética',term,status:'active'});
  await setDoc(classDoc(db,'a','roles',P),{email:users.P.email,role:'projector',active:true,scopes:[]});
  for(const [c,user] of [['a',users.A],['a',users.B],['other',users.O]]){
   await setDoc(doc(db,'portalV2Offers',term,'emailAssignments',user.email),{classId:c,active:true});
   await setDoc(classDoc(db,c,'eligibleEmails',user.email),{active:true,name:'',uid:''});
  }
  await setDoc(doc(db,'portalV2Activities','fixture-control'),{
   status:'approved',scope:'TODAS',version:1,defaultSeconds:10,
   package:{version:1,title:'Sessão sintética',unit:'Unidade fictícia',source:'Fonte fictícia',
    questions:[{id:'shared',topic:'Tópico fictício',prompt:'Qual alternativa fictícia?',options:['Alfa','Beta'],correct:0,explanation:'Justificativa de teste',source:'Fonte fictícia'}],
    steps:[{questionId:'shared',type:'hypothesis',seconds:10},{questionId:'shared',type:'reconsider',seconds:10,confidence:true}]}
  });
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
      .replace("import {FIREBASE_CONFIG} from '../../apresentacoes/firebase-config.js';","const FIREBASE_CONFIG="+JSON.stringify({apiKey:'fake-key',authDomain:'localhost',projectId,appId:'demo-app'})+";")
      .replace('export const auth=getAuth(app),db=getFirestore(app);','export const auth=getAuth(app),db=getFirestore(app);\nconnectAuthEmulator(auth,'+JSON.stringify(authOrigin)+',{disableWarnings:true});connectFirestoreEmulator(db,'+JSON.stringify(fHost)+','+Number(fPort)+');')
      .replace(/^export const login=.*$/m,'export const login=()=>signInWithCredential(auth,GoogleAuthProvider.credential(JSON.stringify('+JSON.stringify(users)+'[window.__quizPersona])));');
    assert.match(js,/connectFirestoreEmulator\(db,/);assert.match(js,/window\.__quizPersona/);
    return {contents:js,loader:'js',resolveDir:dirname(args.path)};
   });
   build.onLoad({filter:/live-store\.js$/},async args=>{
    if(args.path!==storeSource)return;
    const js=await readFile(args.path,'utf8');
    const replaced=js
     .replace('const after=(await getDocFromServer(live(cid))).data();','if(window.__holdAfterClose){window.__holdReached=true; await new Promise(()=>{})} const after=(await getDocFromServer(live(cid))).data();')
     .replace('const [r,p,rounds]=await Promise.all(','if(window.__holdFinish){window.__finishReached=true; await new Promise(()=>{})} const [r,p,rounds]=await Promise.all(');
    assert.notEqual(replaced,js);
    return {contents:replaced,loader:'js',resolveDir:dirname(args.path)};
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
 const contexts=await Promise.all([browser.newContext(devices['Pixel 7']),browser.newContext(),browser.newContext(),browser.newContext()]);
 const [teacher,student,absent,project]=await Promise.all(contexts.map(c=>c.newPage()));
 const problems=[];
 for(const c of contexts)c.setDefaultTimeout(17000);
 for(const p of [teacher,student,absent,project])p.on('pageerror',err=>problems.push(err.message));
 const path='http://127.0.0.1:'+server.address().port+'/portal/em-questao/homologacao.html?turma=a#';
 const bodyText=(p,text)=>p.getByText(text,{exact:false}).first().waitFor({state:'attached'});
 const button=(p,label)=>p.getByRole('button',{name:label,exact:false});
 async function login(p,who,route){
  await p.goto(path+route);await p.evaluate(value=>window.__quizPersona=value,who);
  await button(p,'Entrar com Google').click();
  await button(p,'Sair').waitFor();
 }
 await login(teacher,'T','admin');await login(student,'A','student');await login(absent,'B','student');await login(project,'P','project');
 const td=env.authenticatedContext(T,claims(users.T)).firestore(),sd=env.authenticatedContext(A,claims(users.A)).firestore(),pd=env.authenticatedContext(P,claims(users.P)).firestore();
 const livePath=db=>classDoc(db,'a','quizLive','current');
 const live=async()=> (await getDoc(livePath(td))).data();
 const until=async(condition,timeout=17000)=>{
  const start=Date.now();while(!await condition()){if(Date.now()-start>timeout)throw Error('O estado esperado não chegou antes do limite.');await new Promise(r=>setTimeout(r,120))}
 };
 await teacher.getByRole('link',{name:'Ativar nesta turma'}).click();
 await button(teacher,'Ativar').click();
 await bodyText(project,'Sessão sintética');
 await button(student,'Entrar na atividade').click();await bodyText(student,'Participação confirmada');
 await button(absent,'Entrar na atividade').click();await bodyText(absent,'Participação confirmada');
 await assertFails(setDoc(livePath(pd),{phase:'closed'},{merge:true}));
 await assertFails(getDoc(classDoc(pd,'other','quizLive','current')));
 await button(teacher,'Abrir primeira etapa').click();
 await bodyText(project,'Qual alternativa fictícia?');
 assert.equal(await button(project,'Encerrar respostas').count(),0);
 assert.equal(await project.getByText('Justificativa de teste',{exact:true}).count(),0);
 await button(project,'Tela cheia').click();
 await project.waitForFunction(()=>Boolean(document.fullscreenElement));
 await button(project,'Sair da tela cheia').click();
 // A fast local clock cannot bypass server enforcement of the expiry transition.
 await teacher.evaluate(()=>{const now=Date.now;Date.now=()=>now()+300000;window.__holdAfterClose=true});
 await new Promise(r=>setTimeout(r,1200));assert.equal((await live()).phase,'question');
 await assertFails(setDoc(livePath(td),{phase:'closed',closeMode:'expiry',updatedAt:serverTimestamp()},{merge:true}));
 await student.locator('[data-choice="1"]').click();await button(student,'Enviar resposta').click();await bodyText(student,'Resposta registrada');
 const first=await live();
 const firstAnswer=classDoc(sd,'a','quizRuns',first.runId,'rounds',first.stepId,'answers',A);
 await assertFails(setDoc(firstAnswer,{choice:0,confidence:'',submittedAt:serverTimestamp()}));
 await contexts[1].setOffline(true);
 await bodyText(student,'Sem conexão confirmada');
 assert.equal(await student.getByText('Resposta registrada',{exact:true}).count(),0);
 await contexts[1].setOffline(false);
 await bodyText(student,'Resposta registrada');
 await teacher.waitForFunction(()=>window.__holdReached===true);
 assert.equal((await live()).phase,'closed');
 // Reload simulates a killed controller after closing, before aggregate publication.
 await teacher.reload();
 await bodyText(project,'1 respostas entre 2 participantes');
 let current=await live();
 assert.deepEqual([current.aggregate.answered,current.aggregate.participants,current.aggregate.missing],[1,2,1]);
 assert.equal(Object.hasOwn(current,'correct'),false);
 assert.equal(Object.hasOwn(current.aggregate,'rows'),false);
 assert.equal(await project.getByText('Justificativa de teste',{exact:true}).count(),0);
 await button(teacher,'Próxima etapa').click();await until(async()=> (await live())?.phase==='question');
 await bodyText(student,'Qual alternativa fictícia?');
 await student.locator('[data-choice="0"]').click();
 await student.locator('#confidence').selectOption('high');
 await button(student,'Enviar resposta').click();await bodyText(student,'Resposta registrada');
 // With no controller connected, Rules still reject a late response and extension.
 await contexts[0].setOffline(true);
 current=await live();
 const opened=current.openedAt.toMillis(), deadline=opened+current.seconds*1000;
 await new Promise(r=>setTimeout(r,Math.max(0,deadline-Date.now()+200)));
 const late=env.authenticatedContext(B,claims(users.B)).firestore();
 await assertFails(setDoc(classDoc(late,'a','quizRuns',current.runId,'rounds',current.stepId,'answers',B),{choice:0,confidence:'',submittedAt:serverTimestamp()}));
 await assertFails(setDoc(livePath(td),{seconds:current.seconds+30,updatedAt:serverTimestamp()},{merge:true}));
 await teacher.evaluate(()=>{const now=Date.now;Date.now=()=>now()-300000});
 await contexts[0].setOffline(false);
 await bodyText(project,'Justificativa de teste');
 current=await live();
 assert.deepEqual([current.aggregate.answered,current.aggregate.participants,current.aggregate.missing],[1,2,1]);
 assert.deepEqual(current.aggregate.paired,{n:1,unchanged:0,changed:1});
 assert.deepEqual(current.aggregate.confidence.high,{n:1,correct:1});
 assert.equal((await getDoc(classDoc(sd,'a','quizRuns',first.runId,'rounds',first.stepId,'answers',A))).data().choice,1);
 await assertFails(getDoc(classDoc(pd,'a','quizRuns',current.runId,'rounds',current.stepId,'answers',A)));
 await teacher.evaluate(()=>window.__holdFinish=true);
 await button(teacher,'Concluir sessão').click();
 await teacher.waitForFunction(()=>window.__finishReached===true);
 assert.equal((await live()).phase,'finalizing');
 await teacher.reload();await until(async()=> (await live())?.phase==='ended');
 const h=await getDoc(author(sd,'a',A,current.runId));
 assert.equal(h.data().summary.sent,2);
 assert.equal(h.data().detailsReleased,false);
 const bh=await getDoc(author(late,'a',B,current.runId));
 assert.equal(bh.data().summary.sent,0);
 assert.equal(bh.data().summary.missing,2);
 assert.deepEqual(problems,[]);
 console.log('PASS controle do quiz: Firebase/Auth emulados; docente móvel e projetor separado, tela cheia, votação única, sem chave em hipótese, denominadores e pareamento, prazo do servidor, reconexão, retomada closed/finalizing e histórico individual.');
}finally{
 await browser?.close();
 if(server)await new Promise(r=>server.close(r));
 await env.cleanup();
}
