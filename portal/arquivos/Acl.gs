// Private ACL worker. Every externally callable entry authenticates Firebase first.
// Only a dedicated Firebase Auth principal. Never use a Workspace/IAM token.
function aclToken_(c,cleanupOnly=false){
 if(!cleanupOnly&&c.aclWorkerEnabled!==true)throw Error('Gestão de permissões não homologada.');
 const lock=LockService.getScriptLock(); if(!lock.tryLock(5000))throw Error('Autenticação do diário ocupada.');
 try{
 const props=PropertiesService.getScriptProperties(),key='TL1_ACL_FIREBASE_REFRESH_TOKEN';
 const refresh=props.getProperty(key),uid='tl1-private-files-service-v1';
 if(!refresh||c.aclWorkerUid!==uid)throw Error('Identidade do diário não configurada.');
 const cache=CacheService.getScriptCache(),ck='tl1AclFirebase:'+key_([c.projectId,uid,refresh].join('|'));
 let token=cache.get(ck),nextRefresh=null;
 if(!token){
  const response=UrlFetchApp.fetch('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(c.apiKey),{method:'post',payload:{grant_type:'refresh_token',refresh_token:refresh},muteHttpExceptions:true,followRedirects:false});
  if(response.getResponseCode()!==200)throw Error('Autenticação do diário indisponível.');
  const d=JSON.parse(response.getContentText());
  if(d.user_id!==uid||typeof d.id_token!=='string')throw Error('Identidade inválida.');
  token=d.id_token;nextRefresh=d.refresh_token;
 }
 const claims=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1])).getDataAsString());
 if(claims.sub!==uid||claims.aud!==c.projectId||claims.iss!=='https://securetoken.google.com/'+c.projectId||claims.firebase?.sign_in_provider!=='password'||claims.tl1_machine!==true||claims.email!=='tl1-private-files-service-v1@example.invalid'||!(claims.exp>Date.now()/1000+60))throw Error('Identidade inválida.');
 const rotated=nextRefresh&&nextRefresh!==refresh;
 if(rotated){
  if(typeof nextRefresh!=='string'||!/^\S{12,8192}$/.test(nextRefresh)||props.getProperty(key)!==refresh)throw Error('Rotação inválida.');
  props.setProperty(key,nextRefresh);
 }
 const cacheKey=rotated?'tl1AclFirebase:'+key_([c.projectId,uid,nextRefresh].join('|')):ck;
 cache.put(cacheKey,token,Math.min(300,Math.floor(claims.exp-Date.now()/1000-60)));
 return token;
 }finally{lock.releaseLock()}
}
function aclPath_(c,id){if(!/^[A-Za-z0-9_-]{1,160}$/.test(id))throw Error('Invalid file');return ['portalV2Offers',c.term,'fileAcl',id]}
function aclJobPath_(c,id){return ['portalV2Offers',c.term,'fileAclJobs',key_(id)]}
function aclSave_(c,owner,path,row){
 const clean={...row};delete clean.id;delete clean.updatedAt;
 const w=write_(c,path,clean,'updatedAt');if(clean.publicationVerifiedAt)w.update.fields.publicationVerifiedAt={timestampValue:clean.publicationVerifiedAt};const r=commit_(c,owner,[w]);if(!r.commitTime)throw Error('Journal not confirmed');
}
function aclEmail_(v){const s=String(v||'').trim().toLowerCase();if(!/^[^@/ ]+@[^@/ ]+\.[^@/ ]+$/.test(s))throw Error('Invalid email');return s}
function pilotReader_(c,email){return !c.pilot||email===c.ownerEmail.toLowerCase()||c.testEmails.map(x=>x.toLowerCase()).includes(email)}
function currentMember_(c,owner,cls,email,uid){
 if(!c.classIds.includes(cls)||!pilotReader_(c,email))return false;
 const a=get_(c,owner,['portalV2Offers',c.term,'emailAssignments',email]),cl=get_(c,owner,['portalV2Classes',cls]),en=get_(c,owner,['portalV2Classes',cls,'eligibleEmails',email]);
 return a?.active===true&&a.classId===cls&&cl?.term===c.term&&(cl.status??'active')==='active'&&en?.active===true&&(!uid||en.uid===uid&&get_(c,owner,['portalV2Classes',cls,'members',uid])?.email===email);
}
function currentMonitors_(c,owner,cls,act,strict=true){
 const configured=[...new Set((c.reviewersByActivity?.[cls+'|'+act]||[]).map(aclEmail_))].filter(x=>x!==c.ownerEmail.toLowerCase());
 if(configured.length>10||configured.some(x=>!pilotReader_(c,x))){if(strict)throw Error('Monitor fora do ambiente autorizado.');return [];}
 if(!configured.length)return [];
 const root=['portalV2Classes',cls],cl=get_(c,owner,root);
 if(!c.classIds.includes(cls)||cl?.term!==c.term||(cl.status??'active')!=='active'){if(strict)throw Error('Turma sem atividade vigente.');return [];}
 const roles=list_(c,owner,[...root,'roles']),specific=list_(c,owner,[...root,'presentationRoles']);
 return configured.map(email=>{
  const matches=roles.filter(x=>x.email===email&&x.active===true&&x.role==='monitor'&&Array.isArray(x.scopes)&&x.scopes.includes('presentations')&&specific.some(y=>y.id===x.id&&y.active===true&&Array.isArray(y.activityIds)&&y.activityIds.includes(act)));
  if(matches.length!==1){if(strict)throw Error('Monitor sem papel vigente nesta atividade.');return null;}
  return {email,uid:matches[0].id};
 }).filter(Boolean).sort((a,b)=>a.email.localeCompare(b.email));
}
function aclStable_(v){if(Array.isArray(v))return '['+v.map(aclStable_).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+aclStable_(v[k])).join(',')+'}';return JSON.stringify(v)}
function aclRecord_(c,owner,fileId,binding){
 if(!/^[A-Za-z0-9_-]{1,160}$/.test(fileId))throw Error('Invalid file');
 const path=aclPath_(c,fileId),prior=get_(c,owner,path);
 if(prior){
  if(prior.fileId!==fileId||prior.term!==c.term||aclStable_(prior.binding)!==aclStable_(binding))throw Error('Use uma cópia privada diferente para outro trabalho/aula/escopo.');
  return prior;
 }
 const row={fileId,term:c.term,binding,grants:{},createdAt:new Date().toISOString()};
 aclSave_(c,owner,path,row);return row;
}
function aclSameLease_(p,rec){
 return !!p&&p.type==='user'&&p.role==='reader'&&p.emailAddress?.toLowerCase()===rec.email&&p.id===rec.permissionId&&Date.parse(p.expirationTime)===Date.parse(rec.expiresAt);
}
function aclPermission_(rows,email){return rows.find(x=>x.deleted!==true&&x.type==='user'&&x.emailAddress?.toLowerCase()===email)}
function aclPersist_(c,owner,row){aclSave_(c,owner,aclPath_(c,row.fileId),row)}
// Every grant has a time limit. Expiry is a second line of defense if a trigger is interrupted.
// Never claim or delete a permission that existed before our recorded intent.
function aclReconcile_(c,owner,row,desired,base,{maxChanges=20,allowAdd=true}={}){
 const rows=perms_(row.fileId),map=new Map(desired.map(x=>[x.email,x])),baseline=new Set(base);
 let changes=0;const save=()=>aclPersist_(c,owner,row);
 // Before changing any slide grant, invalidate the prior publication receipt.
 const invalidate=()=>{if(row.binding.kind==='slides'&&row.publicationVerifiedAt){row.publicationVerifiedAt='';save()}};
 if(!allowAdd)invalidate();
 const live=email=>aclPermission_(rows,email);
 for(const [key,rec] of Object.entries(row.grants)){
  if(key!==key_(rec.email))throw Error('Journal mismatch');
  const p=live(rec.email),wanted=map.get(rec.email);
  if(rec.state==='intent'){
   // Network result lost: only adopt the exact lease recorded before a creation, not an arbitrary ACL.
   if(p){
    if(p.role!=='reader'||Date.parse(p.expirationTime)!==Date.parse(rec.expiresAt))throw Error('Concessão ambígua: conferir sem remover.');
    rec.permissionId=p.id;rec.state='managed';save();
   }else {rec.state='revoked';save();}
  }
  if(rec.state!=='managed')continue;
  if(!p){rec.state='revoked';save();continue}
  if(!aclSameLease_(p,rec))throw Error('Permissão mudou fora do portal; não remover automaticamente.');
  if(!wanted||Date.parse(wanted.expiresAt)<Date.now()||Date.parse(wanted.expiresAt)!==Date.parse(rec.expiresAt)&&wanted.kind==='peer'){
   if(changes>=maxChanges)return {done:false};
   // Only managed, matching, expiring reader permissions are removed.
   invalidate();Drive.Permissions.remove(row.fileId,rec.permissionId);
   if(aclPermission_(perms_(row.fileId),rec.email))throw Error('Revogação não confirmada.');
   rows.splice(rows.indexOf(p),1);rec.state='revoked';save();changes++;
  }
 }
 // Baseline may be owner, author or teacher. No public, group, domain, or unknown ACL.
 for(const p of rows){
  if(p.deleted===true)continue;
  const email=p.emailAddress?.toLowerCase(),rec=row.grants[key_(email||'')];
  if(p.type!=='user'||!email||(!baseline.has(email)&&!(rec?.state==='managed'&&aclSameLease_(p,rec))))throw Error('Permissão preexistente não gerida; use cópia privada ou regularize no Drive.');
  if(baseline.has(email)&&!['owner','reader','writer'].includes(p.role))throw Error('Papel preexistente inválido.');
  if(p.role==='owner'&&!baseline.has(email))throw Error('Proprietário inesperado.');
 }
 if(!allowAdd)return {done:true};
 for(const x of desired){
  if(!pilotReader_(c,x.email)||!Number.isFinite(Date.parse(x.expiresAt))||Date.parse(x.expiresAt)<=Date.now())throw Error('Expired authorization');
  if(baseline.has(x.email))continue;
  const p=live(x.email),key=key_(x.email),old=row.grants[key];
  if(p&&old?.state==='managed'&&aclSameLease_(p,old)&& (x.kind==='peer'||Date.parse(old.expiresAt)>Date.now()+86400000))continue;
  if(changes>=maxChanges)return {done:false};
  if(p){
   if(!old||!aclSameLease_(p,old))throw Error('Permissão não gerida');
   // Renew by revoke/regrant, so the intent always describes a creation with no prior permission.
   invalidate();Drive.Permissions.remove(row.fileId,old.permissionId);if(aclPermission_(perms_(row.fileId),x.email))throw Error('Revogação não confirmada.');
   rows.splice(rows.indexOf(p),1);old.state='revoked';save();changes++;
   if(changes>=maxChanges)return {done:false};
  }
  row.grants[key]={email:x.email,kind:x.kind,expiresAt:x.expiresAt,state:'intent',permissionId:''};save();
  invalidate();const created=Drive.Permissions.create({type:'user',role:'reader',emailAddress:x.email,expirationTime:x.expiresAt},row.fileId,{sendNotificationEmail:false,fields:'id,type,role,emailAddress,expirationTime'});
  const p2=aclPermission_(perms_(row.fileId),x.email);
  const rec=row.grants[key];rec.permissionId=created.id;
  if(!aclSameLease_(p2,rec))throw Error('Permissão temporária não confirmada.');
  rec.state='managed';save();rows.push(p2);changes++;
 }
 return {done:true};
}
function aclLease_(email,kind,expiresAt){return {email:aclEmail_(email),kind,expiresAt:new Date(expiresAt).toISOString()}}
function aclWeek_(now){return new Date(now+7*86400000).toISOString()}
function aclPortalActive_(c,owner){
 const p=get_(c,owner,['portalV2Config','current']);
 return p?.enabled===true&&p.activeTerm===c.term&&Boolean(p.pilotOnly)===c.pilot&&Array.isArray(p.classIds)&&c.classIds.every(x=>p.classIds.includes(x))&&(!c.pilot||Date.parse(p.pilotUntil)>Date.now())?p:null;
}
function aclCourseReaders_(c,owner,classes,strict=true){
 const result=new Set(),index=new Map(list_(c,owner,['portalV2Offers',c.term,'emailAssignments']).map(x=>[x.id,x]));
 for(const cls of classes){
  if(!c.classIds.includes(cls)){if(strict)throw Error('Turma fora da configuração vigente.');continue;}
  const cl=get_(c,owner,['portalV2Classes',cls]);if(cl?.term!==c.term||(cl.status??'active')!=='active')continue;
  for(const en of list_(c,owner,['portalV2Classes',cls,'eligibleEmails']))if(en.active===true){
   const email=aclEmail_(en.id);
   if(!pilotReader_(c,email)||index.get(email)?.active!==true||index.get(email)?.classId!==cls){if(strict)throw Error('Vínculo inconsistente');continue}
   if(email!==c.ownerEmail.toLowerCase())result.add(email);
  }
 }
 return [...result].sort();
}
function aclDesired_(c,owner,row,portal){
 const b=row.binding,teacher=c.ownerEmail.toLowerCase(),now=Date.now();
 // Closing either service or portal must still revoke all managed grants,
 // without needing access to the old roster or any active class.
 if(!portal){
  if(b.kind==='slides')return {base:[teacher],desired:[]};
  if(b.kind==='delivery')return {base:[teacher,b.author],desired:[]};
  throw Error('Invalid journal binding');
 }
 if(b.kind==='slides'){
  const actual=b.classes.filter(cls=>get_(c,owner,['portalV2Classes',cls,'courseLessons',b.lessonId])?.pdfId===row.fileId);
  // During publication a bounded intent allows granting before metadata commit. If abandoned, expire/revoke.
  const classes=portal?.courseLessonsEnabled===true?(actual.length?actual:(Date.parse(row.intentUntil)>now?b.classes:[])):[];
  return {base:[teacher],desired:aclCourseReaders_(c,owner,classes,false).map(e=>aclLease_(e,'slides',aclWeek_(now)))};
 }
 if(b.kind!=='delivery')throw Error('Invalid journal binding');
 if(!c.classIds.includes(b.cls))return {base:[teacher,b.author],desired:[]};
 const root=['portalV2Classes',b.cls,'presentationActivities',b.act],activity=get_(c,owner,root),state=get_(c,owner,[...root,'peerState','current']),sub=get_(c,owner,[...root,'submissions',b.topic]);
 const base=[teacher,b.author]; // preserve legitimate author/teacher access; author reader for teacher-owned uploads is baseline.
 const desired=[];
 if(portal?.presentationsEnabled===true&&activity&&peerFileId_(sub?.link)===row.fileId&&sub.submittedBy===b.uid){
  // Peer activities never grant Drive access to evaluators or monitors; the authorized viewer serves the PDF.
  if(!(activity.peerReviewCount>0))for(const x of currentMonitors_(c,owner,b.cls,b.act,false))desired.push(aclLease_(x.email,'monitor',aclWeek_(now)));
 }
 // A legitimate author remains a reader of their own submitted work; no peer permission is permanent.
 return {base,desired:[...new Map(desired.filter(x=>!base.includes(x.email)).map(x=>[x.email,x])).values()]};
}
// A time-driven owner-only trigger. Read one bounded page and resume by key; no student data in logs.
// Do not install until IAM, quotas, expiration and isolated revocation tests have passed.
function reconcileFileAcl_(){
 const c=config_(true),owner=aclToken_(c,true),lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
 try{
  const props=PropertiesService.getScriptProperties(),cursorKey='TL1_ACL_CURSOR_'+c.term,token=props.getProperty(cursorKey)||'',portal=c.enabled===true&&c.aclWorkerEnabled===true?aclPortalActive_(c,owner):null;
  const url=base_(c)+'/portalV2Offers/'+encodeURIComponent(c.term)+'/fileAcl?pageSize=5'+(token?'&pageToken='+encodeURIComponent(token):'');
  const page=request_(url,owner);
  for(const doc of page.documents||[]){
   const row=fields_(doc);try{
    const plan=aclDesired_(c,owner,row,portal),r=aclReconcile_(c,owner,row,plan.desired,plan.base,{maxChanges:20,allowAdd:!!portal});
    row.lastStatus=r.done?'reconciled':'pending';aclPersist_(c,owner,row);
   }catch(_){if(row.binding?.kind==='slides')row.publicationVerifiedAt='';row.lastStatus='attention';aclPersist_(c,owner,row)}
  }
  if(page.nextPageToken)props.setProperty(cursorKey,page.nextPageToken);else props.deleteProperty(cursorKey);
 }finally{lock.releaseLock()}
}
