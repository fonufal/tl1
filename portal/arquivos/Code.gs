// Apps Script separate from attendance and Calendar. Firestore calls use the user's ID token,
// not the script owner's IAM. Drive operations execute as the authorized institutional owner.
function config_(){
 const c=JSON.parse(PropertiesService.getScriptProperties().getProperty('TL1_FILES_CONFIG')||'{}');
 if(c.enabled!==true||!c.projectId||!c.apiKey||!c.ownerEmail||!validKey(c.deliveryFolderId)||!validKey(c.courseFolderId)||typeof c.pilot!=='boolean'||!c.term||!Array.isArray(c.classIds)||!c.classIds.length||c.classIds.length>2)throw Error('Closed');
 if(c.pilot&&(!/^piloto-\d{8}$/.test(c.term)||c.classIds.length!==2||!Array.isArray(c.testEmails)||c.testEmails.length!==2||c.classIds.some(id=>!id.startsWith(c.term+'-'))))throw Error('Closed');
 if(!c.pilot&&!/^\d{4}\.[12]$/.test(c.term))throw Error('Closed');
 if(c.deliveryFolderId===c.courseFolderId)throw Error('Closed');
 return c;
}
function identify_(c,token){
 if(typeof token!=='string'||token.length>12000||token.split('.').length!==3)throw Error('Invalid');
 const claims=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1])).getDataAsString());
 if(claims.aud!==c.projectId||claims.iss!=='https://securetoken.google.com/'+c.projectId||!claims.sub||claims.exp<=Date.now()/1000||claims.email_verified!==true||claims.firebase?.sign_in_provider!=='google.com')throw Error('Invalid');
 const r=UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(c.apiKey),{method:'post',contentType:'application/json',payload:JSON.stringify({idToken:token}),muteHttpExceptions:true,followRedirects:false});
 if(r.getResponseCode()!==200)throw Error('Invalid');
 const u=JSON.parse(r.getContentText()).users?.[0],email=String(u?.email||'').trim().toLowerCase();
 if(!u||u.localId!==claims.sub||u.disabled===true||u.emailVerified!==true||email!==String(claims.email).toLowerCase()||(u.validSince&&+u.validSince>+claims.auth_time))throw Error('Invalid');
 return {uid:u.localId,email};
}
function base_(c){return 'https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(c.projectId)+'/databases/(default)/documents'}
function name_(c,parts){if(parts.some(x=>typeof x!=='string'||!x||x.length>254||x.includes('/')||x==='.'||x==='..'))throw Error('Invalid');return 'projects/'+c.projectId+'/databases/(default)/documents/'+parts.join('/')}
function request_(url,token,body,method='get',allow404=false){
 const options={method,headers:{Authorization:'Bearer '+token},muteHttpExceptions:true,followRedirects:false};
 if(body!==undefined){options.contentType='application/json';options.payload=JSON.stringify(body)}
 const r=UrlFetchApp.fetch(url,options);
 if(r.getResponseCode()===404&&allow404)return null;
 if(r.getResponseCode()!==200)throw Error('Server rejected request');
 const raw=r.getContentText();if(!raw)return {};
 try{return JSON.parse(raw)}catch(_){return raw.trim().split('\n').map(JSON.parse)}
}
function val_(x){if(!x)return null;for(const k of ['stringValue','booleanValue','timestampValue','doubleValue'])if(k in x)return x[k];if('integerValue'in x)return Number(x.integerValue);if('arrayValue'in x)return (x.arrayValue.values||[]).map(val_);if('mapValue'in x)return fields_(x.mapValue);return null}
function fields_(d){return d?Object.fromEntries(Object.entries(d.fields||{}).map(([k,v])=>[k,val_(v)])):null}
function valueOut_(v){
 if(v===null)return {nullValue:null};if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
 if(typeof v==='boolean')return {booleanValue:v};if(typeof v==='string')return {stringValue:v};
 if(Array.isArray(v))return {arrayValue:{values:v.map(valueOut_)}};
 if(v&&typeof v==='object')return {mapValue:{fields:fieldsOut_(v)}};
 throw Error('Invalid data');
}
function fieldsOut_(v){return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,valueOut_(x)]))}
function get_(c,token,parts){name_(c,parts);return fields_(request_(base_(c)+'/'+parts.map(encodeURIComponent).join('/'),token,undefined,'get',true))}
function list_(c,token,parts){
 name_(c,parts);let rows=[],page;
 do{const d=request_(base_(c)+'/'+parts.map(encodeURIComponent).join('/')+'?pageSize=100'+(page?'&pageToken='+encodeURIComponent(page):''),token);
  rows.push(...(d.documents||[]).map(x=>({id:x.name.split('/').pop(),...fields_(x)})));page=d.nextPageToken;
  if(rows.length>1000)throw Error('Lista excede limite seguro.');
 }while(page);
 return rows;
}
function portal_(c,token){
 const p=get_(c,token,['portalV2Config','current']);
 if(p?.enabled!==true||p.activeTerm!==c.term||Boolean(p.pilotOnly)!==c.pilot||!Array.isArray(p.classIds)||c.classIds.some(id=>!p.classIds.includes(id))||c.pilot&&(!Number.isFinite(Date.parse(p.pilotUntil))||Date.parse(p.pilotUntil)<=Date.now()))throw Error('Closed');
 return p;
}
function student_(c,token,who,p,cls){
 if(c.pilot&&!c.testEmails.map(s=>s.toLowerCase()).includes(who.email))throw Error('Denied');
 if(!c.classIds.includes(cls)||!p.classIds.includes(cls))throw Error('Denied');
 const a=get_(c,token,['portalV2Offers',c.term,'emailAssignments',who.email]);
 const path=['portalV2Classes',cls],en=get_(c,token,[...path,'eligibleEmails',who.email]),me=get_(c,token,[...path,'members',who.uid]),cl=get_(c,token,path);
 if(a?.active!==true||a.classId!==cls||en?.active!==true||en.uid!==who.uid||me?.email!==who.email||cl?.term!==c.term||(cl.status??'active')!=='active')throw Error('Denied');
}
function admin_(c,token,who){
 if(who.email!==c.ownerEmail.toLowerCase()||get_(c,token,['admins',who.uid])?.active!==true)throw Error('Denied');
}
function perms_(id){
 let rows=[],pageToken;do{
  const r=Drive.Permissions.list(id,{fields:'nextPageToken,permissions(id,type,role,emailAddress,deleted)',pageSize:100,...(pageToken?{pageToken}:{})});
  rows.push(...(r.permissions||[]));pageToken=r.nextPageToken;if(rows.length>1000)throw Error('Too many permissions');
 }while(pageToken);return rows;
}
function verifyFolder_(id,c){
 const f=Drive.Files.get(id,{fields:'id,mimeType,trashed,driveId'});
 if(f.trashed||f.driveId||f.mimeType!=='application/vnd.google-apps.folder'||!exactReaders(perms_(id),c.ownerEmail,[]))throw Error('Pasta precisa ser privada do docente.');
}
function pdfMeta_(id,folder){
 const f=Drive.Files.get(id,{fields:'id,mimeType,trashed,parents,size,driveId,appProperties'});
 if(f.trashed||f.driveId||f.mimeType!=='application/pdf'||!f.parents?.includes(folder)||!Number.isFinite(Number(f.size))||Number(f.size)<=0)throw Error('Arquivo não corresponde ao PDF autorizado.');
 return f;
}
function hash_(bytes){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes).map(n=>((n+256)%256).toString(16).padStart(2,'0')).join('')}
function key_(s){return hash_(Utilities.newBlob(s).getBytes())}
function commit_(c,token,writes,tx){
 return request_(base_(c)+':commit',token,{writes,...(tx?{transaction:tx}:{})},'post');
}
function txRead_(c,token,tx,paths){
 const names=paths.map(p=>name_(c,p));
 const res=request_(base_(c)+':batchGet',token,{documents:names,transaction:tx},'post');
 const rows=Array.isArray(res)?res:[res],map=new Map(rows.map(x=>[x.found?.name||x.missing,fields_(x.found)]));
 if(names.some(n=>!map.has(n)))throw Error('Incomplete read');
 return names.map(n=>map.get(n));
}
function write_(c,path,obj,stamp,create=false){
 const w={update:{name:name_(c,path),fields:fieldsOut_(obj)},updateTransforms:[{fieldPath:stamp,setToServerValue:'REQUEST_TIME'}]};
 if(create)w.currentDocument={exists:false};return w;
}
function deliveryContext_(c,token,who,p,cls,act,topic){
 if(p.presentationsEnabled!==true||p.directPdfEnabled!==true||!validKey(cls)||!validKey(act)||!validKey(topic))throw Error('Closed');
 student_(c,token,who,p,cls);
 const root=['portalV2Classes',cls,'presentationActivities',act],activity=get_(c,token,root),claim=get_(c,token,[...root,'claims',who.uid]),res=get_(c,token,[...root,'reservations',topic]);
 if(!activity||activity.published!==true||activity.kind!=='delivery'||!['pdf','both'].includes(activity.format)||claim?.topicId!==topic||res?.status!=='active')throw Error('Denied');
 return {root,activity};
}
function uploadDelivery(form){
 try{
  const c=config_(),token=form?.token,who=identify_(c,token),p=portal_(c,token),cls=form.classId,act=form.activityId,topic=form.topicId;
  const d=deliveryContext_(c,token,who,p,cls,act,topic),path=[...d.root,'submissions',topic];
  const previous=get_(c,token,path);if(previous)return {confirmed:true,existing:true};
  if(!Number.isFinite(Date.parse(d.activity.deadline))||Date.parse(d.activity.deadline)<=Date.now())throw Error('Prazo encerrado.');
  const blob=form.file,bytes=blob?.getBytes?.();
  if(!blob||!pdfSignature(bytes))throw Error('PDF inválido ou maior que 10 MB.');
  const digest=hash_(bytes),key=key_([c.term,cls,act,topic].join('\n')),lock=LockService.getScriptLock();
  if(!lock.tryLock(20000))throw Error('O serviço está ocupado.');
  try{
   const current=deliveryContext_(c,token,who,portal_(c,token),cls,act,topic),old=get_(c,token,path);
   if(old)return {confirmed:true,existing:true};
   if(Date.parse(current.activity.deadline)<=Date.now())throw Error('Prazo encerrado.');
   verifyFolder_(c.deliveryFolderId,c);
   const q="'"+c.deliveryFolderId+"' in parents and trashed = false and appProperties has { key='tl1SubmissionKey' and value='"+key+"' }";
   const existing=Drive.Files.list({q,fields:'nextPageToken,files(id,appProperties)',pageSize:10}).files||[];
   if(existing.length>1)throw Error('Conflito de arquivo. Solicite conferência.');
   let f=existing[0];
   if(f&&(f.appProperties?.tl1Hash!==digest||f.appProperties?.tl1Uploader!==key_(who.uid)))throw Error('Há outro arquivo pendente. Solicite conferência ao professor.');
   if(!f)f=Drive.Files.create({name:'TL1-'+key.slice(0,16)+'.pdf',mimeType:'application/pdf',parents:[c.deliveryFolderId],appProperties:{tl1SubmissionKey:key,tl1Hash:digest,tl1Uploader:key_(who.uid)}},blob.setContentType('application/pdf'),{fields:'id,appProperties'});
   pdfMeta_(f.id,c.deliveryFolderId);
   // Reviewers are provisioned explicitly in private server config, never from student input.
   // Only the owner, the uploader, and the approved activity reviewers may read.
   const reviewers=(c.reviewersByActivity?.[cls+'|'+act]||[]).map(x=>String(x).trim().toLowerCase());
   if(reviewers.length>10||reviewers.some(x=>!x.includes('@'))||c.pilot&&reviewers.some(x=>x!==c.ownerEmail.toLowerCase()&&!c.testEmails.map(y=>y.toLowerCase()).includes(x)))throw Error('ACL inválida.');
   const allowed=[...new Set([who.email,...reviewers])].filter(x=>x!==c.ownerEmail.toLowerCase());
   const before=perms_(f.id);
   if(!before.every(x=>x.deleted===true||x.type==='user'&&(x.role==='owner'&&x.emailAddress?.toLowerCase()===c.ownerEmail.toLowerCase()||x.role==='reader'&&allowed.includes(x.emailAddress?.toLowerCase()))))throw Error('Permissões inesperadas.');
   for(const email of allowed)if(!before.some(x=>x.type==='user'&&x.role==='reader'&&x.emailAddress?.toLowerCase()===email))Drive.Permissions.create({type:'user',role:'reader',emailAddress:email},f.id,{sendNotificationEmail:false});
   if(!exactReaders(perms_(f.id),c.ownerEmail,allowed))throw Error('Permissões não confirmadas.');
   const data={destination:'drive',format:'pdf',link:'https://drive.google.com/file/d/'+f.id+'/view',reference:'',submittedBy:who.uid};
   // request.time is enforced by existing Firestore Rules, including deadline and claimant.
   try{commit_(c,token,[write_(c,path,data,'submittedAt',true)])}catch(_){/* read back below; never fabricate receipt */}
   const saved=get_(c,token,path);
   if(!saved||saved.link!==data.link||saved.submittedBy!==who.uid)throw Error('Entrega não confirmada. O arquivo privado foi preservado para retomada ou conferência.');
   return {confirmed:true,existing:false};
  }finally{lock.releaseLock()}
 }catch(e){return {confirmed:false,message:'Não foi possível confirmar a entrega. Confira o prazo, o arquivo e o histórico; se persistir, procure o docente.'}}
}
function publishCourse(token,raw){
 try{
  const c=config_(),who=identify_(c,token),p=portal_(c,token);admin_(c,token,who);
  if(p.courseLessonsEnabled!==true||p.courseVerifyEnabled!==true||typeof raw!=='string'||raw.length>2000)throw Error('Closed');
  const v=JSON.parse(raw),ids=[...new Set(v.targetIds||[])];
  if(v.term!==c.term||!validKey(v.lessonId)||!validKey(v.scope)||!Number.isInteger(v.revision)||v.revision<1||!ids.length||ids.length>2||ids.some(id=>!c.classIds.includes(id))||v.scope!=='TODAS'&&(ids.length!==1||ids[0]!==v.scope))throw Error('Invalid');
  const lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('Busy');
  try{
   const draftPath=['portalV2CourseOffers',c.term,'drafts',v.scope+':'+v.lessonId],draft=get_(c,token,draftPath);
   if(!draft||draft.revision!==v.revision||draft.term!==c.term||draft.scope!==v.scope||draft.lessonId!==v.lessonId)throw Error('Draft changed');
   const availableAt=publicationTime(draft);
   if(Date.parse(availableAt)>Date.now()||!draft.pdfId||draft.state!=='ministrada')throw Error('Invalid');
   const dest=ids.map(id=>['portalV2Classes',id,'courseLessons',v.lessonId]),prior=dest.map(path=>get_(c,token,path));
   const indices=ids.map((_,i)=>i).filter(i=>!(v.scope==='TODAS'&&prior[i]?.sourceScope===ids[i]));
   if(!indices.length)return {confirmed:true,published:0,preserved:ids.length};
   verifyFolder_(c.courseFolderId,c);pdfMeta_(draft.pdfId,c.courseFolderId);
   const readers=new Set(),enrollmentPaths=[],assignmentPaths=[];
   for(const i of indices){
    const cls=get_(c,token,['portalV2Classes',ids[i]]);
    if(cls?.term!==c.term||(cls.status??'active')!=='active')throw Error('Denied');
    for(const row of list_(c,token,['portalV2Classes',ids[i],'eligibleEmails']))if(row.active===true){
     if(!row.id.includes('@'))throw Error('Invalid roster');const email=row.id.toLowerCase();if(readers.has(email))throw Error('Conflicting roster');readers.add(email);enrollmentPaths.push(['portalV2Classes',ids[i],'eligibleEmails',email]);assignmentPaths.push(['portalV2Offers',c.term,'emailAssignments',email]);
    }
   }
   if(!readers.size||c.pilot&&[...readers].some(x=>!c.testEmails.map(s=>s.toLowerCase()).includes(x)))throw Error('Invalid roster');
   readers.delete(c.ownerEmail.toLowerCase());
   if(!exactReaders(perms_(draft.pdfId),c.ownerEmail,[...readers]))return {confirmed:false,message:'As permissões do PDF não correspondem exatamente aos estudantes ativos das turmas selecionadas. Corrija as permissões no Drive; nenhuma publicação realizada.'};
   // No ACL is changed by this endpoint. A shared, older or differently scoped PDF is refused.
   const tx=request_(base_(c)+':beginTransaction',token,{options:{readWrite:{}}},'post').transaction;
   let committed=false;
   try{
    const [stored,...actual]=txRead_(c,token,tx,[draftPath,...dest]);
    if(stored?.revision!==v.revision||stored.pdfId!==draft.pdfId||actual.some((x,i)=>(x?.revision??0)!==(prior[i]?.revision??0)))throw Error('State changed');
    // Re-read all authorizations in the same transaction, in bounded batches.
    // Firestore rules still enforce the teacher role and publication revision.
    for(let start=0;start<enrollmentPaths.length;start+=30){const en=enrollmentPaths.slice(start,start+30),as=assignmentPaths.slice(start,start+30),rows=txRead_(c,token,tx,[...en,...as]);for(let j=0;j<en.length;j++)if(rows[j]?.active!==true||rows[j+en.length]?.active!==true||rows[j+en.length]?.classId!==en[j][1])throw Error('Roster changed')}
    if(!exactReaders(perms_(draft.pdfId),c.ownerEmail,[...readers]))throw Error('ACL changed');
    const writes=[],expected=[];
    for(const i of indices){
     if(actual[i]?.sourceScope===v.scope&&actual[i]?.draftRevision===v.revision)continue;
     const rev=(actual[i]?.revision??0)+1,{term,lessonId,date,state,unit,title,description,readings,pdfId}=stored;
     const row={term,lessonId,sourceScope:v.scope,date,state,unit,title,description,readings,pdfId,downloadVerified:true,revision:rev,draftRevision:v.revision};
     const w=write_(c,dest[i],row,'publishedAt',!actual[i]),ver=write_(c,[...dest[i],'versions',String(rev)],row,'publishedAt',true);
     w.update.fields.availableAt={timestampValue:availableAt};ver.update.fields.availableAt={timestampValue:availableAt};
     writes.push(w,ver);expected.push({i,rev});
    }
    if(writes.length){const receipt=commit_(c,token,writes,tx);if(!receipt.commitTime)throw Error('No receipt');committed=true}
    for(const {i,rev} of expected){const check=get_(c,token,dest[i]);if(check?.revision!==rev||check.pdfId!==draft.pdfId)throw Error('No receipt')}
    return {confirmed:true,published:expected.length,preserved:ids.length-expected.length};
   }finally{if(!committed&&tx)try{request_(base_(c)+':rollback',token,{transaction:tx},'post')}catch(_){}}
  }finally{lock.releaseLock()}
 }catch(_){return {confirmed:false,message:'Publicação não confirmada. Confira a revisão, o PDF privado, o horário e os registros antes de repetir.'}}
}
function doGet(){return HtmlService.createHtmlOutput('<p>Volte ao Portal TL1.</p>')}
function doPost(e){
 try{const c=config_(),form=e?.parameter||{},who=identify_(c,form.token),p=portal_(c,form.token);
  if(form.action==='course'){admin_(c,form.token,who);if(p.courseVerifyEnabled!==true)throw Error('Closed')}
  else if(form.action==='delivery')deliveryContext_(c,form.token,who,p,form.classId,form.activityId,form.topicId);
  else if(form.action==='peer'){admin_(c,form.token,who);if(p.peerDeliveryEnabled!==true)throw Error('Closed');peerAccessPlan_(c,form.token,form.classId,form.activityId)}
  else throw Error('Invalid');
  const t=HtmlService.createTemplateFromFile('Files');t.action=form.action;t.token=form.token;t.classId=form.classId||'';t.activityId=form.activityId||'';t.topicId=form.topicId||'';t.payload=form.payload||'';
  t.portal=(c.pilot?'https://fonufal.github.io/tl1/_piloto-tl1/':'https://fonufal.github.io/tl1/')+(form.action==='course'?'portal/acesso/#admin':form.action==='peer'?'portal/apresentacoes/live.html#peer-admin/'+form.classId+'/'+form.activityId:'portal/apresentacoes/live.html#submit/'+form.classId+'/'+form.activityId);
  return t.evaluate().setTitle('Arquivos | TL1').addMetaTag('viewport','width=device-width,initial-scale=1');
 }catch(_){return HtmlService.createHtmlOutput('<p>Serviço indisponível. Volte ao Portal TL1.</p>')}
}

function peerFileId_(link){
 const m=String(link||'').match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{1,160})\/view$/);
 if(m)return m[1];
 const n=String(link||'').match(/^https:\/\/docs\.google\.com\/(?:document|presentation|spreadsheets)\/d\/([A-Za-z0-9_-]{1,160})\/edit$/);
 return n?.[1]||null;
}
function peerAccessPlan_(c,token,cls,act){
 if(!c.classIds.includes(cls)||!validKey(act))throw Error('Invalid');
 const root=['portalV2Classes',cls,'presentationActivities',act],a=get_(c,token,root),s=get_(c,token,[...root,'peerState','current']);
 if(!a?.published||a.kind!=='delivery'||a.mode!=='individual'||a.locked!==true||s?.phase!=='prepared'||s.required!==a.peerReviewCount||Date.parse(a.deadline)>Date.now()||Date.parse(a.peerDeadline)<=Date.now())throw Error('State changed');
 const [assignments,submissions,reservations,claims,enrollment]=[
  list_(c,token,[...root,'peerAssignments']),list_(c,token,[...root,'submissions']),list_(c,token,[...root,'reservations']),list_(c,token,[...root,'claims']),list_(c,token,['portalV2Classes',cls,'eligibleEmails'])
 ];
 const roster=new Map(enrollment.filter(x=>x.active===true&&x.uid).map(x=>[x.uid,x.id.toLowerCase()]));
 const ownerByTopic=new Map(),readers=new Map(),submissionMap=new Map(submissions.map(x=>[x.id,x]));
 const expected=submissions.filter(x=>roster.has(x.submittedBy)&&reservations.some(r=>r.id===x.id&&r.owner===x.submittedBy&&r.status==='active')&&claims.some(r=>r.id===x.submittedBy&&r.topicId===x.id));
 if(assignments.length!==s.participants||assignments.length!==expected.length||assignments.length<=s.required)throw Error('Participants changed');
 for(const row of assignments){
  const sub=submissionMap.get(row.ownTopic);
  if(!roster.has(row.id)||!sub||sub.submittedBy!==row.id||ownerByTopic.has(row.ownTopic)||!expected.some(x=>x.id===row.ownTopic)||!Array.isArray(row.targets)||row.targets.length!==s.required||new Set(row.targets).size!==s.required||row.targets.includes(row.ownTopic))throw Error('Invalid allocation');
  if(c.pilot&&!c.testEmails.map(x=>x.toLowerCase()).includes(roster.get(row.id)))throw Error('Pilot isolation');
  const assignment=get_(c,token,['portalV2Offers',c.term,'emailAssignments',roster.get(row.id)]);
  if(assignment?.active!==true||assignment.classId!==cls)throw Error('Enrollment changed');
  ownerByTopic.set(row.ownTopic,row.id);readers.set(row.ownTopic,[]);
 }
 for(const row of assignments)for(const t of row.targets){if(!readers.has(t))throw Error('Invalid allocation');readers.get(t).push(roster.get(row.id))}
 if([...readers.values()].some(x=>x.length!==s.required))throw Error('Unbalanced allocation');
 return {root,a,s,items:[...ownerByTopic].map(([t,u])=>({topic:t,uid:u,owner:roster.get(u),link:submissionMap.get(t).link,reviewers:readers.get(t)}))};
}
function preparePeerAccess(token,cls,act,confirmExternal){
 try{
  const c=config_(),who=identify_(c,token),p=portal_(c,token);admin_(c,token,who);
  if(p.peerDeliveryEnabled!==true||p.presentationsEnabled!==true||confirmExternal!==true)throw Error('Closed');
  const lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('Busy');
  try{
   const plan=peerAccessPlan_(c,token,cls,act),used=new Set();
   // Preflight all links and permissions before changing anything.
   const pending=[];
   for(const item of plan.items){
    const link=String(item.link||''),id=peerFileId_(link);
    if(!/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z0-9-]+\/[^ ]*$/.test(link))throw Error('Invalid link');
    if(!id){
     if(/^https:\/\/(?:(?:drive|docs)\.google\.com|sigaa\.sig\.ufal\.br|sigaa\.ufal\.br)\//.test(link))throw Error('Use o endereço canônico do arquivo.');
     continue; // teacher confirmed accessibility; never fetch arbitrary external URLs.
    }
    if(used.has(id))throw Error('Arquivo repetido');used.add(id);
    const f=Drive.Files.get(id,{fields:'id,trashed,driveId,mimeType,parents,appProperties,capabilities(canShare),owners(emailAddress)'});
    if(f.trashed||f.driveId||f.mimeType==='application/vnd.google-apps.folder'||f.mimeType==='application/vnd.google-apps.shortcut'||f.capabilities?.canShare!==true||f.owners?.length!==1)throw Error('Arquivo sem autorização de compartilhamento');
    const owner=String(f.owners[0].emailAddress||'').toLowerCase(),teacher=c.ownerEmail.toLowerCase();
    if(owner!==teacher&&owner!==item.owner)throw Error('Proprietário não autorizado');
    if(owner===teacher&&(!f.parents?.includes(c.deliveryFolderId)||f.appProperties?.tl1SubmissionKey!==key_([c.term,cls,act,item.topic].join('\n'))||f.appProperties?.tl1Uploader!==key_(item.uid)))throw Error('Arquivo docente não pertence a esta entrega.');
    if(c.pilot&&owner!==teacher)throw Error('No piloto, use somente arquivos de teste do docente.');
    const authorizedMonitors=(c.reviewersByActivity?.[cls+'|'+act]||[]).map(x=>String(x).trim().toLowerCase());
    const allowed=[...new Set([item.owner,teacher,...item.reviewers,...authorizedMonitors])].filter(x=>x!==owner);
    const existing=perms_(id);
    if(existing.some(x=>x.deleted!==true&&(x.type!=='user'||!x.emailAddress||!(x.role==='owner'&&x.emailAddress.toLowerCase()===owner||x.role==='reader'&&allowed.includes(x.emailAddress.toLowerCase())||x.role==='writer'&&x.emailAddress.toLowerCase()===teacher&&owner!==teacher))))throw Error('Permissões preexistentes não autorizadas');
    pending.push({id,owner,teacher,allowed,existing});
   }
   for(const f of pending){
    for(const email of f.allowed)if(!f.existing.some(x=>x.type==='user'&&x.emailAddress?.toLowerCase()===email))Drive.Permissions.create({type:'user',role:'reader',emailAddress:email},f.id,{sendNotificationEmail:false});
    const after=perms_(f.id).map(x=>x.type==='user'&&x.role==='writer'&&x.emailAddress?.toLowerCase()===f.teacher&&f.owner!==f.teacher?{...x,role:'reader'}:x);
    if(!exactReaders(after,f.owner,f.allowed))throw Error('ACL não confirmada');
   }
   const check=peerAccessPlan_(c,token,cls,act);
   if(JSON.stringify(check.items.map(x=>({...x,reviewers:[...x.reviewers].sort()})).sort((x,y)=>x.topic.localeCompare(y.topic)))!==JSON.stringify(plan.items.map(x=>({...x,reviewers:[...x.reviewers].sort()})).sort((x,y)=>x.topic.localeCompare(y.topic))))throw Error('Distribution changed');
   const statePath=[...plan.root,'peerState','current'],tx=request_(base_(c)+':beginTransaction',token,{options:{readWrite:{}}},'post').transaction;
   let committed=false;
   try{
    const [now]=txRead_(c,token,tx,[statePath]);if(now?.phase!=='prepared'||now.required!==plan.s.required||now.participants!==plan.s.participants)throw Error('State changed');
    const write={update:{name:name_(c,statePath),fields:fieldsOut_({phase:'open',accessVerified:true})},updateMask:{fieldPaths:['phase','accessVerified']},updateTransforms:[{fieldPath:'openedAt',setToServerValue:'REQUEST_TIME'}]};
    const res=commit_(c,token,[write],tx);if(!res.commitTime)throw Error('No receipt');committed=true;
   }finally{if(!committed)try{request_(base_(c)+':rollback',token,{transaction:tx},'post')}catch(_){}}
   if(get_(c,token,statePath)?.phase!=='open')throw Error('No receipt');
   return {confirmed:true,message:'Avaliações abertas. Permissões do Drive verificadas; links externos confirmados pelo docente.'};
  }finally{lock.releaseLock()}
 }catch(_){return {confirmed:false,message:'Avaliações não abertas. Confira os arquivos, os vínculos e as permissões. Alguns acessos restritos podem ter sido concedidos; retome a mesma distribuição, sem criar outra.'}}
}
