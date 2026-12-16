// Candidato isolado: funções privadas do Apps Script (sufixo _). Não expor como RPC.
// O adaptador usa apenas chave de API, sem Authorization/OAuth Drive, e não grava arquivos.
function drivePdfLink_(raw){
 if(typeof raw!=='string'||raw.length>2048)throw Error('LINK_INVALIDO');
 const m=/^https:\/\/drive\.google\.com\/(?:file\/d\/([A-Za-z0-9_-]{10,200})(?:\/(?:view|preview))?\/?|open\/?)(?:\?([^#\s]*))?(?:#[^\s]*)?$/.exec(raw.trim());
 if(!m)throw Error('LINK_INVALIDO');
 const q={};
 for(const s of (m[2]||'').split('&').filter(Boolean)){
  const [k,...v]=s.split('=');
  if(!['id','resourcekey'].includes(k))continue;
  if(Object.prototype.hasOwnProperty.call(q,k)||v.length!==1||!/^[A-Za-z0-9_-]{1,200}$/.test(v[0]))throw Error('LINK_INVALIDO');
  q[k]=v[0];
 }
 const id=m[1]||q.id;
 if(!/^[A-Za-z0-9_-]{10,200}$/.test(id||'')||(m[1]&&q.id&&q.id!==m[1]))throw Error('LINK_INVALIDO');
 const resourceKey=q.resourcekey||'';
 return {id,resourceKey,link:'https://drive.google.com/file/d/'+id+'/view'+(resourceKey?'?resourcekey='+resourceKey:'')};
}

function drivePdfVerify_(raw,key,io,expected=null,withBytes=false){
 if(typeof key!=='string'||!key.trim())throw Error('SERVICO_INDISPONIVEL');
 const f=drivePdfLink_(raw);
 if(expected&&(expected.fileId!==f.id||expected.link!==f.link||!/^[0-9a-f]{64}$/.test(expected.sha256||'')))throw Error('RECIBO_INVALIDO');
 const base='https://www.googleapis.com/drive/v3/files/'+f.id+'?';
 const headers={'X-Goog-Api-Key':key.trim(),...(f.resourceKey?{'X-Goog-Drive-Resource-Keys':f.id+'/'+f.resourceKey}:{})};
 const max=10*1024*1024;
 function request(query,extra={}){
  let r;
  try{r=io.fetch(base+query,{...headers,...extra});}catch(_){throw Error('SERVICO_INDISPONIVEL')}
  if(r.status===404)throw Error('ACESSO_NAO_CONFIRMADO');
  if(r.status===403){
   let e;try{e=JSON.parse(r.text()).error}catch(_){}
   // Google also returns 403 for quota, restriction and service errors.
   // Only a known file ACL reason is an access error; opaque 403 is unconfirmed.
   if(e?.errors?.some(x=>['insufficientFilePermissions','appNotAuthorizedToFile','domainPolicy','downloadRestrictedForRevision','cannotDownloadFile'].includes(x.reason)))throw Error('ACESSO_NAO_CONFIRMADO');
   throw Error('SERVICO_INDISPONIVEL');
  }
  if(![200,206].includes(r.status))throw Error('SERVICO_INDISPONIVEL');
  return r;
 }
 function meta(){
  const r=request('fields=id,mimeType,trashed,size,version,sha256Checksum,capabilities(canDownload)&supportsAllDrives=true');
  if(r.status!==200)throw Error('SERVICO_INDISPONIVEL');
  let x;try{x=JSON.parse(r.text());}catch(_){throw Error('SERVICO_INDISPONIVEL')}
  if(x.id!==f.id||x.trashed!==false||x.capabilities?.canDownload!==true)throw Error('ACESSO_NAO_CONFIRMADO');
  if(x.mimeType!=='application/pdf'||!/^\d+$/.test(String(x.size))||!Number.isSafeInteger(Number(x.size))||Number(x.size)<5)throw Error('PDF_INVALIDO');
  if(!/^\d+$/.test(String(x.version)))throw Error('SERVICO_INDISPONIVEL');
  if(x.sha256Checksum!==undefined&&!/^[a-fA-F0-9]{64}$/.test(x.sha256Checksum))throw Error('INTEGRIDADE_NAO_CONFIRMADA');
  return {size:Number(x.size),version:String(x.version),hash:x.sha256Checksum?.toLowerCase()||''};
 }
 const first=meta();
 if(expected&&first.hash&&first.hash!==expected.sha256)throw Error('ARQUIVO_ALTERADO');
 const all=withBytes||!first.hash;
 if(first.size>max)throw Error('PDF_EXCEDE_LIMITE_DE_CONFERENCIA');
 const r=request('alt=media&supportsAllDrives=true',all?{}:{Range:'bytes=0-4'});
 const b=r.bytes();
 if(!b||b.length<5||[37,80,68,70,45].some((v,i)=>(b[i]&255)!==v))throw Error('PDF_INVALIDO');
 let hash=first.hash,source='drive-sha256';
 if(r.status===200){
  if(b.length!==first.size||b.length>max)throw Error('INTEGRIDADE_NAO_CONFIRMADA');
  const computed=io.sha256(b);
  if(!/^[0-9a-f]{64}$/.test(computed)||hash&&computed!==hash)throw Error('ARQUIVO_ALTERADO');
  if(!hash){hash=computed;source='download-sha256'}
 }else{
  const range=r.header('Content-Range');
  if(all||b.length!==5||range!=='bytes 0-4/'+first.size)throw Error('INTEGRIDADE_NAO_CONFIRMADA');
 }
 const last=meta();
 if(last.size!==first.size||last.version!==first.version||last.hash!==first.hash)throw Error('ARQUIVO_ALTERADO');
 if(expected&&expected.sha256!==hash)throw Error('ARQUIVO_ALTERADO');
 const receipt={fileId:f.id,link:f.link,sha256:hash,size:first.size,version:first.version,source};
 return withBytes?{receipt,bytes:b}:receipt;
}

function drivePdfServerVerify_(raw,expected=null,withBytes=false){
 const key=PropertiesService.getScriptProperties().getProperty('TL1_PUBLIC_DRIVE_API_KEY');
 return drivePdfVerify_(raw,key,{
  fetch:(url,headers)=>{
   const res=UrlFetchApp.fetch(url,{method:'get',headers,muteHttpExceptions:true,followRedirects:false});
   return {status:res.getResponseCode(),text:()=>res.getContentText(),bytes:()=>res.getContent(),header:(name)=>{
    const h=res.getAllHeaders();const k=Object.keys(h).find(x=>x.toLowerCase()===name.toLowerCase());return k?String(h[k]):'';
   }};
  },
  sha256:bytes=>Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes).map(n=>(n&255).toString(16).padStart(2,'0')).join('')
 },expected,withBytes);
}
