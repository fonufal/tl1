import {aggregate, paired, validateActivity, PHASES, summarizeOwn} from '../live/core.mjs';

export const ABC='ABCDEFGH';
export const TYPES={question:'Questão independente',hypothesis:'Hipótese',evidence:'Evidência',reconsider:'Reconsideração',application:'Aplicação'};
export const CONF={low:'Baixa',mid:'Média',high:'Alta'};
export const escapeHtml=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function validatePackage(pkg){
 const steps=validateActivity(pkg);
 const open=new Map();
 for(const [i,s] of pkg.steps.entries()){
  if(s.type==='hypothesis'){if(open.has(s.questionId))throw Error('Hipótese repetida sem reconsideração: etapa '+(i+1));open.set(s.questionId,i);}
  if(s.type==='reconsider'){const start=open.get(s.questionId);if(start===undefined||!pkg.steps.slice(start+1,i).some(x=>x.type==='evidence'))throw Error('Reconsideração exige hipótese da mesma questão e evidência intermediária: etapa '+(i+1));open.delete(s.questionId);}
 }
 if(open.size)throw Error('Toda hipótese deve ter reconsideração após evidência.');
 if(new TextEncoder().encode(JSON.stringify(pkg)).length>150000)throw Error('O pacote excede 150 kB.');
 if(new TextEncoder().encode(JSON.stringify(steps)).length>400000)throw Error('As etapas excedem o limite seguro.');
 if(pkg.steps.some(s=>s.confidence!=null&&typeof s.confidence!=='boolean'))throw Error('Confiança deve ser verdadeira ou falsa.');
 return steps.map((s,i)=>({...s,confidenceEnabled:pkg.steps[i].confidence===true}));
}
export function safePublicStep(step){
 if(!PHASES.includes(step.type))throw Error('Etapa inválida.');
 return {stepId:step.id,type:step.type,topic:step.topic,prompt:step.prompt,options:[...step.options],confidenceEnabled:step.confidenceEnabled===true};
}
export function aggregateSafe(step, answers, participants){
 const {rows,...ag}=aggregate(step,answers,participants);
 const conf=Object.fromEntries(Object.keys(CONF).map(k=>[k,{n:0,correct:0}]));
 if(step.type!=='hypothesis'&&step.confidenceEnabled){for(const row of rows){
  if(!Object.hasOwn(conf,row.confidence))continue;
  conf[row.confidence].n++;
  if(row.choice===step.correct)conf[row.confidence].correct++;
 }}
 return {rows,aggregate:{...ag,confidence:step.type!=='hypothesis'&&step.confidenceEnabled?conf:null}};
}
export function pairedSafe(before,after,bRows,aRows){
 const result=paired(before,after,bRows,aRows);
 if(!result)return null;
 // The initial hypothesis deliberately has no on-screen answer key or right/wrong score.
 if(after.type==='hypothesis')return null;
 if(before.type==='hypothesis'){
  const choices=new Map(aRows.map(a=>[a.uid,a.choice]));
  const common=bRows.filter(b=>choices.has(b.uid));
  return {...result,changed:common.filter(b=>choices.get(b.uid)!==b.choice).length,hypothesisComparison:true};
 }
 return result;
}
export function privateDetail(step, answer){
 return {stepId:step.id,type:step.type,prompt:step.prompt,options:step.options,choice:answer?.choice??null,confidence:answer?.confidence??'',...(step.type==='hypothesis'?{}:{correct:step.correct,explanation:step.explanation,source:step.source})};
}
export function appendQuestion(pkg, question, setup={}){
 if(pkg.questions.some(q=>q.id===question.id))throw Error('Identificador repetido.');
 pkg.questions.push(question);
 pkg.steps.push({questionId:question.id,type:setup.type||'question',seconds:setup.seconds??null,confidence:setup.confidence===true});
 return pkg;
}
export function moveStep(steps,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=steps.length||to>=steps.length)return steps.slice();
 const moved=steps.slice();moved.splice(to,0,moved.splice(from,1)[0]);return moved;
}
export function csv(rows){
 const quote=v=>{let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 return '\uFEFF'+rows.map(r=>r.map(quote).join(';')).join('\r\n');
}

export const summaryFor=summarizeOwn;

// Returns work to resume only from a fresh server snapshot; request.time enforces expiry.
export function controllerWork(live, deadlineEnabled, now){
 if(!live?.runId)return null;
 if(live.phase==='closed'&&live.stepId)return {key:live.runId+'/'+live.stepId+'/closed',action:'aggregate'};
 if(live.phase==='finalizing')return {key:live.runId+'/finalizing',action:'finish'};
 const opened=live.openedAt?.toMillis?.();
 if(deadlineEnabled&&live.phase==='question'&&live.stepId&&Number.isFinite(opened)&&Number.isFinite(now)&&Number.isInteger(live.seconds)&&live.seconds>0&&now>=opened+live.seconds*1000){
  return {key:live.runId+'/'+live.stepId+'/expiry',action:'expiry'};
 }
 return null;
}

export function validateBatch(raw){
 if(!raw||raw.format!=='tl1-em-questao-batch-v1'||raw.scope!=='TODAS'||!Number.isInteger(raw.defaultSeconds)||raw.defaultSeconds<10||raw.defaultSeconds>600||!Array.isArray(raw.activities)||raw.activities.length<1||raw.activities.length>50||new TextEncoder().encode(JSON.stringify(raw)).length>750000)throw Error('Pacote de atividades inválido.');
 const titles=new Set();for(const p of raw.activities){validatePackage(p);const k=normalizedActivityTitle(p.title);if(titles.has(k))throw Error('Títulos duplicados no lote.');titles.add(k)}return raw;
}
export const normalizedActivityTitle=v=>String(v??'').trim().normalize('NFKC').toLocaleLowerCase('pt-BR');
export function canonicalBatchValue(v){
 if(Array.isArray(v))return '['+v.map(canonicalBatchValue).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalBatchValue(v[k])).join(',')+'}';
 return JSON.stringify(v);
}
