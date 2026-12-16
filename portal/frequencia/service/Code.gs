// Separate Apps Script deployment; never use the Calendar deployment's OAuth grant.
// Private, explicit allowlist: two legacy test students or three authorized students.
function pilotStudents_(c){
 const email=x=>typeof x==='string'?x.trim().toLowerCase():'';
 const valid=x=>x.length<=254&&/^[^@/\s]+@[^@/\s]+\.[^@/\s]+$/.test(x);
 const owner=email(c.ownerEmail),students=Array.isArray(c.testEmails)?c.testEmails.map(email):[];
 if(!valid(owner)||students.length<2||students.length>3||new Set(students).size!==students.length||students.some(x=>!valid(x)||x===owner))throw Error('Piloto sem isolamento.');
 if(!/^piloto-\d{8}$/.test(c.term)||!Array.isArray(c.classIds)||c.classIds.length!==2||new Set(c.classIds).size!==2||c.classIds.some(x=>typeof x!=='string'||!x.startsWith(c.term+'-')||!/^piloto-[a-z0-9-]+$/.test(x)))throw Error('Piloto sem isolamento.');
 c.ownerEmail=owner;c.testEmails=students;
}
function config_(){
 const c=JSON.parse(PropertiesService.getScriptProperties().getProperty('TL1_ATTENDANCE_CONFIG')||'{}');
 if(c.enabled!==true||!c.projectId||!c.apiKey||typeof c.pilot!=='boolean'||!c.term||!Array.isArray(c.classIds)||!c.classIds.length||c.classIds.length>2)throw Error('Closed');
 if(c.pilot)pilotStudents_(c);
 if(!c.pilot&&!/^\d{4}\.[12]$/.test(c.term))throw Error('Closed');
 return c;
}
function request_(url,token,body,method='post'){
 const options={method,headers:{Authorization:'Bearer '+token},muteHttpExceptions:true,followRedirects:false};
 if(body!==undefined){options.contentType='application/json';options.payload=JSON.stringify(body)}
 const r=UrlFetchApp.fetch(url,options);
 if(r.getResponseCode()!==200)throw Error('Server rejected request');
 return JSON.parse(r.getContentText());
}
function identify_(c,token){
 if(typeof token!=='string'||token.length>12000||token.split('.').length!==3)throw Error('Invalid');
 const claims=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1])).getDataAsString());
 if(claims.aud!==c.projectId||claims.iss!=='https://securetoken.google.com/'+c.projectId||!claims.sub||claims.exp<=Date.now()/1000||claims.email_verified!==true||claims.firebase?.sign_in_provider!=='google.com')throw Error('Invalid');
 const r=UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(c.apiKey),{method:'post',contentType:'application/json',payload:JSON.stringify({idToken:token}),muteHttpExceptions:true,followRedirects:false});
 if(r.getResponseCode()!==200)throw Error('Invalid');
 const u=JSON.parse(r.getContentText()).users?.[0],email=String(u?.email||'').toLowerCase();
 if(!u||u.localId!==claims.sub||u.disabled===true||u.emailVerified!==true||email!==String(claims.email).toLowerCase()||(u.validSince&&+u.validSince>+claims.auth_time))throw Error('Invalid');
 if(c.pilot&&!c.testEmails.map(x=>x.toLowerCase()).includes(email))throw Error('Invalid');
 return {uid:u.localId,email};
}
function val_(x){if(!x)return null;for(const k of ['stringValue','booleanValue','timestampValue','doubleValue'])if(k in x)return x[k];if('integerValue'in x)return Number(x.integerValue);if('arrayValue'in x)return (x.arrayValue.values||[]).map(val_);return null}
function fields_(doc){return Object.fromEntries(Object.entries(doc?.fields||{}).map(([k,v])=>[k,val_(v)]))}
function fieldsOut_(obj){return Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v}]))}
function db_(c){return 'https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(c.projectId)+'/databases/(default)/documents'}
function name_(c,parts){
 if(parts.some(s=>typeof s!=='string'||!s||s.length>254||s.includes('/')||s==='.'||s==='..'))throw Error('Invalid');
 return 'projects/'+c.projectId+'/databases/(default)/documents/'+parts.join('/');
}
function authService_(c){
 const lock=LockService.getScriptLock(); if(!lock.tryLock(5000))throw Error('Service unavailable');
 try{
 const props=PropertiesService.getScriptProperties(),key='TL1_ATTENDANCE_FIREBASE_REFRESH_TOKEN';
 const refresh=props.getProperty(key);
 if(!refresh)throw Error('Service unavailable');
 const r=UrlFetchApp.fetch('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(c.apiKey),{method:'post',payload:{grant_type:'refresh_token',refresh_token:refresh},muteHttpExceptions:true,followRedirects:false});
 if(r.getResponseCode()!==200)throw Error('Service unavailable');
 const b=JSON.parse(r.getContentText()),token=b.id_token;
 if(b.user_id!=='tl1-attendance-service-v1'||typeof token!=='string'||token.split('.').length!==3)throw Error('Service unavailable');
 const cl=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1])).getDataAsString());
 if(cl.aud!==c.projectId||cl.iss!=='https://securetoken.google.com/'+c.projectId||cl.sub!==b.user_id||cl.firebase?.sign_in_provider!=='password'||cl.tl1_machine!==true||cl.email!=='tl1-attendance-service-v1@example.invalid'||!(cl.exp>Date.now()/1000+60))throw Error('Service unavailable');
 if(b.refresh_token&&b.refresh_token!==refresh){
  if(typeof b.refresh_token!=='string'||!/^\S{12,8192}$/.test(b.refresh_token)||props.getProperty(key)!==refresh)throw Error('Service unavailable');
  props.setProperty(key,b.refresh_token);
 }
 return token;
 }finally{lock.releaseLock()}
}
function read_(c,token,paths){
 // The student reads only their own scope. The service token is used solely for location and paired commit.
 const r=UrlFetchApp.fetch(db_(c)+':batchGet',{method:'post',headers:{Authorization:'Bearer '+token},contentType:'application/json',payload:JSON.stringify({documents:paths}),muteHttpExceptions:true,followRedirects:false});
 if(r.getResponseCode()!==200)throw Error('Read rejected');
 const raw=r.getContentText();let entries;
 try{const parsed=JSON.parse(raw);entries=Array.isArray(parsed)?parsed:[parsed]}catch(_){entries=raw.trim().split('\n').map(JSON.parse)}
 const out=new Map(entries.map(x=>[x.found?.name||x.missing,x.found?fields_(x.found):null]));
 if(paths.some(p=>!out.has(p)))throw Error('Incomplete read');
 return paths.map(p=>out.get(p));
}
function mark_(c,who,studentToken,phase,position){
 if(!['start','end'].includes(phase))throw Error('Invalid');
 const base=db_(c),configPath=name_(c,['portalV2Config','current']),assignPath=name_(c,['portalV2Offers',c.term,'emailAssignments',who.email]);
 const [portal,assignment]=read_(c,studentToken,[configPath,assignPath]);
 if(portal?.enabled!==true||portal.attendanceCandidate!==true||portal.attendanceAutoEnabled!==true||portal.activeTerm!==c.term||Boolean(portal.pilotOnly)!==c.pilot||!Array.isArray(portal.classIds)||!c.classIds.includes(assignment?.classId)||!portal.classIds.includes(assignment.classId)||assignment.active!==true)throw Error('Closed');
 if(c.pilot&&(portal.classIds.length!==c.classIds.length||c.classIds.some(id=>!portal.classIds.includes(id))||!Number.isFinite(Date.parse(portal.pilotUntil))||Date.parse(portal.pilotUntil)<=Date.now()))throw Error('Closed');
 const p=['portalV2Classes',assignment.classId],date=attendanceDate(Date.now()),wid=date+'-'+phase;
 const resultName=name_(c,[...p,'histories',who.uid,'attendance',wid]);
 const [cl,en,member,window,old]=read_(c,studentToken,[name_(c,p),name_(c,[...p,'eligibleEmails',who.email]),name_(c,[...p,'members',who.uid]),name_(c,[...p,'attendanceSchedule',wid]),resultName]);
 if(cl?.term!==c.term||(cl.status??'active')!=='active'||en?.active!==true||en.uid!==who.uid||member?.email!==who.email)throw Error('Denied');
 if(!window||window.date!==date||window.phase!==phase||window.cancelled!==false)return 'closed';
 if(old?.state==='present'&&old.date===date&&old.phase===phase)return 'confirmed';
 if(old)return 'review';
 const service=authService_(c),[loc]=read_(c,service,[name_(c,[...p,'locations',window.locationId])]);
 const state=evaluateAttendance(position,window,loc,Date.now());
 if(state!=='compatible')return state;
 if(!Number.isSafeInteger(window.version)||!Number.isSafeInteger(loc?.version))throw Error('Unversioned location or window');
 if((c.pilot&&Date.parse(portal.pilotUntil)<=Date.now())||evaluateAttendance(position,window,loc,Date.now())!=='compatible')return 'closed';
 const auditId=wid+'-1',auditName=name_(c,[...p,'attendanceAudit',who.uid,'changes',auditId]);
 const rec={state:'present',date,phase,origin:'qr',version:1,auditId};
 const audit={state:'present',previous:'unheld',reason:'Validação automática por janela e perímetro',windowId:wid,uid:who.uid,actor:'attendance-service',version:1,windowVersion:window.version,locationVersion:loc.version};
 const writes=[{update:{name:resultName,fields:fieldsOut_(rec)},currentDocument:{exists:false},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]},{update:{name:auditName,fields:fieldsOut_(audit)},currentDocument:{exists:false},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]}];
 try{
  const response=request_(base+':commit',service,{writes});
  if(!response.commitTime||response.writeResults?.length!==2)throw Error('No receipt');
  return 'confirmed';
 }catch(_){
  // An uncertain response or concurrent attempt cannot create a second receipt.
  const [current]=read_(c,studentToken,[resultName]);
  if(current?.state==='present'&&current.date===date&&current.phase===phase)return 'confirmed';
  if(current)return 'review';
  throw Error('No receipt');
 }
}
function page_(state,c){
 const labels={confirmed:'Presença registrada. Dois tempos confirmados.',closed:'A chamada não está aberta. Nenhuma presença registrada.',uncertain:'A precisão da localização é insuficiente. Tente novamente ou solicite conferência.',outside:'A localização informada não está compatível com o perímetro. Solicite conferência, se necessário.',review:'Já existe um registro nesta etapa. Consulte seu histórico ou solicite conferência.',error:'Não foi possível confirmar a presença. Consulte o histórico antes de repetir.'};
 const href=c?.pilot?'https://fonufal.github.io/tl1/_piloto-tl1/portal/frequencia/candidata.html':'https://fonufal.github.io/tl1/portal/frequencia/candidata.html';
 return HtmlService.createHtmlOutput('<html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#f7f6f3;color:#111;font:18px Arial;padding:32px}h1{font-size:42px;letter-spacing:-.04em}a{color:#111}</style><h1>CHAMADA</h1><p>'+labels[state]+'</p><a target="_top" href="'+href+'">Consultar histórico ↗</a></html>').setTitle('Frequência | TL1')
}
function doGet(){return page_('closed')}
function doPost(e){
 let c;
 try{c=config_();const p=e?.parameter||{},who=identify_(c,p.token);
  if(typeof p.position!=='string'||p.position.length>300)throw Error('Invalid');
  const pos=JSON.parse(p.position);if(Object.keys(pos).sort().join(',')!=='accuracy,latitude,longitude')throw Error('Invalid');
  return page_(mark_(c,who,p.token,p.phase,pos),c);
 }catch(_){return page_('error',c)}
}
