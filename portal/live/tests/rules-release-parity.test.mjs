import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,writeBatch,Timestamp} from 'firebase/firestore';
const [active,reconciled]=[process.env.TL1_ACTIVE_RULESET,process.env.TL1_RULESET];
if(!process.env.FIRESTORE_EMULATOR_HOST||!active||!reconciled)throw Error('Use o emulador e indique os dois arquivos privados.');
const projectId='demo-tl1-portal';
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
async function simulate(path){
 const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(path,'utf8')}});
 try{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async u=>{
   const d=u.firestore(),b=writeBatch(d);
   b.set(doc(d,'admins','admin'),{active:true});
   b.set(doc(d,'classes','old'),{name:'Teste fictício',selectionOpen:false});
   b.set(doc(d,'classes','old','registrations','student'),{name:'Teste fictício',createdAt:Timestamp.now()});
   b.set(doc(d,'classes','old','sessions','old-run'),{status:'finished'});
   await b.commit();
  });
  const student=env.authenticatedContext('student',claims('student@fale.ufal.br')).firestore();
  const admin=env.authenticatedContext('admin',claims('admin@fale.ufal.br')).firestore();
  const absent=env.authenticatedContext('other',claims('other@fale.ufal.br')).firestore();
  const anon=env.unauthenticatedContext().firestore();
  const ops=[
   ()=>getDoc(doc(student,'classes','old')),
   ()=>getDoc(doc(anon,'classes','old')),
   ()=>getDoc(doc(student,'classes','old','registrations','student')),
   ()=>getDoc(doc(absent,'classes','old','registrations','student')),
   ()=>getDoc(doc(admin,'classes','old','registrations','student')),
   ()=>getDoc(doc(student,'classes','old','sessions','old-run')),
   ()=>getDoc(doc(absent,'classes','old','sessions','old-run')),
   ()=>setDoc(doc(student,'classes','old'),{selectionOpen:true},{merge:true}),
   ()=>getDoc(doc(admin,'classes','old','quizSessions','unused')),
   ()=>getDoc(doc(admin,'classes','old','attendanceWindows','unused')),
   ()=>getDoc(doc(student,'portalV2Classes','new')),
  ];
  const observed=[];
  for(const op of ops){try{await op();observed.push('allowed')}catch(e){assert.equal(e.code,'permission-denied');observed.push('denied')}}
  return observed;
 }finally{await env.cleanup()}
}
test('origem ativa recompilável; adicionar V2 mantém resultados V1 amostrados e V2 bloqueado sem config',async()=>{
 const previous=await simulate(active),proposed=await simulate(reconciled);
 assert.equal(previous[0],'allowed');
 assert.equal(previous[1],'denied');
 assert.equal(previous.at(-1),'denied');
 assert.deepEqual(proposed,previous);
});
