// Restrictive permission policy: never accept a public, group, domain, editor, or unexpected reader.
function exactReaders(permissions,owner,readers){
 const target=new Set(readers.map(s=>s.trim().toLowerCase())),seen=new Set();let hasOwner=false;
 for(const p of permissions||[]){
  if(p.deleted===true)continue;
  const email=String(p.emailAddress||'').trim().toLowerCase();
  if(p.type!=='user'||!email)return false;
  if(p.role==='owner'&&email===owner.toLowerCase()){hasOwner=true;continue}
  if(p.role!=='reader'||!target.has(email))return false;
  seen.add(email);
 }
 return hasOwner&&seen.size===target.size&&[...target].every(x=>seen.has(x));
}
function pdfSignature(bytes){
 if(!Array.isArray(bytes)||bytes.length<12||bytes.length>10*1024*1024)return false;
 const ascii=(from,to)=>bytes.slice(from,to).map(n=>String.fromCharCode((n+256)%256)).join('');
 return ascii(0,5)==='%PDF-'&&ascii(Math.max(0,bytes.length-2048),bytes.length).includes('%%EOF');
}
function validKey(s){return typeof s==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(s)}
function publicationTime(d){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isFinite(Date.parse(d.date+'T00:00:00Z'))||new Date(d.date+'T00:00:00Z').toISOString().slice(0,10)!==d.date)throw Error('Data inválida.');
 const clock=d.state==='ministrada'?d.completedTime:'00:00';
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))throw Error('Término inválido.');
 return new Date(d.date+'T'+clock+':00-03:00').toISOString();
}
