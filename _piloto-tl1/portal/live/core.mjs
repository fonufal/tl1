// Pure helpers; usable by browser and Node test runner.
export const PHASES=['question','hypothesis','evidence','reconsider','application'];
export function validateActivity(x){
 const txt=(v,n=6000)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 if(x?.version!==1||!txt(x.title,200)||!txt(x.unit,200)||!txt(x.source)||!Array.isArray(x.questions)||!Array.isArray(x.steps)||x.questions.length<1||x.questions.length>100||x.steps.length<1||x.steps.length>100)throw new Error('Estrutura da atividade inválida.');
 const by=new Map();
 for(const q of x.questions){
  if(!txt(q.id,100)||by.has(q.id)||!txt(q.topic,200)||!txt(q.prompt)||!txt(q.source)||!txt(q.explanation)||!Array.isArray(q.options)||q.options.length<2||q.options.length>8||q.options.some(v=>!txt(v,2000))||new Set(q.options.map(v=>v.trim().toLowerCase())).size!==q.options.length||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)throw new Error('Questão inválida: '+String(q.id));
  by.set(q.id,q);
 }
 return x.steps.map((s,i)=>{
  if(!by.has(s.questionId)||!PHASES.includes(s.type)||s.seconds!=null&&(!Number.isInteger(s.seconds)||s.seconds<10||s.seconds>600))throw new Error('Etapa inválida: '+(i+1));
  const q=by.get(s.questionId);return {id:'s'+String(i+1).padStart(3,'0'),questionId:q.id,type:s.type,unit:x.unit,topic:q.topic,prompt:q.prompt,options:[...q.options],correct:q.correct,explanation:q.explanation,source:q.source,seconds:s.seconds??null};
 });
}
export function publicQuestion(item){
 if(!item||!Array.isArray(item.options))throw Error('Questão inválida.');
 return {stepId:item.id,type:item.type,topic:item.topic,prompt:item.prompt,options:[...item.options]};
}
export function aggregate(item,answers,participants){
 const counts=item.options.map(()=>0),ids=new Set(),rows=[],eligible=new Set(participants);
 for(const a of answers){if(!eligible.has(a.uid)||ids.has(a.uid)||!Number.isInteger(a.choice)||a.choice<0||a.choice>=counts.length)continue;ids.add(a.uid);counts[a.choice]++;rows.push(a);}
 const correct=item.type==='hypothesis'?null:counts[item.correct];
 return {counts,answered:rows.length,participants:eligible.size,missing:eligible.size-rows.length,correct,rows};
}
export function paired(beforeItem,afterItem,before,after){
 if(beforeItem.questionId!==afterItem.questionId||beforeItem.prompt!==afterItem.prompt||JSON.stringify(beforeItem.options)!==JSON.stringify(afterItem.options)||beforeItem.correct!==afterItem.correct)return null;
 const map=new Map(after.map(x=>[x.uid,x.choice]));let n=0,initial=0,final=0,toward=0,away=0,unchanged=0,other=0;
 for(const x of before){if(!map.has(x.uid))continue;const y=map.get(x.uid);n++;const b=x.choice===beforeItem.correct,a=y===afterItem.correct;if(b)initial++;if(a)final++;if(!b&&a)toward++;else if(b&&!a)away++;else if(x.choice===y)unchanged++;else other++;}
 return {n,initial,final,toward,away,unchanged,other};
}
export function distanceMeters(a,b){
 const valid=p=>p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;
 if(!valid(a)||!valid(b))throw Error('Coordenada inválida.');
 const rad=n=>n*Math.PI/180,dp=rad(b.latitude-a.latitude),dl=rad(b.longitude-a.longitude),x=Math.sin(dp/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dl/2)**2;
 return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));
}
export function classifyPosition(position,location){
 if(!Number.isFinite(position?.accuracy)||position.accuracy<0||!Number.isFinite(location?.radius)||location.radius<=0)throw Error('Precisão ou perímetro inválido.');
 const d=distanceMeters(position,location),a=position.accuracy,r=location.radius;
 return d+a<=r?'compatible':d-a>r?'outside':'uncertain';
}
export function withinWindow(now,window){
 return window?.cancelled===false&&Number.isFinite(now)&&Number.isFinite(window.start)&&Number.isFinite(window.end)&&window.start<window.end&&now>=window.start&&now<window.end;
}
export function capturePosition(){
 return new Promise((resolve,reject)=>{
 if(!globalThis.navigator?.geolocation){reject(Error('Geolocalização indisponível.'));return}
 navigator.geolocation.getCurrentPosition(p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}),reject,{enableHighAccuracy:true,maximumAge:0,timeout:15000});
 });
}
export function summarizeOwn(items,responses){
 let sent=0,evaluated=0,correct=0;const units=new Map();
 for(const item of items){const a=responses[item.id];if(!a||!Number.isInteger(a.choice)||a.choice<0||a.choice>=item.options.length)continue;sent++;if(item.type==='hypothesis')continue;evaluated++;const ok=a.choice===item.correct;if(ok)correct++;const u=units.get(item.unit)||{answered:0,correct:0};units.set(item.unit,u);u.answered++;if(ok)u.correct++;}
 return {steps:items.length,sent,missing:items.length-sent,evaluated,correct,byUnit:Object.fromEntries(units)};
}
