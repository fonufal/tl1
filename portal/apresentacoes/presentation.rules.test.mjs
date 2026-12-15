// Synthetic, destructive fixtures. Run only against an isolated emulator.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,setDoc,updateDoc,writeBatch,runTransaction,serverTimestamp,Timestamp,query,where,increment} from 'firebase/firestore';

if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('O emulador Firestore é obrigatório.');
if(!process.env.TL1_PRESENTATION_RULESET)throw Error('Informe TL1_PRESENTATION_RULESET com o caminho das regras integradas.');
const rules=readFileSync(process.env.TL1_PRESENTATION_RULESET,'utf8');
assert.match(rules,/function presentationsEnabled\(/);
const env=await initializeTestEnvironment({projectId:'demo-tl1-portal',firestore:{rules}});
const projectId='demo-tl1-portal';
assert.equal(env.projectId,projectId);
const email=u=>u+'@fale.ufal.br';
const db=(u,mail=email(u))=>env.authenticatedContext(u,{email:mail,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
const anon=env.unauthenticatedContext().firestore();
const ada=db('ada'),bia=db('bia'),caio=db('caio'),davi=db('davi'),eli=db('eli'),outsider=db('fora','fora@example.com'),prof=db('prof'),mon=db('mon'),prj=db('prj'),unassigned=db('semgrant');
const cls=(d,c,...p)=>doc(d,'portalV2Classes',c,...p);
const act=(d,id='oral',...p)=>cls(d,'a','presentationActivities',id,...p);
const coll=(d,...p)=>collection(d,'portalV2Classes','a','presentationActivities',...p);
const cfg=d=>doc(d,'portalV2Config','current');
const live=(d,view='current')=>cls(d,'a','presentationLive',view);
const round=(d,id='r1')=>cls(d,'a','presentationRounds',id);
const vote=(d,u,id='r1')=>cls(d,'a','presentationRounds',id,'votes',u);
const makeVote=(d,u,id)=>setDoc(vote(d,u,id),{score:0,at:serverTimestamp()});
const clock=()=>Timestamp.fromMillis(Date.now()-1200);
const U='123e4567-e89b-42d3-a456-426614174000';
const inviteId='123e4567-e89b-42d3-a456-426614174001';
async function seed(block){
 return env.withSecurityRulesDisabled(c=>block(c.firestore()));
}
async function reserve(d,u,a,t){
 await runTransaction(d,async tx=>{
  const topic=act(d,a,'topics',t),claim=act(d,a,'claims',u),res=act(d,a,'reservations',t);
  const [td,cd]=await Promise.all([tx.get(topic),tx.get(claim)]);
  if(td.data()?.taken||cd.exists())throw Error('Já reservado.');
  tx.update(topic,{taken:true});
  tx.set(claim,{topicId:t,role:'owner',name:u,at:serverTimestamp()});
  tx.set(res,{owner:u,ownerName:u,topic:td.data().label,status:'active',count:1,reservationId:U,at:serverTimestamp()});
 });
}
async function accept(d,u){
 const code=act(d,'group','invites',inviteId),claim=act(d,'group','claims',u),res=act(d,'group','reservations','t001');
 await runTransaction(d,async tx=>{
  const iv=await tx.get(code);
  if(!iv.exists()||iv.data().used)throw Error('Convite indisponível.');
  tx.update(code,{used:true,usedBy:u});
  tx.update(res,{count:increment(1),lastInvite:inviteId,lastMember:u});
  tx.set(claim,{topicId:'t001',role:'member',name:u,invite:inviteId,at:serverTimestamp()});
 });
}

try {
 await env.clearFirestore();
 await seed(async d=>{
  const batch=writeBatch(d),add=(ref,data)=>batch.set(ref,data);
  add(doc(d,'admins','prof'),{active:true});
  add(cfg(d),{enabled:true,activeTerm:'2026.2',presentationsEnabled:true,classIds:['a','b']});
  for(const c of ['a','b'])add(cls(d,c),{label:c,term:'2026.2',status:'active'});
  for(const [u,c,isActive] of [['ada','a',true],['bia','a',true],['caio','b',true],['davi','a',true],['eli','a',false]]){
   add(cls(d,c,'eligibleEmails',email(u)),{name:u,active:isActive,uid:u});
   add(doc(d,'portalV2Offers','2026.2','emailAssignments',email(u)),{classId:c,active:isActive});
   add(cls(d,c,'members',u),{name:u,email:email(u),boundAt:clock()});
  }
  add(cls(d,'a','roles','mon'),{role:'monitor',active:true,email:email('mon'),scopes:['presentations']});
  add(cls(d,'a','roles','semgrant'),{role:'monitor',active:true,email:email('semgrant'),scopes:['presentations']});
  add(cls(d,'a','roles','prj'),{role:'projector',active:true,email:email('prj'),scopes:[]});
  add(cls(d,'a','presentationRoles','mon'),{active:true,activityIds:['delivery']});
  const sample={name:'Teste',published:true,kind:'oral',mode:'individual',format:'both',locked:false,seconds:180,ratingSeconds:30,topicIds:['t001','t002'],scope:['a']};
  for(const [a,state] of [['oral',{}],['group',{mode:'group'}],['draft',{published:false}],['delivery',{kind:'delivery',deadline:Timestamp.fromMillis(Date.now()+240000)}],['late',{kind:'delivery',deadline:clock()}]]){
   add(act(d,a),{...sample,...state});
   add(act(d,a,'topics','t001'),{label:'Tópico 1',position:0,taken:false});
   add(act(d,a,'topics','t002'),{label:'Tópico 2',position:1,taken:false});
  }
  add(live(d),{phase:'rating',peer:true,activityId:'group',roundId:'r1',sessionId:'s',topicId:'t001'});
  add(live(d,'projection'),{phase:'rating',topic:'Tópico 1',name:'ada',next:null});
  add(round(d),{activityId:'group',sessionId:'s',topicId:'t001',openedAt:clock(),seconds:180});
  await batch.commit();
 });
 await assertFails(getDoc(live(anon)));
 await assertFails(getDoc(live(outsider)));
 await assertFails(getDoc(live(caio)));
 await assertFails(getDoc(live(eli)));
 await assertSucceeds(getDoc(live(ada)));
 await assertFails(getDoc(live(ada,'projection')));
 await assertSucceeds(getDoc(live(prof,'projection')));
 await assertFails(setDoc(live(ada,'projection'),{phase:'ready'}));
 await assertSucceeds(getDoc(live(prj,'projection')));
 await assertFails(getDoc(live(prj)));
 await assertFails(getDoc(live(mon,'projection')));
 await assertFails(setDoc(live(prj,'projection'),{phase:'ready'}));
 await assertFails(getDoc(act(ada,'draft')));
 await assertFails(getDocs(coll(ada)));
 const documents=await assertSucceeds(getDocs(query(coll(ada),where('published','==',true))));
 assert.equal(documents.docs.some(d=>d.id==='draft'),false);
 const results=await Promise.allSettled([reserve(ada,'ada','oral','t001'),reserve(bia,'bia','oral','t001')]);
 if(results.every(x=>x.status==="rejected"))console.log("reserva sim:",...results.map(x=>x.reason?.message));
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 const [winner,loser]=results[0].status==='fulfilled'?[[ada,'ada'],[bia,'bia']]:[[bia,'bia'],[ada,'ada']];
 await assert.rejects(reserve(winner[0],winner[1],'oral','t002'));
 await assertSucceeds(reserve(loser[0],loser[1],'oral','t002'));
 await assertFails(getDoc(act(loser[0],'oral','reservations','t001')));
 await assertSucceeds(reserve(ada,'ada','group','t001'));
 await assertSucceeds(setDoc(act(ada,'group','invites',inviteId),{topicId:'t001',owner:'ada',reservationId:U,used:false,at:serverTimestamp()}));
 await assertFails(getDocs(coll(bia,'group','invites')));
 await assertFails(accept(caio,'caio'));
 await assertSucceeds(accept(bia,'bia'));
 await assert.rejects(accept(davi,'davi'));
 await assertFails(makeVote(ada,'ada','r1'));
 await assertFails(makeVote(bia,'bia','r1'));
 await assertFails(makeVote(caio,'caio','r1'));
 await assertSucceeds(makeVote(davi,'davi','r1'));
 await assertFails(makeVote(davi,'davi','r1'));
 await assertFails(getDoc(vote(ada,'davi')));
 await assertFails(getDoc(vote(prj,'davi')));
 await assertFails(getDocs(collection(ada,'portalV2Classes','a','presentationRounds','r1','votes')));
 await assertSucceeds(getDoc(vote(prof,'davi')));
 await seed(async d=>{
  const openedAt=Timestamp.fromMillis(Date.now()-120000);
  await setDoc(live(d),{phase:'rating',peer:true,activityId:'group',roundId:'r2',sessionId:'s',topicId:'t001'});
  await setDoc(round(d,'r2'),{activityId:'group',sessionId:'s',topicId:'t001',openedAt,seconds:10});
 });
 await assertFails(makeVote(davi,'davi','r2'));
 await assertSucceeds(reserve(ada,'ada','delivery','t001'));
 await assertSucceeds(reserve(bia,'bia','delivery','t002'));
 await assertSucceeds(reserve(ada,'ada','late','t001'));
 const privateLink={destination:'drive',format:'pdf',link:'https://drive.google.com/file/d/ficticio/view',reference:'',submittedBy:'ada',submittedAt:serverTimestamp()};
 await assertFails(setDoc(act(ada,'delivery','submissions','t001'),{...privateLink,link:'https://example.com/unsupported'}));
 await assertFails(setDoc(act(ada,'delivery','submissions','t001'),{...privateLink,link:'https://docs.google.com/document/d/ficticio/edit'}));
 await assertFails(setDoc(act(ada,'delivery','submissions','t001'),{...privateLink,link:'https://drive.google.com/file/d/ficticio/view?usp=sharing'}));
 await assertSucceeds(setDoc(act(ada,'delivery','submissions','t001'),privateLink));
 await assertFails(setDoc(act(ada,'late','submissions','t001'),privateLink));
 await assertFails(setDoc(act(ada,'delivery','submissions','t001'),privateLink));
 await assertFails(getDoc(act(bia,'delivery','submissions','t001')));
 await assertSucceeds(getDoc(act(ada,'delivery','submissions','t001')));
 const sigaaLink={destination:'sigaa',format:'pdf',link:'',reference:'RECIBO FICTÍCIO',submittedBy:'bia',submittedAt:serverTimestamp()};
 await assertFails(setDoc(act(bia,'delivery','submissions','t002'),{...sigaaLink,reference:''}));
 await assertSucceeds(setDoc(act(bia,'delivery','submissions','t002'),sigaaLink));
 await assertFails(setDoc(act(bia,'delivery','reviews','t001'),{grade:10,confirmed:true}));
 await assertFails(getDoc(act(unassigned,'delivery','submissions','t001')));
 await assertFails(getDoc(act(mon,'late','submissions','t001')));
 await assertSucceeds(getDocs(coll(mon,'delivery','submissions')));
 await assertSucceeds(getDoc(act(mon,'delivery','submissions','t001')));
 const review=d=>act(d,'delivery','reviews','t001');
 await assertSucceeds(setDoc(review(mon),{grade:8.5,note:'Devolutiva fictícia',reviewedBy:'mon',reviewedAt:serverTimestamp(),confirmed:false}));
 await assertFails(updateDoc(review(mon),{confirmed:true}));
 await assertSucceeds(updateDoc(review(prof),{grade:10,confirmed:true}));
 await assertFails(setDoc(review(mon),{grade:2,note:'Outra devolutiva',reviewedBy:'mon',reviewedAt:serverTimestamp(),confirmed:false}));
 const record=d=>cls(d,'a','histories','ada','presentations','delivery');
 await assertSucceeds(setDoc(record(prof),{grade:10,title:'Teste privado',detailsReleased:false}));
 await assertSucceeds(getDoc(record(ada)));
 await assertFails(getDoc(record(bia)));
 await seed(d=>updateDoc(cfg(d),{presentationsEnabled:false}));
 await assertFails(getDoc(live(ada)));
 console.log('Apresentações: regras e isolamento verificados no emulador.');
}finally{
 await env.cleanup();
}
