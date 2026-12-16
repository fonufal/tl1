// Apps Script separate from attendance and Calendar. Firestore calls use the user's ID token,
// not the script owner's IAM. Drive operations execute as the authorized institutional owner.
// Private, explicit allowlist: two legacy test students or three authorized students.
function pilotStudents_(c){
 const email=x=>typeof x==='string'?x.trim().toLowerCase():'';
 const valid=x=>x.length<=254&&/^[^@/\s]+@[^@/\s]+\.[^@/\s]+$/.test(x);
 const owner=email(c.ownerEmail),students=Array.isArray(c.testEmails)?c.testEmails.map(email):[];
 if(!valid(owner)||students.length<2||students.length>3||new Set(students).size!==students.length||students.some(x=>!valid(x)||x===owner))throw Error('Piloto sem isolamento.');
 if(!/^piloto-\d{8}$/.test(c.term)||!Array.isArray(c.classIds)||c.classIds.length!==2||new Set(c.classIds).size!==2||c.classIds.some(x=>typeof x!=='string'||!x.startsWith(c.term+'-')||!/^piloto-[a-z0-9-]+$/.test(x)))throw Error('Piloto sem isolamento.');
 c.ownerEmail=owner;c.testEmails=students;
}
function config_(cleanupOnly=false){
 const c=JSON.parse(PropertiesService.getScriptProperties().getProperty('TL1_FILES_CONFIG')||'{}');
 // The owner-only cleanup trigger may run after disabling user-facing operations.
 if((cleanupOnly?typeof c.enabled!=='boolean':c.enabled!==true)||!c.projectId||!c.apiKey||!c.ownerEmail||!validKey(c.deliveryFolderId)||!validKey(c.courseFolderId)||typeof c.pilot!=='boolean'||!c.term||!Array.isArray(c.classIds)||!c.classIds.length||c.classIds.length>2)throw Error('Closed');
 if(c.pilot)pilotStudents_(c);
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
  const r=Drive.Permissions.list(id,{fields:'nextPageToken,permissions(id,type,role,emailAddress,deleted,expirationTime)',pageSize:100,...(pageToken?{pageToken}:{})});
  rows.push(...(r.permissions||[]));pageToken=r.nextPageToken;if(rows.length>1000)throw Error('Too many permissions');
 }while(pageToken);return rows;
}
function verifyFolder_(id,c){
 const f=Drive.Files.get(id,{fields:'id,mimeType,trashed,driveId'});
 if(f.trashed||f.driveId||f.mimeType!=='application/vnd.google-apps.folder'||!exactReaders(perms_(id),c.ownerEmail,[]))throw Error('Pasta precisa ser privada do docente.');
}
function pdfMeta_(id,folder){
 const f=Drive.Files.get(id,{fields:'id,mimeType,trashed,parents,size,driveId,appProperties,isAppAuthorized'});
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
 if(p.publicDrivePdfEnabled===true||p.presentationsEnabled!==true||p.directPdfEnabled!==true||!validKey(cls)||!validKey(act)||!validKey(topic))throw Error('Closed');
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
  const owner=aclToken_(c),digest=hash_(bytes),key=key_([c.term,cls,act,topic].join('\n')),lock=LockService.getScriptLock();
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
   currentMonitors_(c,owner,cls,act); // validate configuration, grant monitors only via managed reconciliation after receipt.
   const journal=aclRecord_(c,owner,f.id,{kind:'delivery',cls,act,topic,uid:who.uid,author:who.email});
   const allowed=[who.email].filter(x=>x!==c.ownerEmail.toLowerCase());
   const before=perms_(f.id);
   if(!before.every(x=>x.deleted===true||x.type==='user'&&(x.role==='owner'&&x.emailAddress?.toLowerCase()===c.ownerEmail.toLowerCase()||x.role==='reader'&&allowed.includes(x.emailAddress?.toLowerCase()))))throw Error('Permissões inesperadas.');
   for(const email of allowed)if(!before.some(x=>x.type==='user'&&x.role==='reader'&&x.emailAddress?.toLowerCase()===email))Drive.Permissions.create({type:'user',role:'reader',emailAddress:email},f.id,{sendNotificationEmail:false});
   if(!exactReaders(perms_(f.id),c.ownerEmail,allowed))throw Error('Permissões não confirmadas.');
   const data={destination:'drive',format:'pdf',link:'https://drive.google.com/file/d/'+f.id+'/view',reference:'',submittedBy:who.uid};
   // request.time is enforced by existing Firestore Rules, including deadline and claimant.
   try{commit_(c,token,[write_(c,path,data,'submittedAt',true)])}catch(_){/* read back below; never fabricate receipt */}
   const saved=get_(c,token,path);
   if(!saved||saved.link!==data.link||saved.submittedBy!==who.uid)throw Error('Entrega não confirmada. O arquivo privado foi preservado para retomada ou conferência.');
   try{const plan=aclDesired_(c,owner,journal,portal_(c,token));aclReconcile_(c,owner,journal,plan.desired,plan.base)}catch(_){try{journal.lastStatus='attention';aclPersist_(c,owner,journal)}catch(_2){}}
   return {confirmed:true,existing:false};
  }finally{lock.releaseLock()}
 }catch(e){return {confirmed:false,message:'Não foi possível confirmar a entrega. Confira o prazo, o arquivo e o histórico; se persistir, procure o docente.'}}
}

// Only the authorized Drive owner can receive the scoped Picker token, and only
// while confirming an existing course draft. No selection publishes or shares a file.
function coursePickerDraft_(token,raw){
 const c=config_(),who=identify_(c,token),p=portal_(c,token);admin_(c,token,who);
 if(p.courseLessonsEnabled!==true||p.courseVerifyEnabled!==true||c.coursePickerEnabled!==true||typeof raw!=='string'||raw.length>2000)throw Error('Closed');
 const v=JSON.parse(raw);
 if(v.term!==c.term||!validKey(v.lessonId)||!validKey(v.scope)||(v.scope!=='TODAS'&&!c.classIds.includes(v.scope))||!Number.isInteger(v.revision)||v.revision<1)throw Error('Invalid');
 const d=get_(c,token,['portalV2CourseOffers',c.term,'drafts',v.scope+':'+v.lessonId]);
 if(!d||d.revision!==v.revision||d.term!==c.term||d.scope!==v.scope||d.lessonId!==v.lessonId||!validKey(d.pdfId))throw Error('Draft changed');
 return {c,id:d.pdfId};
}
function getCoursePicker(token,raw){
 try{
  const {c,id}=coursePickerDraft_(token,raw);
  if(!/^\d{6,20}$/.test(String(c.pickerProjectNumber||''))||!/^AIza[A-Za-z0-9_-]{30,50}$/.test(c.pickerDeveloperKey||''))throw Error('Missing settings');
  verifyFolder_(c.courseFolderId,c);
  return {projectNumber:String(c.pickerProjectNumber),developerKey:c.pickerDeveloperKey,fileId:id,token:ScriptApp.getOAuthToken()};
 }catch(_){return null}
}
function confirmCoursePicker(token,raw,id){
 try{
  const d=coursePickerDraft_(token,raw);
  if(id!==d.id)return false;
  verifyFolder_(d.c.courseFolderId,d.c);
  const m=pdfMeta_(id,d.c.courseFolderId);
  return m.isAppAuthorized===true&&exactReaders(perms_(id),d.c.ownerEmail,[]);
 }catch(_){return false}
}

function publishCourse(token,raw){
 let stage='autorização';
 try{
  const c=config_(),who=identify_(c,token),p=portal_(c,token);admin_(c,token,who);
  if(p.courseLessonsEnabled!==true||p.courseVerifyEnabled!==true||typeof raw!=='string'||raw.length>2000)throw Error('Closed');
  stage='seleção de turmas';const v=JSON.parse(raw),ids=[...new Set(v.targetIds||[])];
  if(v.term!==c.term||!validKey(v.lessonId)||!validKey(v.scope)||!Number.isInteger(v.revision)||v.revision<1||!ids.length||ids.length>2||ids.some(id=>!c.classIds.includes(id))||v.scope!=='TODAS'&&(ids.length!==1||ids[0]!==v.scope))throw Error('Invalid');
  const owner=aclToken_(c),lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('Busy');
  try{
   stage='rascunho e horário';const draftPath=['portalV2CourseOffers',c.term,'drafts',v.scope+':'+v.lessonId],draft=get_(c,token,draftPath);
   if(!draft||draft.revision!==v.revision||draft.term!==c.term||draft.scope!==v.scope||draft.lessonId!==v.lessonId)throw Error('Draft changed');
   const availableAt=publicationTime(draft);
   if(Date.parse(availableAt)>Date.now()||!draft.pdfId||draft.state!=='ministrada')throw Error('Invalid');
   const dest=ids.map(id=>['portalV2Classes',id,'courseLessons',v.lessonId]),prior=dest.map(path=>get_(c,token,path));
   const indices=ids.map((_,i)=>i).filter(i=>!(v.scope==='TODAS'&&prior[i]?.sourceScope===ids[i]));
   if(!indices.length)return {confirmed:true,published:0,preserved:ids.length};
   stage='pasta e PDF';verifyFolder_(c.courseFolderId,c);pdfMeta_(draft.pdfId,c.courseFolderId);
   stage='lista de leitores';const readers=new Set(),classRevisions=[];
   for(const i of indices){
    const cls=get_(c,token,['portalV2Classes',ids[i]]);
    if(cls?.term!==c.term||(cls.status??'active')!=='active')throw Error('Denied');
    classRevisions.push({id:ids[i],revision:cls.rosterRevision??0});
    for(const row of list_(c,token,['portalV2Classes',ids[i],'eligibleEmails']))if(row.active===true){
     if(!row.id.includes('@'))throw Error('Invalid roster');const email=row.id.toLowerCase();if(readers.has(email))throw Error('Conflicting roster');readers.add(email);
    }
   }
   if(!readers.size||c.pilot&&[...readers].some(x=>!c.testEmails.map(s=>s.toLowerCase()).includes(x)))throw Error('Invalid roster');
   readers.delete(c.ownerEmail.toLowerCase());
   stage='diário privado';const binding={kind:'slides',lessonId:v.lessonId,classes:indices.map(i=>ids[i]).sort()};
   const journal=aclRecord_(c,owner,draft.pdfId,binding);journal.publicationVerifiedAt='';journal.intentUntil=new Date(Date.now()+600000).toISOString();aclPersist_(c,owner,journal);
   const desired=[...readers].sort().map(e=>aclLease_(e,'slides',aclWeek_(Date.now())));
   stage='vínculos vigentes';const activeReaders=aclCourseReaders_(c,owner,binding.classes);
   if(aclStable_(activeReaders)!==aclStable_([...readers].sort()))throw Error('Vínculo alterado');
   stage='permissões do Drive';const result=aclReconcile_(c,owner,journal,desired,[c.ownerEmail.toLowerCase()],{maxChanges:20});
   if(!result.done)return {confirmed:false,more:true,message:'Preparando permissões dos slides. Retomando o mesmo arquivo…'};
   if(!exactReaders(perms_(draft.pdfId),c.ownerEmail,[...readers]))throw Error('ACL incompleta');
   // Certify this exact draft/roster. Only the authenticated teacher SDK publishes.
   stage='recibo de conferência';
   const finalDraft=get_(c,token,draftPath);
   if(finalDraft?.revision!==v.revision||finalDraft.pdfId!==draft.pdfId||classRevisions.some(x=>(get_(c,token,['portalV2Classes',x.id])?.rosterRevision??0)!==x.revision))throw Error('State changed');
   if(aclStable_(aclCourseReaders_(c,owner,binding.classes))!==aclStable_([...readers].sort())||!exactReaders(perms_(draft.pdfId),c.ownerEmail,[...readers]))throw Error('ACL changed');
   journal.publication={lessonId:v.lessonId,scope:v.scope,draftRevision:v.revision,rosterRevisions:Object.fromEntries(classRevisions.map(x=>[x.id,x.revision]))};journal.publicationVerifiedAt=new Date().toISOString();aclPersist_(c,owner,journal);
   const check=get_(c,owner,aclPath_(c,draft.pdfId));
   if(!check||check.publication?.draftRevision!==v.revision||check.publication?.scope!==v.scope||Date.parse(check.publicationVerifiedAt)!==Date.parse(journal.publicationVerifiedAt))throw Error('No receipt');
   return {confirmed:true,receiptOnly:true,message:'Permissões conferidas. Volte ao Portal TL1, reabra o rascunho e finalize a publicação com o recibo verificado.'};
  }finally{lock.releaseLock()}
 }catch(_){return {confirmed:false,message:'Conferência não concluída na etapa: '+stage+'. Confira a configuração e o rascunho antes de repetir.'}}
}
function doGet(){return HtmlService.createHtmlOutput('<p>Volte ao Portal TL1.</p>')}
function doPost(e){
 try{const c=config_(),form=e?.parameter||{},who=identify_(c,form.token),p=portal_(c,form.token);
  if(form.action==='course'){admin_(c,form.token,who);if(p.courseVerifyEnabled!==true)throw Error('Closed')}
  else if(form.action==='public-delivery')publicDriveGate_(c,form.token,form.classId,form.activityId,form.topicId);
   else if(form.action==='public-peer-view'||form.action==='public-admin-view')publicPeerContext_(c,form.token,form.classId,form.activityId,form.topicId,form.action==='public-admin-view');
   else if(form.action==='delivery')deliveryContext_(c,form.token,who,p,form.classId,form.activityId,form.topicId);
  else if(form.action==='peer-view'){peerPdfContext_(c,form.token,who,p,form.classId,form.activityId,form.topicId)}
  else if(form.action==='peer'||form.action==='peer-reset'){admin_(c,form.token,who);if(p.peerDeliveryEnabled!==true)throw Error('Closed');if(form.action==='peer'){if(p.peerPrivateViewerEnabled!==true)throw Error('Closed');peerAccessPlan_(c,form.token,form.classId,form.activityId)}}
  else throw Error('Invalid');
  const t=HtmlService.createTemplateFromFile('Files');t.action=form.action;t.token=form.token;t.classId=form.classId||'';t.activityId=form.activityId||'';t.topicId=form.topicId||'';t.payload=form.payload||'';
  t.portal=(c.pilot?'https://fonufal.github.io/tl1/_piloto-tl1/':'https://fonufal.github.io/tl1/')+(form.action==='course'?'portal/acesso/#admin':['peer','peer-reset'].includes(form.action)?'portal/apresentacoes/live.html#peer-admin/'+form.classId+'/'+form.activityId:form.action==='public-admin-view'?'portal/apresentacoes/live.html#grading/'+form.classId+'/'+form.activityId:['peer-view','public-peer-view'].includes(form.action)?'portal/apresentacoes/live.html#peer/'+form.classId+'/'+form.activityId:'portal/apresentacoes/live.html#submit/'+form.classId+'/'+form.activityId);
  return t.evaluate().setTitle('Arquivos | TL1').addMetaTag('viewport','width=device-width,initial-scale=1');
 }catch(_){return HtmlService.createHtmlOutput('<p>Serviço indisponível. Volte ao Portal TL1.</p>')}
}

function peerFileId_(link){
 const m=String(link||'').match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{1,160})\/view$/);
 if(m)return m[1];
 const n=String(link||'').match(/^https:\/\/docs\.google\.com\/(?:document|presentation|spreadsheets)\/d\/([A-Za-z0-9_-]{1,160})\/edit$/);
 return n?.[1]||null;
}
// A reviewer never receives Drive permissions. Serve only a managed, unchanged PDF
// from this delivery, after authenticating and authorizing the current request.
function peerManagedPdf_(c,cls,act,topic,uid,id){
 const f=Drive.Files.get(id,{fields:'id,trashed,driveId,mimeType,parents,size,appProperties,owners(emailAddress)'});
 if(f.trashed||f.driveId||f.mimeType!=='application/pdf'||f.owners?.length!==1||String(f.owners[0].emailAddress||'').toLowerCase()!==c.ownerEmail.toLowerCase()||!f.parents?.includes(c.deliveryFolderId)||f.appProperties?.tl1SubmissionKey!==key_([c.term,cls,act,topic].join('\n'))||f.appProperties?.tl1Uploader!==key_(uid)||!/^[a-f0-9]{64}$/.test(f.appProperties?.tl1Hash||'')||!Number.isFinite(Number(f.size))||Number(f.size)<12||Number(f.size)>10*1024*1024)throw Error('PDF não corresponde à entrega privada. Envie o PDF pelo Portal TL1.');
 return f;
}
function peerPdfContext_(c,token,who,p,cls,act,topic){
 if(p.peerDeliveryEnabled!==true||p.presentationsEnabled!==true||p.peerPrivateViewerEnabled!==true||!validKey(cls)||!validKey(act)||!validKey(topic))throw Error('Closed');
 student_(c,token,who,p,cls);
 const root=['portalV2Classes',cls,'presentationActivities',act],a=get_(c,token,root),s=get_(c,token,[...root,'peerState','current']),assignment=get_(c,token,[...root,'peerAssignments',who.uid]);
 if(a?.published!==true||a.kind!=='delivery'||a.mode!=='individual'||!a.peerReviewCount||s?.phase!=='open'||s.accessVerified!==true||!Number.isFinite(Date.parse(a.peerDeadline))||Date.parse(a.peerDeadline)<=Date.now()||!Array.isArray(assignment?.targets)||!assignment.targets.includes(topic)||assignment.ownTopic===topic)throw Error('Denied');
 // Read the submission with the student's ID token (Rules enforce the assignment).
 const sub=get_(c,token,[...root,'submissions',topic]),id=peerFileId_(sub?.link);
 if(sub?.destination!=='drive'||sub.format!=='pdf'||!id||!validKey(sub.submittedBy)||sub.submittedBy===who.uid)throw Error('Denied');
 const owner=aclToken_(c),receipt=get_(c,owner,[...root,'peerAccessReceipts','current']),row=get_(c,owner,aclPath_(c,id)),b=row?.binding;
 if(receipt?.kind!=='open'||receipt.deliveryMode!=='private-viewer'||receipt.generation!==s.generation||receipt.deadline!==a.peerDeadline||!row||row.fileId!==id||row.term!==c.term||b?.kind!=='delivery'||b.cls!==cls||b.act!==act||b.topic!==topic||b.uid!==sub.submittedBy||!currentMember_(c,owner,cls,b.author,b.uid))throw Error('Denied');
 const f=peerManagedPdf_(c,cls,act,topic,sub.submittedBy,id),allowed=[b.author].filter(e=>e!==c.ownerEmail.toLowerCase());
 if(!exactReaders(perms_(id),c.ownerEmail,allowed))throw Error('ACL não privada');
 return {id,hash:f.appProperties.tl1Hash};
}
function readPeerPdf(token,cls,act,topic){
 try{
  const c=config_(),who=identify_(c,token),d=peerPdfContext_(c,token,who,portal_(c,token),cls,act,topic);
  const response=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(d.id)+'?alt=media',{headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true,followRedirects:false});
  if(response.getResponseCode()!==200)throw Error('File unavailable');
  const bytes=response.getBlob().getBytes();
  if(!pdfSignature(bytes)||hash_(bytes)!==d.hash)throw Error('File changed');
  // Revalidate authorization, deadline, ACL and file binding immediately before returning bytes.
  const check=peerPdfContext_(c,token,identify_(c,token),portal_(c,token),cls,act,topic);
  if(check.id!==d.id||check.hash!==d.hash)throw Error('File changed');
  return {confirmed:true,pdf:Utilities.base64Encode(bytes)};
 }catch(_){return {confirmed:false,message:'Não foi possível abrir este trabalho. Confira sua sessão, o prazo e a disponibilidade do arquivo no portal.'}}
}

function peerAccessPlan_(c,token,cls,act){
 if(!c.classIds.includes(cls)||!validKey(act))throw Error('Invalid');
 const initialClass=get_(c,token,['portalV2Classes',cls]);
 const root=['portalV2Classes',cls,'presentationActivities',act],a=get_(c,token,root),s=get_(c,token,[...root,'peerState','current']);
 if(!a?.published||a.kind!=='delivery'||a.mode!=='individual'||a.locked!==true||s?.phase!=='prepared'||s.required!==a.peerReviewCount||Date.parse(a.deadline)>Date.now()||Date.parse(a.peerDeadline)<=Date.now())throw Error('State changed');
 const [assignments,submissions,reservations,claims,enrollment]=[
  list_(c,token,[...root,'peerAssignments']),list_(c,token,[...root,'submissions']),list_(c,token,[...root,'reservations']),list_(c,token,[...root,'claims']),list_(c,token,['portalV2Classes',cls,'eligibleEmails'])
 ];
 const roster=new Map(enrollment.filter(x=>x.active===true&&x.uid).map(x=>[x.uid,x.id.toLowerCase()]));
 const reopened=!!s.openedAt,previousMembers=reopened?new Map(list_(c,token,['portalV2Classes',cls,'members']).map(x=>[x.id,x.email])):new Map();
 const index=new Map(list_(c,token,['portalV2Offers',c.term,'emailAssignments']).map(x=>[x.id,x]));
 const ownerByTopic=new Map(),readers=new Map(),submissionMap=new Map(submissions.map(x=>[x.id,x]));
 const expected=submissions.filter(x=>roster.has(x.submittedBy)&&reservations.some(r=>r.id===x.id&&r.owner===x.submittedBy&&r.status==='active')&&claims.some(r=>r.id===x.submittedBy&&r.topicId===x.id));
 if(assignments.length!==s.participants||(!reopened&&assignments.length!==expected.length)||assignments.length<=s.required)throw Error('Participants changed');
 for(const row of assignments){
  const sub=submissionMap.get(row.ownTopic);
  if((!roster.has(row.id)&&!(reopened&&previousMembers.has(row.id)))||!sub||sub.submittedBy!==row.id||ownerByTopic.has(row.ownTopic)||(!reopened&&!expected.some(x=>x.id===row.ownTopic))||!Array.isArray(row.targets)||row.targets.length!==s.required||new Set(row.targets).size!==s.required||row.targets.includes(row.ownTopic))throw Error('Invalid allocation');
  if(c.pilot&&!c.testEmails.map(x=>x.toLowerCase()).includes(roster.get(row.id)||previousMembers.get(row.id)))throw Error('Pilot isolation');
  const assignment=index.get(roster.get(row.id));
  if(roster.has(row.id)&&(assignment?.active!==true||assignment.classId!==cls))throw Error('Enrollment changed');
  ownerByTopic.set(row.ownTopic,row.id);readers.set(row.ownTopic,[]);
 }
 for(const row of assignments)for(const t of row.targets){if(!readers.has(t))throw Error('Invalid allocation');if(roster.has(row.id))readers.get(t).push({email:roster.get(row.id),uid:row.id})}
 if(!reopened&&[...readers.values()].some(x=>x.length!==s.required))throw Error('Unbalanced allocation');
 const rosterRevision=get_(c,token,['portalV2Classes',cls])?.rosterRevision??0;
 if(rosterRevision!==(initialClass?.rosterRevision??0))throw Error('Roster changed');
 return {root,a,s,rosterRevision,items:[...ownerByTopic].map(([t,u])=>({topic:t,uid:u,owner:roster.get(u)||previousMembers.get(u),activeAuthor:roster.has(u),link:submissionMap.get(t).link,destination:submissionMap.get(t).destination,format:submissionMap.get(t).format,fileId:submissionMap.get(t).fileId||'',sha256:submissionMap.get(t).sha256||'',reviewers:(roster.has(u)?readers.get(t):[]).sort((a,b)=>a.uid.localeCompare(b.uid))})).sort((a,b)=>a.topic.localeCompare(b.topic))};
}
function preparePeerAccess(token,cls,act,confirmExternal){
 try{
  const c=config_(),who=identify_(c,token),p=portal_(c,token);admin_(c,token,who);
  if(p.peerDeliveryEnabled!==true||p.presentationsEnabled!==true||p.peerPrivateViewerEnabled!==true||confirmExternal!==true)throw Error('Closed');
  const initial=peerAccessPlan_(c,token,cls,act);
  if(initial.items.some(i=>i.destination==='drive-public')){
   if(initial.items.some(i=>i.destination==='drive'))throw Error('Mixed legacy activity requires teacher review');
   const lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('Busy');
   try{return preparePublicPeerAccess_(c,token,cls,act,initial)}finally{lock.releaseLock()}
  }
  const owner=aclToken_(c),lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('Busy');
  try{
   const plan=peerAccessPlan_(c,token,cls,act);
   const signature=key_(JSON.stringify({items:plan.items,deadline:plan.a.peerDeadline,revision:plan.rosterRevision,generation:plan.s.generation,prepared:plan.s.preparedAt,deliveryMode:'private-viewer'}));
   const jobPath=aclJobPath_(c,'peer|'+cls+'|'+act),prior=get_(c,owner,jobPath);
   // Reprocess a changed plan from the beginning, without altering assignments or scores.
   const job=prior?.signature===signature&&Date.parse(prior.intentUntil)>Date.now()?prior:{signature,cursor:0,verifiedCursor:0,status:'running',cls,act};
   job.intentUntil=new Date(Date.now()+3600000).toISOString();job.status='running';aclSave_(c,owner,jobPath,job);
   const seen=new Set();
   for(const item of plan.items){const id=peerFileId_(item.link);
    if(!/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z0-9-]+\/[^ ]*$/.test(item.link)||!id&&/^https:\/\/(?:(?:drive|docs)\.google\.com|sigaa\.sig\.ufal\.br|sigaa\.ufal\.br)\//.test(item.link)||id&&seen.has(id))throw Error('Link inválido ou repetido');
    if(id&&(item.destination!=='drive'||item.format!=='pdf')||!id&&(item.destination!=='external'||item.format!=='link'))throw Error('Formato incompatível com visualização privada');
    if(id)seen.add(id);
   }
   const end=Math.min(job.cursor+4,plan.items.length);
   for(let i=job.cursor;i<end;i++){
    const item=plan.items[i],id=peerFileId_(item.link);
    if(id){
     const teacher=c.ownerEmail.toLowerCase();
     peerManagedPdf_(c,cls,act,item.topic,item.uid,id);
     const row=aclRecord_(c,owner,id,{kind:'delivery',cls,act,topic:item.topic,uid:item.uid,author:item.owner});
     // Retire any prior managed reader leases without granting peers or monitors direct access.
     row.peerReaders=[];row.intentUntil='';aclPersist_(c,owner,row);
     if(!item.reviewers.every(x=>currentMember_(c,owner,cls,x.email,x.uid))||(item.activeAuthor&&!currentMember_(c,owner,cls,item.owner,item.uid)))throw Error('Vínculo mudou');
     const result=aclReconcile_(c,owner,row,[],[teacher,item.owner],{maxChanges:20,allowAdd:false});
     if(!result.done){aclSave_(c,owner,jobPath,job);return {confirmed:false,more:true,message:'Revogando acessos anteriores. Retomando o mesmo arquivo…'}}
     if(!exactReaders(perms_(id),teacher,[item.owner].filter(e=>e!==teacher)))throw Error('ACL não privada');
    }
    job.cursor=i+1;aclSave_(c,owner,jobPath,job);
   }
   if(job.cursor<plan.items.length)return {confirmed:false,more:true,message:job.cursor+' / '+plan.items.length+' trabalhos preparados.'};
   const verifyStart=job.verifiedCursor||0,verifyEnd=Math.min(verifyStart+4,plan.items.length);
   for(let i=verifyStart;i<verifyEnd;i++){
    const item=plan.items[i],id=peerFileId_(item.link);if(id){
     const row=get_(c,owner,aclPath_(c,id)),teacher=c.ownerEmail.toLowerCase();
     peerManagedPdf_(c,cls,act,item.topic,item.uid,id);
     if(!row||Object.values(row.grants||{}).some(g=>['managed','intent'].includes(g.state))||!exactReaders(perms_(id),teacher,[item.owner].filter(e=>e!==teacher)))throw Error('ACL não privada');
    }
    job.verifiedCursor=i+1;aclSave_(c,owner,jobPath,job);
   }
   if(job.verifiedCursor<plan.items.length)return {confirmed:false,more:true,message:job.verifiedCursor+' / '+plan.items.length+' trabalhos com acesso reconfirmado.'};
   const check=peerAccessPlan_(c,token,cls,act);
   if(key_(JSON.stringify({items:check.items,deadline:check.a.peerDeadline,revision:check.rosterRevision,generation:check.s.generation,prepared:check.s.preparedAt,deliveryMode:'private-viewer'}))!==signature)throw Error('Distribution changed');
   const receiptPath=[...plan.root,'peerAccessReceipts','current'];
   const receipt=write_(c,receiptPath,{generation:plan.s.generation,rosterRevision:plan.rosterRevision,signature,kind:'open',deliveryMode:'private-viewer'},'verifiedAt');
   receipt.update.fields.deadline={timestampValue:plan.a.peerDeadline};
   receipt.update.fields.preparedAt={timestampValue:plan.s.preparedAt};
   if(!commit_(c,owner,[receipt]).commitTime)throw Error('No receipt');
   // Only the signed-in professor's browser SDK may finalize the state transition.
   return {confirmed:true,receiptOnly:true,message:'PDFs conferidos. Volte ao painel e clique em Abrir avaliações (recibo verificado).'};

  }finally{lock.releaseLock()}
 }catch(_){return {confirmed:false,message:'Avaliações não abertas. Confira vínculos, arquivos e permissões. A distribuição e o diário de concessões foram preservados.'}}
}

function resetPeerAccess(token,cls,act){
 try{
  const c=config_(),who=identify_(c,token),p=portal_(c,token);admin_(c,token,who);
  if(p.peerDeliveryEnabled!==true||!c.classIds.includes(cls)||!validKey(act))throw Error('Closed');
  const resetRoot=['portalV2Classes',cls,'presentationActivities',act];
  const resetSubmissions=list_(c,token,[...resetRoot,'submissions']);
  if(resetSubmissions.some(x=>x.destination==='drive-public')&&!resetSubmissions.some(x=>x.destination==='drive')){
   const s=get_(c,token,[...resetRoot,'peerState','current']);
   if(s?.phase!=='resetting'||s.openedAt)throw Error('State changed');
   const receipt=write_(c,[...resetRoot,'peerAccessReceipts','current'],{kind:'reset',generation:s.generation},'verifiedAt');
   receipt.update.fields.preparedAt={timestampValue:s.preparedAt};
   receipt.update.fields.resetAt={timestampValue:s.resetAt};
   if(!commit_(c,publicDriveToken_(c),[receipt]).commitTime)throw Error('No receipt');
   return {confirmed:true,receiptOnly:true,message:'Distribuição conferida. Volte ao painel e finalize a recomposição.'};
  }
  const owner=aclToken_(c),lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('Busy');
  try{
   const root=['portalV2Classes',cls,'presentationActivities',act],statePath=[...root,'peerState','current'],s=get_(c,token,statePath);
   if(s?.phase!=='resetting'||s.openedAt)throw Error('State changed');
   const jobPath=aclJobPath_(c,'peer|'+cls+'|'+act),job=get_(c,owner,jobPath)||{cls,act};
   job.status='resetting';aclSave_(c,owner,jobPath,job);
   const files=list_(c,owner,['portalV2Offers',c.term,'fileAcl']).filter(x=>x.binding?.kind==='delivery'&&x.binding.cls===cls&&x.binding.act===act);
   const pending=files.filter(x=>Object.values(x.grants||{}).some(g=>g.kind==='peer'&&['intent','managed'].includes(g.state)));
   for(const row of pending.slice(0,4)){
    const plan=aclDesired_(c,owner,row,p),r=aclReconcile_(c,owner,row,plan.desired.filter(x=>x.kind!=='peer'),plan.base,{allowAdd:false,maxChanges:20});
    if(!r.done)return {confirmed:false,more:true,message:'Revogando acessos anteriores…'};
   }
   if(pending.length>4)return {confirmed:false,more:true,message:'Revogando acessos anteriores…'};
   const check=list_(c,owner,['portalV2Offers',c.term,'fileAcl']).filter(x=>x.binding?.kind==='delivery'&&x.binding.cls===cls&&x.binding.act===act);
   if(check.some(x=>Object.values(x.grants||{}).some(g=>g.kind==='peer'&&['intent','managed'].includes(g.state))))throw Error('ACL still pending');
   const receipt=write_(c,[...root,'peerAccessReceipts','current'],{kind:'reset',generation:s.generation},'verifiedAt');
   receipt.update.fields.preparedAt={timestampValue:s.preparedAt};
   receipt.update.fields.resetAt={timestampValue:s.resetAt};
   if(!commit_(c,owner,[receipt]).commitTime)throw Error('No receipt');
   return {confirmed:true,receiptOnly:true,message:'Limpeza conferida. Volte ao painel e clique em Finalizar recomposição (recibo verificado).'};

  }finally{lock.releaseLock()}
 }catch(_){return {confirmed:false,message:'Recomposição não confirmada. Nenhum trabalho ou avaliação foi apagado; retome a limpeza.'}}
}
