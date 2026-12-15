// Integration with the real JS SDK against isolated Auth and Firestore emulators.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,updateDoc,collection,getDocs,terminate,Timestamp} from 'firebase/firestore';
import {signInWithCredential,GoogleAuthProvider} from 'firebase/auth';
import {deleteApp,getApp} from 'firebase/app';

const projectId='demo-tl1-roster';
const authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost=process.env.FIRESTORE_EMULATOR_HOST;
if(![authHost,firestoreHost].every(host=>/^127\.0\.0\.1:\d+$/.test(host??'')))throw Error('Emuladores Auth e Firestore em 127.0.0.1 obrigatórios.');
const [host,port]=firestoreHost.split(':');
const env=await initializeTestEnvironment({projectId,firestore:{host,port:Number(port),rules:readFileSync(new URL('../firestore.candidate.rules',import.meta.url),'utf8')}});
let m;
try{
 await env.clearFirestore();
 // Load the browser module unchanged except for SDK import locations and demo-only config.
 const browserModule=new URL('../firebase.js',import.meta.url);
 const original=readFileSync(browserModule,'utf8');
 const source=original.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/11\.10\.0\/firebase-(app|auth|firestore)\.js/g,(_,mod)=>import.meta.resolve('firebase/'+mod))
  .replace(/import \{FIREBASE_CONFIG\} from [^;]+;/,()=>
   `import {connectAuthEmulator} from ${JSON.stringify(import.meta.resolve('firebase/auth'))};
   import {connectFirestoreEmulator} from ${JSON.stringify(import.meta.resolve('firebase/firestore'))};
   const FIREBASE_CONFIG=${JSON.stringify({projectId,apiKey:'demo-api-key',authDomain:'demo-tl1-roster.firebaseapp.com'})};`)
  .replace('export const auth=getAuth(app),db=getFirestore(app);',`export const auth=getAuth(app),db=getFirestore(app); connectAuthEmulator(auth,'http://${authHost}',{disableWarnings:true}); connectFirestoreEmulator(db,'${host}',${Number(port)});`)
  .replace(/from '(\.\/[^']+)'/g,(_,ref)=>'from '+JSON.stringify(new URL(ref,browserModule).href));
 assert(!source.includes('gstatic.com')&&!source.includes('firebase-config.js'));
 m=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const login=async(email)=>(await signInWithCredential(m.auth,GoogleAuthProvider.credential(JSON.stringify({sub:email,email,email_verified:true,name:'Perfil sintético'})))).user;
 const admin=await login('docente@example.test');
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await setDoc(doc(db,'admins',admin.uid),{active:true});
  await setDoc(doc(db,'portalV2Config','current'),{enabled:true,pilotOnly:true,pilotUntil:Timestamp.fromMillis(Date.now()+600000),activeTerm:'piloto-teste',classIds:['piloto-a','piloto-b']});
  await setDoc(doc(db,'portalV2Classes','piloto-a'),{label:'Turma A',term:'piloto-teste'});
  await setDoc(doc(db,'portalV2Classes','piloto-b'),{label:'Turma B',term:'piloto-teste'});
 });
 const count=61;
 const addresses=Array.from({length:count},(_,i)=>'sintetico'+i+'@example.test');
 const raw=addresses.join('\n');
 // A malformed line at the end must not cause partial writes.
 const invalid=raw+'\nsem-email';
 assert.deepEqual((await m.inspectRoster('piloto-a',invalid)).invalid,[count+1]);
 await assert.rejects(m.addRoster('piloto-a',invalid),/Corrija as linhas/);
 assert.equal((await getDocs(collection(m.db,'portalV2Offers','piloto-teste','rosterAudit'))).size,0);
 // A clean list larger than 25 is accepted as one instruction.
 const progress=[];
 assert.equal((await m.inspectRoster('piloto-a',raw)).newCount,count);
 assert.deepEqual(await m.addRoster('piloto-a',raw,snap=>progress.push(snap)),{added:count,indexed:0,unchanged:0});
 assert.equal(progress[0].confirmed,2);
 assert.equal(progress.at(-1).confirmed,count);
 assert.deepEqual(await m.addRoster('piloto-a',raw),{added:0,indexed:0,unchanged:count});
 const validPrefix=Array.from({length:29},(_,i)=>'prefixo'+i+'@example.test').join('\n');
 const withConflict=validPrefix+'\n'+addresses[60];
 assert.equal((await m.inspectRoster('piloto-b',withConflict)).conflicts[0].line,30);
 await assert.rejects(m.addRoster('piloto-b',withConflict),/Nada foi gravado/);
 assert.equal((await m.inspectRoster('piloto-b',addresses[0])).conflicts.length,1);
 await assert.rejects(m.addRoster('piloto-b',addresses[0]),/Nada foi gravado/);
 const b='segunda-turma@example.test';
 await m.addRoster('piloto-b',b);
 assert.equal((await getDocs(collection(m.db,'portalV2Offers','piloto-teste','rosterAudit'))).size,count+1);
 assert.equal((await m.listRoster('piloto-a')).length,count);
 const aDoc=doc(m.db,'portalV2Classes','piloto-a','eligibleEmails',addresses[0]);
 assert.equal((await getDoc(aDoc)).data().name,'');
 assert.equal((await getDoc(aDoc)).data().registration,'');
 for(const [email,own,other] of [[addresses[0],'piloto-a','piloto-b'],[b,'piloto-b','piloto-a']]){
  await m.logout();await login(email);
  const result=await m.context();
  assert.equal(result.activeClassId,own);assert.equal(result.admin,false);
  assert.deepEqual(result.classes.map(c=>c.id),[own]);
  await assert.rejects(getDoc(doc(m.db,'portalV2Classes',other)),e=>e.code==='permission-denied');
 }
 await m.logout();await login('docente@example.test');
 assert.equal(await m.manageRoster('piloto-a',addresses[0],{action:'revoke'}),true);
 await m.logout();await login(addresses[0]);
 await assert.rejects(m.context(),e=>e.code==='portal/not-allowed');
 await m.logout();await login('docente@example.test');
 await updateDoc(doc(m.db,'portalV2Config','current'),{pilotUntil:Timestamp.fromMillis(Date.now()-60000)});
 await m.logout();await login(b);
 await assert.rejects(m.context(),e=>e.code==='portal/not-allowed');
 await assert.rejects(getDoc(doc(m.db,'portalV2Classes','piloto-b')),e=>e.code==='permission-denied');
 console.log('OK: Auth e Firestore Emulator; lista única de 61 e-mails, auditoria, idempotência, duas turmas, URL de documento cruzada negada e revogação.');
}finally{
 if(m){await terminate(m.db);await deleteApp(getApp())}
 await env.cleanup();
}
