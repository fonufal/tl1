// Não persistir arquivo ou saída; a lista pertence apenas ao Firestore privado.
const institutional=/^[^\s@/]+@([a-z0-9-]+\.)*ufal\.br$/;
export function parseRoster(raw){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>150000)throw Error('Arquivo de lista inválido ou muito grande.');
 const body=JSON.parse(raw);
 if(!Array.isArray(body)||!body.length||body.length>250)throw Error('Informe uma lista JSON de 1 a 250 estudantes.');
 const seen=new Set();
 return body.map((r,i)=>{
  if(!r||typeof r.email!=='string'||typeof r.name!=='string'||Object.keys(r).some(k=>!['email','name'].includes(k)))throw Error('Formato inválido na linha '+(i+1)+'.');
  const email=r.email.trim().toLowerCase(),name=r.name.trim().replace(/\s+/g,' ');
  if(!institutional.test(email)||email.length>180||name.length<2||name.length>120||seen.has(email))throw Error('E-mail, nome ou duplicação na linha '+(i+1)+'.');
  seen.add(email);return {email,name};
 });
}
export function rosterDiff(rows,existing){
 const newRows=[], conflicts=[];
 for(const row of rows){const old=existing.get(row.email);
  if(!old)newRows.push(row);
  else if(old.name!==row.name||old.active!==true)conflicts.push(row.email);
 }
 return {newRows,conflicts,unchanged:rows.length-newRows.length-conflicts.length};
}
