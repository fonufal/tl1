import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allocatePeers,peerProgress,peerResults} from '../apresentacoes/peer-core.mjs';
import {activityInput,externalDeliveryLink} from '../apresentacoes/presentation-core.mjs';
const participants=n=>Array.from({length:n},(_,i)=>({uid:'u'+i,topicId:'t'+i}));
test('grau de entrada e saída igual em todos os tamanhos testados',()=>{
 for(const n of [2,4,5,7,10,61,120,180])for(let k=1;k<=Math.min(10,n-1);k++){
  const plan=allocatePeers(participants(n),k,()=>.51);
  assert.equal(plan.length,n);
  const incoming=new Map(plan.map(x=>[x.ownTopic,0]));
  for(const x of plan){assert.equal(x.targets.length,k);assert.equal(new Set(x.targets).size,k);assert.ok(!x.targets.includes(x.ownTopic));for(const t of x.targets)incoming.set(t,incoming.get(t)+1)}
  assert.ok([...incoming.values()].every(x=>x===k));
 }
});
test('não atribui trabalhos a não entregantes',()=>{const p=participants(5),plan=allocatePeers(p,3);assert.ok(plan.every(x=>p.some(y=>y.uid===x.uid)));assert.ok(!plan.some(x=>x.uid==='u9'))});
test('recusa número impossível e duplicatas',()=>{assert.throws(()=>allocatePeers(participants(3),3));assert.throws(()=>allocatePeers([...participants(4),{uid:'u0',topicId:'t5'}],3));assert.throws(()=>allocatePeers(participants(5),0))});
test('zero é avaliação válida, ausência é pendência',()=>{const a={targets:['t1','t2','t3']};assert.deepEqual(peerProgress(a,{t1:{grade:0},t2:{grade:8}}),{given:2,required:3,complete:false});assert.equal(peerProgress(a,{t1:{grade:0},t2:{grade:8},t3:{grade:10}}).complete,true)});
test('média somente com todas as avaliações, sem identidade dos avaliadores',()=>{
 const plan=allocatePeers(participants(4),3,()=>.99),scores=Object.fromEntries(plan.map((a,i)=>[a.uid,Object.fromEntries(a.targets.map(t=>[t,{grade:i===0?0:9,note:'Comentário'}]))]));
 let result=peerResults(plan,scores,3);assert.equal(result[0].mean,9);assert.equal(result[1].mean,6);assert.ok(result.every(x=>x.reviews.every(r=>!('uid'in r))));delete scores.u0[plan[0].targets[0]];result=peerResults(plan,scores,3);assert.equal(result[0].complete,false);assert.equal(result.find(x=>x.topicId===plan[0].targets[0]).mean,null);
});
test('atividade comum, três avaliações por padrão e prazo independente',()=>{const x={name:'Trabalho',instructions:'Critérios',kind:'delivery',mode:'individual',format:'both',seconds:180,ratingSeconds:30,peer:true,date:'2027-04-01',deadlineMillis:1,peerDeadlineMillis:2,topics:[]};const a=activityInput(x);assert.equal(a.peerReviewCount,3);assert.equal(a.commonDelivery,true);assert.throws(()=>activityInput({...x,peerReviewCount:0}));assert.throws(()=>activityInput({...x,peerDeadlineMillis:1}));assert.throws(()=>activityInput({...x,mode:'group'}))});
test('links de arquivo e YouTube, sem esquemas perigosos',()=>{assert.equal(externalDeliveryLink('https://youtu.be/abcdefghijk?t=10'),'https://www.youtube.com/watch?v=abcdefghijk');assert.equal(externalDeliveryLink('https://example.org/file.pdf'),'https://example.org/file.pdf');assert.throws(()=>externalDeliveryLink('javascript:alert(1)'));assert.throws(()=>externalDeliveryLink('https://a:b@example.org/file'));assert.throws(()=>externalDeliveryLink('https://youtube.com/channel/abc'))});
