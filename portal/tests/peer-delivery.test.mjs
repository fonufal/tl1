import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allocatePeers,peerProgress,peerResults,pendingPeerReviews,peerResultStatus} from '../apresentacoes/peer-core.mjs';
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

test('pendência identifica avaliador e autor, não cria nota',()=>{
 const plan=allocatePeers(participants(4),3,()=>.99);
 const scores=Object.fromEntries(plan.map(a=>[a.uid,Object.fromEntries(a.targets.map(t=>[t,{grade:8}]))]));
 const t=plan[0].targets[0];delete scores[plan[0].uid][t];
 assert.deepEqual(pendingPeerReviews(plan,scores),[{reviewer:plan[0].uid,topicId:t,author:plan.find(a=>a.ownTopic===t).uid}]);
 assert.equal(peerResults(plan,scores,3).find(x=>x.topicId===t).mean,null);
});
test('estados de entrega, participação e liberação são distintos',()=>{
 const base={delivered:true,assigned:true,given:3,required:3,received:3,released:false};
 assert.equal(peerResultStatus({...base,delivered:false}),'Não entregou');
 assert.equal(peerResultStatus({...base,assigned:false}),'Entrega confirmada · distribuição pendente');
 assert.equal(peerResultStatus({...base,given:2}),'Avaliações obrigatórias pendentes');
 assert.equal(peerResultStatus({...base,received:2}),'Atividade cumprida · faltam avaliações recebidas');
 assert.equal(peerResultStatus(base),'Atividade cumprida · resultado disponível');
 assert.equal(peerResultStatus({...base,released:true}),'Resultado liberado');
});

test('contrato canônico de Drive e Docs',()=>{
 assert.equal(externalDeliveryLink('https://drive.google.com/open?id=abc123'),'https://drive.google.com/file/d/abc123/view');
 assert.equal(externalDeliveryLink('https://drive.google.com/file/d/abc123'),'https://drive.google.com/file/d/abc123/view');
 assert.equal(externalDeliveryLink('https://docs.google.com/document/d/abc123/edit?usp=sharing'),'https://docs.google.com/document/d/abc123/edit');
 assert.throws(()=>externalDeliveryLink('https://drive.google.com/drive/folders/abc123'));
 assert.throws(()=>externalDeliveryLink('https://sigaa.sig.ufal.br/sigaa/'));
});

test('piloto ampliado: três entregantes, duas avaliações por trabalho e seis avaliações completas',()=>{
 const plan=allocatePeers(participants(3),2,()=>.51);
 assert.equal(plan.length,3);
 assert.equal(plan.flatMap(x=>x.targets).length,6);
 for(const x of plan){assert.equal(x.targets.length,2);assert.equal(new Set(x.targets).size,2);assert.ok(!x.targets.includes(x.ownTopic));assert.equal(plan.filter(y=>y.targets.includes(x.ownTopic)).length,2)}
 const scores=Object.fromEntries(plan.map(x=>[x.uid,Object.fromEntries(x.targets.map(t=>[t,{grade:8,note:''}]))]));
 assert.equal(pendingPeerReviews(plan,scores).length,0);
 assert.ok(peerResults(plan,scores,2).every(x=>x.complete&&x.mean===8));
 assert.throws(()=>allocatePeers(participants(3),3));
});
