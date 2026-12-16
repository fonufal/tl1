// Public link delivery uses a distinct Firebase identity, not Drive OAuth or IAM.
function publicDriveToken_(c,lockHeld=false){
 const lock=lockHeld?null:LockService.getScriptLock();
 if(lock&&!lock.tryLock(1000))throw Error('SERVICO_INDISPONIVEL');
 try{
  const props=PropertiesService.getScriptProperties(),secret='TL1_PUBLIC_DRIVE_FIREBASE_REFRESH_TOKEN';
  const refresh=props.getProperty(secret);
  const uid='tl1-public-drive-service-v1',email='tl1-public-drive-service-v1@example.invalid';
  if(!refresh)throw Error('SERVICO_INDISPONIVEL');
  const r=UrlFetchApp.fetch('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(c.apiKey),{method:'post',payload:{grant_type:'refresh_token',refresh_token:refresh},muteHttpExceptions:true,followRedirects:false});
  if(r.getResponseCode()!==200)throw Error('SERVICO_INDISPONIVEL');
  const d=JSON.parse(r.getContentText());
  if(d.user_id!==uid||typeof d.id_token!=='string')throw Error('SERVICO_INDISPONIVEL');
  const claims=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(d.id_token.split('.')[1])).getDataAsString());
  // This reserved Firebase identifier is not an email inbox. Trust the exact
  // signed Firebase UID and private machine claim, not mailbox verification.
  if(claims.sub!==uid||claims.aud!==c.projectId||claims.iss!=='https://securetoken.google.com/'+c.projectId||claims.firebase?.sign_in_provider!=='password'||claims.tl1_machine!==true||claims.email!==email||!(claims.exp>Date.now()/1000+60))throw Error('SERVICO_INDISPONIVEL');
  const next=d.refresh_token;
  if(next!==undefined&&next!==refresh){
   if(typeof next!=='string'||!/^\S{16,20000}$/.test(next)||props.getProperty(secret)!==refresh)throw Error('SERVICO_INDISPONIVEL');
   props.setProperty(secret,next);
  }
  return d.id_token;
 }finally{if(lock)lock.releaseLock()}
}
function publicDriveGate_(c,token,cls,act,topic){
 const who=identify_(c,token),p=portal_(c,token);
 if(p.publicDrivePdfEnabled!==true||p.presentationsEnabled!==true||!validKey(cls)||!validKey(act)||!validKey(topic))throw Error('SERVICO_INDISPONIVEL');
 student_(c,token,who,p,cls);
 const root=['portalV2Classes',cls,'presentationActivities',act],activity=get_(c,token,root),claim=get_(c,token,[...root,'claims',who.uid]),res=get_(c,token,[...root,'reservations',topic]);
 if(!activity?.published||activity.kind!=='delivery'||!['pdf','both'].includes(activity.format)||!Number.isFinite(Date.parse(activity.deadline))||claim?.topicId!==topic||res?.status!=='active')throw Error('ACESSO_NAO_CONFIRMADO');
 return {who,root,activity};
}
function publicDriveMessage_(e){
 const messages={LINK_INVALIDO:'Use o link de um PDF do Google Drive.',ACESSO_NAO_CONFIRMADO:'Não foi possível confirmar acesso sem autenticação. Confira o compartilhamento e a possibilidade de download.',PDF_INVALIDO:'O endereço não corresponde a um PDF válido.',ARQUIVO_ALTERADO:'O arquivo mudou. A versão registrada foi preservada; procure o docente.',PDF_EXCEDE_LIMITE_DE_CONFERENCIA:'O PDF excede 10 MiB. Reduza o tamanho antes de entregar.',PRAZO_ENCERRADO:'O prazo de entrega foi encerrado.',ENTREGA_EXISTENTE:'Já existe outra entrega registrada. Procure o docente.'};
 return {confirmed:false,message:messages[e?.message]||'Operação não confirmada. Confira a conexão e o histórico; se persistir, procure o docente.'};
}
function publicDriveReceipt_(link,expected=null,bytes=false){
 const r=drivePdfServerVerify_(link,expected,bytes);
 const meta=bytes?r.receipt:r;
 if(meta.size>10*1024*1024)throw Error('PDF_EXCEDE_LIMITE_DE_CONFERENCIA');
 return r;
}
function previewPublicDrive(token,cls,act,topic,link){
 try{
  const c=config_(),d=publicDriveGate_(c,token,cls,act,topic);
  if(Date.parse(d.activity.deadline)<=Date.now())throw Error('PRAZO_ENCERRADO');
  const r=publicDriveReceipt_(link);
  return {confirmed:true,sha256:r.sha256,link:r.link};
 }catch(e){return publicDriveMessage_(e)}
}
function registerPublicDrive(token,cls,act,topic,link,previewHash){
 try{
  const c=config_(),d=publicDriveGate_(c,token,cls,act,topic),path=[...d.root,'submissions',topic];
  const old=get_(c,token,path);
  const canonical=drivePdfLink_(link).link;
  if(old){
   if(old.destination==='drive-public'&&old.submittedBy===d.who.uid&&old.link===canonical&&old.sha256===previewHash)return {confirmed:true,sha256:old.sha256,submittedAt:old.submittedAt};
   throw Error('ENTREGA_EXISTENTE');
  }
  if(Date.parse(d.activity.deadline)<=Date.now())throw Error('PRAZO_ENCERRADO');
  const r=publicDriveReceipt_(canonical);
  if(r.sha256!==previewHash)throw Error('ARQUIVO_ALTERADO');
  const current=publicDriveGate_(c,token,cls,act,topic),service=publicDriveToken_(c);
  if(current.who.uid!==d.who.uid)throw Error('ACESSO_NAO_CONFIRMADO');
  const data={destination:'drive-public',format:'pdf',reference:'',submittedBy:d.who.uid,...r};
  try{commit_(c,service,[write_(c,path,data,'submittedAt',true)])}catch(_){}
  const saved=get_(c,token,path);
  if(saved?.destination!=='drive-public'||saved.submittedBy!==d.who.uid||saved.sha256!==r.sha256||saved.link!==r.link||!saved.submittedAt)throw Error('SERVICO_INDISPONIVEL');
  return {confirmed:true,sha256:saved.sha256,submittedAt:saved.submittedAt};
 }catch(e){return publicDriveMessage_(e)}
}
function publicPeerContext_(c,token,cls,act,topic,adminView=false){
 const who=identify_(c,token),p=portal_(c,token);
 if(p.publicDrivePdfEnabled!==true||p.presentationsEnabled!==true||!validKey(cls)||!validKey(act)||!validKey(topic)||!c.classIds.includes(cls))throw Error('ACESSO_NAO_CONFIRMADO');
 const root=['portalV2Classes',cls,'presentationActivities',act];
 if(!adminView){
  if(p.peerDeliveryEnabled!==true||p.peerPrivateViewerEnabled!==true)throw Error('ACESSO_NAO_CONFIRMADO');
  student_(c,token,who,p,cls);
  const a=get_(c,token,root),s=get_(c,token,[...root,'peerState','current']),assignment=get_(c,token,[...root,'peerAssignments',who.uid]);
  if(!a?.published||a.kind!=='delivery'||a.mode!=='individual'||!a.peerReviewCount||s?.phase!=='open'||s.accessVerified!==true||!Number.isFinite(Date.parse(a.peerDeadline))||Date.parse(a.peerDeadline)<=Date.now()||!Array.isArray(assignment?.targets)||!assignment.targets.includes(topic)||assignment.ownTopic===topic)throw Error('ACESSO_NAO_CONFIRMADO');
 }
 // For admin/monitor the existing Firestore read Rules enforce scoped authority.
 const sub=get_(c,token,[...root,'submissions',topic]);
 if(sub?.destination!=='drive-public'||sub.format!=='pdf'||(!adminView&&sub.submittedBy===who.uid))throw Error('ACESSO_NAO_CONFIRMADO');
 if(adminView){
  const admin=get_(c,token,['admins',who.uid]);
  if(admin?.active!==true){
   const role=get_(c,token,['portalV2Classes',cls,'roles',who.uid]),specific=get_(c,token,['portalV2Classes',cls,'presentationRoles',who.uid]);
   if(role?.active!==true||role.role!=='monitor'||!role.scopes?.includes('presentations')||specific?.active!==true||!specific.activityIds?.includes(act))throw Error('ACESSO_NAO_CONFIRMADO');
  }
 }
 return {who,root,sub};
}
function readPublicPeerPdf(token,cls,act,topic,adminView){
 try{
  const c=config_(),d=publicPeerContext_(c,token,cls,act,topic,adminView===true);
  const r=publicDriveReceipt_(d.sub.link,d.sub,true);
  const check=publicPeerContext_(c,token,cls,act,topic,adminView===true);
  if(check.sub.sha256!==d.sub.sha256||check.sub.link!==d.sub.link)throw Error('ARQUIVO_ALTERADO');
  return {confirmed:true,pdf:Utilities.base64Encode(r.bytes)};
 }catch(e){return publicDriveMessage_(e)}
}
function scorePublicPeer(token,cls,act,topic,grade,note){
 try{
  if(typeof grade!=='number'||!Number.isFinite(grade)||grade<0||grade>10||typeof note!=='string'||note.length>1500)throw Error('INVALID');
  const c=config_(),d=publicPeerContext_(c,token,cls,act,topic),path=[...d.root,'peerScores',d.who.uid,'items',topic],clean=note.trim();
  const old=get_(c,token,path);
  if(old){if(old.grade===grade&&old.note===clean)return {confirmed:true,message:'Avaliação já registrada.',grade:old.grade,note:old.note,submittedAt:old.submittedAt};throw Error('INVALID')}
  publicDriveReceipt_(d.sub.link,d.sub,true);
  const current=publicPeerContext_(c,token,cls,act,topic),service=publicDriveToken_(c);
  if(current.who.uid!==d.who.uid||current.sub.sha256!==d.sub.sha256)throw Error('ARQUIVO_ALTERADO');
  try{commit_(c,service,[write_(c,path,{grade,note:clean},'submittedAt',true)])}catch(_){}
  const saved=get_(c,token,path);
  if(saved?.grade!==grade||saved?.note!==clean||!saved.submittedAt)throw Error('SERVICO_INDISPONIVEL');
  return {confirmed:true,message:'Avaliação registrada no servidor.',grade:saved.grade,note:saved.note,submittedAt:saved.submittedAt};
 }catch(e){return publicDriveMessage_(e)}
}
function preparePublicPeerAccess_(c,token,cls,act,plan){
 // preparePeerAccess holds the same script lock across the certification batch.
 const service=publicDriveToken_(c,true);
 const sig=p=>key_(JSON.stringify({items:p.items,deadline:p.a.peerDeadline,revision:p.rosterRevision,generation:p.s.generation,prepared:p.s.preparedAt}));
 const signature=sig(plan);
 const props=PropertiesService.getScriptProperties(),jobKey='TL1_PUBLIC_PEER_'+key_([c.term,cls,act].join('|'));
 const prior=JSON.parse(props.getProperty(jobKey)||'null');
 const job=prior?.signature===signature&&prior.expires>Date.now()&&Number.isInteger(prior.cursor)&&prior.cursor>=0&&prior.cursor<=plan.items.length?prior:{signature,cursor:0,expires:Date.now()+15*60*1000};
 const seen=new Set();
 for(const item of plan.items){
  if(item.destination==='drive-public'){
   if(seen.has(item.fileId)||drivePdfLink_(item.link).id!==item.fileId)throw Error('LINK_INVALIDO');
   seen.add(item.fileId);
  }else if(item.destination!=='external'||item.format!=='link'||!/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z0-9-]+\/[^ ]*$/.test(item.link)||/^https:\/\/(drive\.google\.com|docs\.google\.com)\//.test(item.link))throw Error('INVALID');
 }
 try{
  const end=Math.min(job.cursor+6,plan.items.length);
  for(let i=job.cursor;i<end;i++){
   const item=plan.items[i];
   if(item.destination==='drive-public')publicDriveReceipt_(item.link,item);
   job.cursor=i+1;
  }
  if(job.cursor<plan.items.length){props.setProperty(jobKey,JSON.stringify(job));return {confirmed:false,more:true,message:job.cursor+' / '+plan.items.length+' trabalhos conferidos.'}}
  if(Date.now()>=job.expires||sig(peerAccessPlan_(c,token,cls,act))!==signature)throw Error('INVALID');
  const receipt=write_(c,[...plan.root,'peerAccessReceipts','current'],{generation:plan.s.generation,rosterRevision:plan.rosterRevision,signature,kind:'open',deliveryMode:'public-drive-verified'},'verifiedAt');
  receipt.update.fields.deadline={timestampValue:plan.a.peerDeadline};
  receipt.update.fields.preparedAt={timestampValue:plan.s.preparedAt};
  if(!commit_(c,service,[receipt]).commitTime)throw Error('SERVICO_INDISPONIVEL');
  props.deleteProperty(jobKey);
  return {confirmed:true,receiptOnly:true,message:'PDFs conferidos. Volte ao painel e abra as avaliações.'};
 }catch(e){props.deleteProperty(jobKey);throw e}
}
