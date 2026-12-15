import test from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc} from 'firebase/firestore';

test('docente gerencia uma oferta sem liberar estudante ou registros do piloto',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-tl1-portal',firestore:{rules:readFileSync(process.env.TL1_RULESET||'portal/live/firestore.candidate.rules','utf8')}});
 const google=(uid,email)=>env.authenticatedContext(uid,{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 const cfg=db=>doc(db,'portalV2Config','current'), pilot=db=>doc(db,'portalV2Classes','piloto-exemplo');
 const original={enabled:false,facultyWorkspaceEnabled:true,pilotOnly:false,activeTerm:'',classIds:[]};
 try{
  await env.clearFirestore();await env.withSecurityRulesDisabled(async (ctx)=>{
   const d=ctx.firestore();await setDoc(cfg(d),original);
   await setDoc(doc(d,'admins','faculty'),{active:true});
   await setDoc(pilot(d),{term:'piloto-antigo',status:'archived'});
   await setDoc(doc(d,'portalV2Classes','piloto-exemplo','members','test-student'),{email:'teste@example.test',historicalAccess:true});
  });
  const faculty=google('faculty','docente@example.test'), other=google('test-student','teste@example.test');
  await assertSucceeds(getDoc(cfg(faculty)));
  await assertFails(getDoc(cfg(env.unauthenticatedContext().firestore())));
  await assertFails(getDoc(pilot(other)));
  await assertFails(updateDoc(cfg(other),{enabled:true}));
  await assertSucceeds(updateDoc(cfg(faculty),{activeTerm:'2027.1'}));
  await assertFails(setDoc(doc(other,'portalV2Classes','2027.1-a'),{label:'Forjada'}));
  await assertSucceeds(setDoc(doc(faculty,'portalV2Classes','2027.1-a'),{term:'2027.1',label:'Turma vazia',status:'active'}));
  await assertSucceeds(updateDoc(cfg(faculty),{classIds:['2027.1-a']}));
  await assertFails(getDoc(doc(other,'portalV2Classes','2027.1-a')));
  await assertSucceeds(getDoc(pilot(faculty)));
 }finally{await env.cleanup();}
});
