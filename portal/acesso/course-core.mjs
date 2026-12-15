const idRx=/^[A-Za-z0-9_-]{1,80}$/, termRx=/^\d{4}\.[12]$/, fileRx=/^[A-Za-z0-9_-]{20,120}$/;
const trim=(s,n,label,required=false)=>{
 if(typeof s!=='string'||s.trim().length>n||(required&&!s.trim()))throw Error(label+' inválido.');
 return s.trim();
};
const pilotTermRx=/^piloto-([0-9]{4})([0-9]{2})([0-9]{2})$/;
export function validPilotTerm(term){
 const match=typeof term==='string'&&term.match(pilotTermRx);
 if(!match)return false;
 try{dateMillis(match.slice(1).join('-'));return /^2[0-9]{3}$/.test(match[1])}catch{return false}
}
export const validTerm=t=>typeof t==='string'&&(termRx.test(t)||validPilotTerm(t));
export function courseTermAllowed(config,term){
 if(config?.pilotOnly===true)return validPilotTerm(term)&&config.activeTerm===term;
 return (config?.pilotOnly===undefined||config.pilotOnly===false)&&typeof term==='string'&&termRx.test(term);
}
export function courseClassAllowed(config,cls){
 if(!cls||!validId(cls.id)||!courseTermAllowed(config,cls.term))return false;
 if(config?.pilotOnly!==true)return !cls.id.startsWith('piloto-');
 return Array.isArray(config.classIds)&&config.classIds.includes(cls.id)&&
  (cls.id===cls.term+'-a'||cls.id===cls.term+'-b');
}
export const validId=id=>typeof id==='string'&&idRx.test(id);
export function dateMillis(date,time='00:00'){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Informe uma data e um horário válidos.');
 const base=Date.parse(date+'T00:00:00Z');
 if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,10)!==date)throw Error('Data civil inválida.');
 return Date.parse(date+'T'+time+':00-03:00');
}
export function driveFileId(value){
 if(!value)return '';
 if(typeof value!=='string')throw Error('Referência Drive inválida.');
 const v=value.trim();if(fileRx.test(v))return v;
 let u;try{u=new URL(v)}catch{throw Error('Referência Drive inválida.')}
 if(u.origin!=='https://drive.google.com'||u.username||u.password)throw Error('Use um arquivo do Google Drive institucional.');
 const match=u.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/(?:view|preview))?\/?$/);
 const id=match?.[1]??(u.pathname==='/open'?u.searchParams.get('id'):'');
 if(!fileRx.test(id??''))throw Error('Informe o ID de um arquivo, não de uma pasta.');
 return id;
}
export const downloadUrl=id=>fileRx.test(id??'')?'https://drive.google.com/uc?export=download&id='+encodeURIComponent(id):null;
function secureReadingUrl(value){
 if(!value)return '';
 let url;try{url=new URL(value)}catch{throw Error('Endereço de leitura inválido.')}
 if(url.protocol!=='https:'||url.username||url.password)throw Error('A leitura deve ter um endereço HTTPS.');
 return url.href;
}
export function normalizeDraft(input){
 const {term,lessonId,scope,date}=input;
 if(!validTerm(term)||!validId(lessonId)||!validId(scope))throw Error('Informe oferta, referência e turma válidas.');
 dateMillis(date);
 const state=input.state;
 if(!['prevista','ministrada','pendente'].includes(state))throw Error('Estado da aula inválido.');
 const readings=input.readings??[];
 if(!Array.isArray(readings)||readings.length>10)throw Error('Registre até dez leituras por aula.');
 const normalizedReadings=readings.map(x=>({title:trim(x?.title,240,'Leitura',true),href:secureReadingUrl(trim(x?.href??'',1000,'URL de leitura'))}));
 const time=trim(input.completedTime??'',5,'Horário de término');
 if(time)dateMillis(date,time);
 const originalId=driveFileId(input.originalId??''),pdfId=driveFileId(input.pdfId??'');
 if(pdfId&&state!=='ministrada')throw Error('Somente uma aula ministrada pode ter slides finais vinculados.');
 const description=trim(input.description??'',2500,'Conteúdo ministrado',state==='ministrada');
 if(state!=='ministrada'&&description)throw Error('Não descreva como ministrado o conteúdo de uma aula prevista ou pendente.');
 return {term,lessonId,scope,date,state,unit:trim(input.unit,120,'Unidade',true),title:trim(input.title,180,'Título',true),description,readings:normalizedReadings,pdfId,originalId,completedTime:time};
}
// A private ChatGPT handoff may describe lesson content and Drive references only.
const importKeys=new Set(['version','term','lessonId','scope','date','state','unit','title','description','readings','pdfId','originalId','completedTime']);
export function decodeCourseHandoff(raw){
 if(typeof raw!=='string'||raw.length>26000)throw Error('Metadados extensos demais.');
 let row;try{row=JSON.parse(raw)}catch{throw Error('Metadados JSON inválidos.')}
 if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!importKeys.has(k))||
    (row.version!==undefined&&row.version!==1))throw Error('Use o formato de importação de aula, sem dados de publicação.');
 if(Array.isArray(row.readings)&&row.readings.some(x=>!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>k!=='title'&&k!=='href')))
  throw Error('Use somente título e endereço nas leituras.');
 return normalizeDraft(row);
}
export function publicLesson(row,aclConfirmed,now=Date.now()){
 const d=normalizeDraft(row);
 if(d.state!=='ministrada'&&dateMillis(d.date)>now)throw Error('Por padrão, só publique o registro a partir do próprio dia da aula.');
 const completed=d.state==='ministrada';
 if(completed&&(!d.completedTime||dateMillis(d.date,d.completedTime)>now))throw Error('Informe o término real; não publique aula ministrada antes do término.');
 if(d.pdfId&&aclConfirmed!==true)throw Error('Confirme as permissões restritas do PDF e os testes com as contas corretas.');
 const availableAt=dateMillis(d.date,completed?d.completedTime:'00:00');
 const {term,lessonId,scope,date,state,unit,title,description,readings,pdfId}=d;
 return {term,lessonId,sourceScope:scope,date,state,unit,title,description,readings,pdfId,downloadVerified:!!pdfId,availableAt};
}
export function selectTargets(profile,draft,ids){
 if(!profile?.admin)throw Error('Área exclusiva do docente.');
 const found=Array.isArray(ids)?[...new Set(ids)]:[];
 if(!found.length||found.length>2||found.some(id=>!validId(id)||id==='TODAS'))throw Error('Escolha uma ou duas turmas desta oferta.');
 if(draft.scope!=='TODAS'&&(found.length!==1||found[0]!==draft.scope))throw Error('Uma variante só pode ser publicada em sua turma.');
 if(found.some(id=>!profile.classes.some(c=>c.id===id&&c.term===draft.term&&courseClassAllowed(profile.config,c)&&(c.status??'active')==='active')))throw Error('Há uma turma fora desta oferta ativa.');
 return found;
}
export function chronologically(records){
 return [...records].sort((a,b)=>a.date.localeCompare(b.date)||a.lessonId.localeCompare(b.lessonId));
}
