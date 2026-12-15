import {validGrade,shuffled} from './presentation-core.mjs';
// Uniform random ordering followed by cyclic offsets. Balanced in/out degree, not
// uniform over all possible graphs. Reciprocity is avoided when n > 2*k.
export function allocatePeers(participants,k,random=Math.random){
 if(!Number.isInteger(k)||k<1||k>10)throw Error('Escolha de 1 a 10 avaliações.');
 if(!Array.isArray(participants)||participants.length<=k||participants.length>180)throw Error('São necessárias pelo menos '+(k+1)+' entregas válidas (limite 180 por turma).');
 const u=new Set(),t=new Set();
 for(const p of participants){if(typeof p.uid!=='string'||!p.uid||typeof p.topicId!=='string'||!p.topicId||u.has(p.uid)||t.has(p.topicId))throw Error('Entregas individuais duplicadas ou inválidas.');u.add(p.uid);t.add(p.topicId)}
 const order=shuffled(participants,random);
 return order.map((p,i)=>({uid:p.uid,ownTopic:p.topicId,targets:Array.from({length:k},(_,j)=>order[(i+j+1)%order.length].topicId)}));
}
export function peerProgress(assignment,scores){
 const given=assignment.targets.filter(t=>validGrade(scores[t]?.grade)).length;
 return {given,required:assignment.targets.length,complete:given===assignment.targets.length};
}
export function peerResults(assignments,scoresByReviewer,k){
 const received=new Map(assignments.map(a=>[a.ownTopic,[]]));
 for(const a of assignments)for(const t of a.targets){const s=scoresByReviewer[a.uid]?.[t];if(validGrade(s?.grade)&&received.has(t))received.get(t).push({grade:s.grade,note:typeof s.note==='string'?s.note:''})}
 return assignments.map(a=>{
  const reviews=received.get(a.ownTopic).slice().sort((a,b)=>a.grade-b.grade||a.note.localeCompare(b.note)),grades=reviews.map(x=>x.grade),progress=peerProgress(a,scoresByReviewer[a.uid]||{});
  return {uid:a.uid,topicId:a.ownTopic,...progress,received:grades.length,expected:k,grades,reviews,mean:grades.length===k?Math.round(grades.reduce((x,y)=>x+y,0)/k*100)/100:null};
 });
}

// Private administrative view. Each missing edge identifies a reviewer and the
// affected work. Do not invent replacement scores or silently alter the graph.
export function pendingPeerReviews(assignments,scoresByReviewer){
 const owners=new Map(assignments.map(a=>[a.ownTopic,a.uid]));
 return assignments.flatMap(a=>a.targets.filter(t=>!validGrade(scoresByReviewer[a.uid]?.[t]?.grade)).map(t=>({reviewer:a.uid,topicId:t,author:owners.get(t)})));
}
export function peerResultStatus({delivered,assigned,given,required,received,released=false}){
 if(!delivered)return 'Não entregou';
 if(!assigned)return 'Entrega confirmada · distribuição pendente';
 if(given!==required)return 'Avaliações obrigatórias pendentes';
 if(received!==required)return 'Atividade cumprida · faltam avaliações recebidas';
 return released?'Resultado liberado':'Atividade cumprida · resultado disponível';
}
