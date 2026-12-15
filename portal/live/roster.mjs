// Private roster input; no aliases are collapsed and raw files are not retained.
const syntax=/^[^@\s/]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
export function normalizeEmail(value){
 if(typeof value!=='string')return null;
 const email=value.trim().toLowerCase();
 return email.length<=254&&syntax.test(email)&&!email.includes('..')&&!email.startsWith('.')&&!email.split('@')[0].endsWith('.')?email:null;
}
const metadata=(v,n)=>{
 if(v==null)return '';
 if(typeof v!=='string'||v.length>n||/[\u0000-\u001f\u007f]/.test(v))throw Error('Metadados inválidos.');
 return v.trim();
};
const textBytes=v=>new TextEncoder().encode(v).length;
function splitRow(s,separator){
 const columns=[];let current='',quoted=false,closed=false;
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(c==='"'){
   if(quoted){if(s[i+1]==='"'){current+='"';i++}else{quoted=false;closed=true}}
   else if(current.trim()===''&&!closed){current='';quoted=true}else throw Error('Aspas inválidas.');
  }else if(quoted)current+=c;
  else if(c===separator){columns.push(current.trim());current='';closed=false}
  else if(closed&&!/\s/.test(c))throw Error('Texto fora das aspas.');
  else current+=c;
 }
 if(quoted)throw Error('Aspas não fechadas.');
 return [...columns,current.trim()];
}
export const ROSTER_INPUT_LIMIT=250;
export const ROSTER_PREVIEW_ROWS=12;
const headings={email:'email','e-mail':'email',name:'name',nome:'name',registration:'registration',matricula:'registration','matrícula':'registration'};
export function previewRoster(raw){
 if(typeof raw!=='string'||textBytes(raw)>150000)throw Error('Lista inválida ou maior que 150 kB.');
 raw=raw.replace(/^\uFEFF/,'').trim();if(!raw)throw Error('Informe pelo menos um e-mail.');
 let input,headers;
 if(raw[0]==='['){
  input=JSON.parse(raw);if(!Array.isArray(input))throw Error('Lista JSON inválida.');
  input=input.map((value,i)=>({value,line:i+1}));
 }else{
  const lines=raw.split(/\r?\n/).map((text,i)=>({text,line:i+1})).filter(x=>x.text.trim());
  const first=lines[0].text, separator=first.includes('\t')?'\t':first.includes(';')?';':',';
  let names;
  try{names=splitRow(first,separator).map(x=>headings[x.toLowerCase()]||'')}catch{names=[]}
  if(names.includes('email')){
   if(names.some(x=>!x)||new Set(names).size!==names.length)throw Error('Use cabeçalhos distintos: e-mail, nome, matrícula.');
   headers=names;lines.shift();
  }
  input=lines.map(({text,line})=>{
   try{
    const cols=splitRow(text,separator);
    if(cols.length>3||(headers&&cols.length!==headers.length))throw Error('Número de campos inválido.');
    return {line,value:Object.fromEntries((headers||['email','name','registration']).slice(0,cols.length).map((h,i)=>[h,cols[i]]))};
   }catch{return {line,value:null}}
  });
 }
 if(!input.length||input.length>ROSTER_INPUT_LIMIT)throw Error('Informe entre 1 e '+ROSTER_INPUT_LIMIT+' linhas.');
 const rows=[],invalid=[],duplicates=[],conflicts=[],seen=new Map();
 for(const {value,line} of input){
  try{
   if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['email','name','registration'].includes(k)))throw Error();
   const email=normalizeEmail(value.email);if(!email)throw Error();
   const name=metadata(value.name,120),registration=metadata(value.registration,80),row={email,name,registration,line};
   if(!seen.has(email)){seen.set(email,row);rows.push(row)}
   else{
    const first=seen.get(email);
    if((name&&first.name&&name!==first.name)||(registration&&first.registration&&registration!==first.registration))conflicts.push({line,withLine:first.line});
    else {if(name&&!first.name)first.name=name;if(registration&&!first.registration)first.registration=registration;duplicates.push(line)}
   }
  }catch{invalid.push(line)}
 }
 return {rows,invalid,duplicates,conflicts,total:input.length};
}
export function parseRoster(raw){
 const parsed=previewRoster(raw);
 if(parsed.invalid.length||parsed.conflicts.length)throw Error('Corrija as linhas inválidas ou divergentes antes de gravar.');
 return parsed.rows.map(({email,name,registration})=>({email,name,registration}));
}
export function rosterDiff(rows,existing){
 const newRows=[], conflicts=[];
 for(const row of rows){
  const old=existing.get(row.email);
  if(!old)newRows.push(row);
  else if((row.name&&old.name!==row.name)||(row.registration&&old.registration!==row.registration)||old.active!==true)conflicts.push(row.email);
 }
 return {newRows,conflicts,unchanged:rows.length-newRows.length-conflicts.length};
}
export function classifyRosterRow(row,classId,assignment,enrollments){
 const thisEnrollment=enrollments.get(classId);
 const elsewhere=[...enrollments].filter(([id,data])=>id!==classId&&data?.active===true).map(([id])=>id);
 if(elsewhere.length)return {state:'conflict',reason:'Vínculo ativo em outra turma.',classIds:elsewhere};
 if(assignment?.active===true&&assignment.classId!==classId)return {state:'conflict',reason:'Índice ativo em outra turma.',classIds:[assignment.classId]};
 if(assignment?.active===false||thisEnrollment?.active===false)return {state:'conflict',reason:'Revogado ou transferido; exige operação docente explícita.'};
 if(assignment?.active===true&&(!thisEnrollment||thisEnrollment.active!==true))return {state:'conflict',reason:'Índice ativo sem vínculo correspondente.'};
 if(thisEnrollment&&thisEnrollment.active!==true)return {state:'conflict',reason:'Estado anterior não reconhecido.'};
 if(thisEnrollment&&((row.name&&row.name!==thisEnrollment.name)||(row.registration&&row.registration!==thisEnrollment.registration)))return {state:'conflict',reason:'Metadados diferentes; revise no cadastro.'};
 if(!thisEnrollment)return {state:'add'};
 return assignment?.active===true?{state:'same'}:{state:'index'};
}

// Three rule-checked writes per new email. Keep two rows per transaction,
// below the Firestore 20-call budget even if lookups are not cached (9 calls per row).
export const ROSTER_TRANSACTION_ROWS=2;
export async function commitRosterChunks(rows,write,onProgress) {
 const done={added:0,indexed:0,unchanged:0};
 let confirmed=0;
 for(let i=0;i<rows.length;i+=ROSTER_TRANSACTION_ROWS){
  const chunk=rows.slice(i,i+ROSTER_TRANSACTION_ROWS);
  try {
   const result=await write(chunk);
   for(const k of Object.keys(done))done[k]+=result[k];
   confirmed+=chunk.length;
  } catch(error) {
   throw Object.assign(Error('Gravação interrompida: '+confirmed+' de '+rows.length+' endereços em lotes confirmados ('+done.added+' novos, '+done.indexed+' regularizados e '+done.unchanged+' já registrados). O último lote pode ter sido gravado sem confirmação. Confira a mesma lista na mesma turma e confirme novamente para retomar sem duplicar vínculos.'),{progress:{...done,confirmed,total:rows.length},cause:error});
  }
  onProgress?.({...done,confirmed,total:rows.length});
 }
 return done;
}
