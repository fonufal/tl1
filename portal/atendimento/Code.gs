/* Deploy as the institutional Calendar owner. Do not run as anonymous caller.
   All externally callable operations authenticate the same Firebase ID token.
   Private Script Properties: TL1_BOOKING_CONFIG, never store them in GitHub. */
// Private, explicit allowlist: two legacy test students or three authorized students.
function pilotStudents_(c){
 const email=x=>typeof x==='string'?x.trim().toLowerCase():'';
 const valid=x=>x.length<=254&&/^[^@/\s]+@[^@/\s]+\.[^@/\s]+$/.test(x);
 const owner=email(c.ownerEmail),students=Array.isArray(c.testEmails)?c.testEmails.map(email):[];
 if(!valid(owner)||students.length<2||students.length>3||new Set(students).size!==students.length||students.some(x=>!valid(x)||x===owner))throw Error('Piloto sem isolamento.');
 if(!/^piloto-\d{8}$/.test(c.term)||!Array.isArray(c.classIds)||c.classIds.length!==2||new Set(c.classIds).size!==2||c.classIds.some(x=>typeof x!=='string'||!x.startsWith(c.term+'-')||!/^piloto-[a-z0-9-]+$/.test(x)))throw Error('Piloto sem isolamento.');
 c.ownerEmail=owner;c.testEmails=students;
}
function cfg_(){
 const props=PropertiesService.getScriptProperties(),raw=props.getProperty('TL1_BOOKING_CONFIG');
 if(!raw)throw Error('Agendamento indisponível.');
 const c=JSON.parse(raw);
 if(c.enabled!==true||!c.projectId||!c.firebaseApiKey||!c.calendarId||!Array.isArray(c.conflictCalendarIds)||!c.conflictCalendarIds.length||!c.term||!c.ownerEmail||!c.room||typeof c.pilot!=='boolean'||!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(c.meetUrl||''))throw Error('Agendamento indisponível.');
 if(c.calendarAccess!=='app-created'||!validAppCalendarId_(c.calendarId)||c.calendarId!==props.getProperty('TL1_BOOKING_APP_CALENDAR_ID')||!c.primaryCalendarId||c.calendarId===c.primaryCalendarId||c.conflictCalendarIds.length!==1||c.conflictCalendarIds[0]!==c.calendarId)throw Error('Agenda dedicada não confirmada.');
 validateAvailabilityPolicy_(c);
 if(!c.pilot&&props.getProperty('TL1_BOOKING_APP_CALENDAR_MODE')!=='production')throw Error('Agenda de produção não provisionada.');
 if(c.pilot){
  pilotStudents_(c);
 }
 if(!c.pilot&&!/^\d{4}\.[12]$/.test(c.term))throw Error('Oferta inválida.');
 bookingSlots(c,Date.now());return c;
}
function apiJson_(url,options){
 const r=UrlFetchApp.fetch(url,{...options,muteHttpExceptions:true,followRedirects:false});
 if(r.getResponseCode()!==200)throw Error('Acesso não confirmado. Volte ao Portal TL1.');
 return JSON.parse(r.getContentText());
}
function decodeClaims_(token){
 if(typeof token!=='string'||token.length>12000||token.split('.').length!==3)throw Error('Sessão inválida.');
 return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1])).getDataAsString());
}
function value_(v){
 if(!v)return null;if('stringValue'in v)return v.stringValue;if('booleanValue'in v)return v.booleanValue;
 if('timestampValue'in v)return v.timestampValue;if('integerValue'in v)return Number(v.integerValue);
 if('arrayValue'in v)return (v.arrayValue.values||[]).map(value_);return null;
}
function readDoc_(c,token,parts){
 const path=parts.map(x=>{if(typeof x!=='string'||!x||x.includes('/')||x==='.'||x==='..')throw Error('Acesso inválido.');return encodeURIComponent(x)}).join('/');
 const d=apiJson_('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(c.projectId)+'/databases/(default)/documents/'+path,{headers:{Authorization:'Bearer '+token}});
 return Object.fromEntries(Object.entries(d.fields||{}).map(([k,v])=>[k,value_(v)]));
}
function identify_(c,token){
 // Parsing is NOT authentication: accounts:lookup verifies the signed ID token
 // and Firestore REST authorizes reads using that same token and active rules.
 const claims=decodeClaims_(token),now=Date.now()/1000;
 if(claims.aud!==c.projectId||claims.iss!=='https://securetoken.google.com/'+c.projectId||!claims.sub||claims.exp<=now||claims.email_verified!==true||claims.firebase?.sign_in_provider!=='google.com')throw Error('Sessão Google inválida. Volte ao portal.');
 const d=apiJson_('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(c.firebaseApiKey),{method:'post',contentType:'application/json',payload:JSON.stringify({idToken:token})});
 const u=d.users?.[0],email=String(u?.email||'').trim().toLowerCase();
 if(!u||u.disabled===true||u.emailVerified!==true||u.localId!==claims.sub||!email||email!==String(claims.email).toLowerCase()||(u.validSince&&Number(u.validSince)>Number(claims.auth_time)))throw Error('Sessão não autorizada.');
 const portal=readDoc_(c,token,['portalV2Config','current']);
 if(portal.enabled!==true||portal.bookingEnabled!==true||portal.activeTerm!==c.term||Boolean(portal.pilotOnly)!==c.pilot||!Array.isArray(portal.classIds))throw Error('Agendamento fechado.');
 if(c.pilot&&(c.classIds.some(id=>!portal.classIds.includes(id))||!c.testEmails.map(x=>x.toLowerCase()).includes(email)||Date.parse(portal.pilotUntil)<=Date.now()||!Number.isFinite(Date.parse(portal.pilotUntil))))throw Error('Piloto encerrado.');
 const a=readDoc_(c,token,['portalV2Offers',c.term,'emailAssignments',email]);
 if(a.active!==true||!portal.classIds.includes(a.classId)||c.pilot&&!c.classIds.includes(a.classId))throw Error('Sem turma ativa.');
 const prefix=['portalV2Classes',a.classId],en=readDoc_(c,token,[...prefix,'eligibleEmails',email]),mem=readDoc_(c,token,[...prefix,'members',u.localId]),cl=readDoc_(c,token,prefix);
 if(en.active!==true||en.uid!==u.localId||mem.email!==email||cl.term!==c.term||(cl.status??'active')!=='active')throw Error('Sem vínculo autorizado.');
 return {uid:u.localId,email,owner:hash_(c.term+'\n'+u.localId)};
}
function hash_(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('')}
// Owner-only editor functions. Never expose provisioning via google.script.run.
function validAppCalendarId_(id){return typeof id==='string'&&/^[A-Za-z0-9_-]+@group\.calendar\.google\.com$/.test(id)}
function provisionPilotCalendar_(){
 const props=PropertiesService.getScriptProperties(),c=JSON.parse(props.getProperty('TL1_BOOKING_CONFIG')||'{}');
 if(c.enabled!==false||c.pilot!==true||!c.primaryCalendarId)throw Error('Crie a agenda somente com piloto fechado.');
 pilotStudents_(c);
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('Provisionamento ocupado.');
 try{
  const existing=props.getProperty('TL1_BOOKING_APP_CALENDAR_ID');
  if(existing){if(!validAppCalendarId_(existing)||existing===c.primaryCalendarId||Calendar.Calendars.get(existing)?.id!==existing)throw Error('Agenda anterior precisa de conferência.');return {created:false,id:existing}}
  if(props.getProperty('TL1_BOOKING_CALENDAR_PROVISIONING'))throw Error('Tentativa anterior não confirmada. Confira antes de repetir.');
  props.setProperty('TL1_BOOKING_CALENDAR_PROVISIONING','pending');
  const created=Calendar.Calendars.insert({summary:'[PILOTO] Atendimento TL1',description:'Agenda exclusiva de homologação. Nenhum compromisso acadêmico real.',timeZone:'America/Maceio'});
  if(!validAppCalendarId_(created?.id)||created.id===c.primaryCalendarId)throw Error('Agenda não confirmada.');
  props.setProperty('TL1_BOOKING_APP_CALENDAR_ID',created.id);
  props.deleteProperty('TL1_BOOKING_CALENDAR_PROVISIONING');
  return {created:true,id:created.id};
 }finally{lock.releaseLock()}
}
// Private list of explicitly chosen calendars; only Freebusy may query these.
function validateAvailabilityPolicy_(c){
 const ids=c.availabilityCalendarIds;
 if(c.externalConflictsPolicy==='freebusy-confirmed'){
  if(!Array.isArray(ids)||ids.length<1||ids.length>20||new Set(ids).size!==ids.length||
    ids.some(id=>typeof id!=='string'||id.length>254||!(/^[A-Za-z0-9_.+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(id))||id===c.calendarId)||
    (!c.pilot&&!ids.includes(c.primaryCalendarId))||(c.pilot&&ids.includes(c.primaryCalendarId)))throw Error('Lista de agendas para disponibilidade não confirmada.');
 }else if((!c.pilot&&c.externalConflictsPolicy!=='manual-confirmed')||(ids!==undefined&&(!Array.isArray(ids)||ids.length)))throw Error('Política de bloqueios externos não autorizada.');
}
function externalBusy_(c,slots){
 validateAvailabilityPolicy_(c);
 if(c.externalConflictsPolicy!=='freebusy-confirmed'||!slots.length)return [];
 const ids=c.availabilityCalendarIds,min=slots[0].start,max=slots[slots.length-1].end;
 // No CalendarList enumeration, event reads, titles, descriptions or attendees.
 const r=Calendar.Freebusy.query({timeMin:min,timeMax:max,timeZone:'America/Maceio',groupExpansionMax:1,calendarExpansionMax:ids.length,items:ids.map(id=>({id}))});
 if(!r||!r.calendars||Object.keys(r.groups||{}).length||Object.keys(r.calendars).length!==ids.length)throw Error('Disponibilidade externa não confirmada. Tente novamente.');
 const out=[];
 for(const id of ids){
  const cal=r.calendars[id];
  if(!cal||cal.errors?.length||!Array.isArray(cal.busy))throw Error('Disponibilidade externa não confirmada. Tente novamente.');
  for(const b of cal.busy){
   const start=calendarBoundary_({dateTime:b.start}),end=calendarBoundary_({dateTime:b.end});
   if(Date.parse(start)>=Date.parse(end))throw Error('Disponibilidade externa não confirmada. Tente novamente.');
   out.push({start,end});
  }
 }
 return out;
}
// Separate production project, never reuse a pilot calendar or change primary.
function provisionProductionCalendar_(){
 const props=PropertiesService.getScriptProperties(),c=JSON.parse(props.getProperty('TL1_BOOKING_CONFIG')||'{}');
 if(c.enabled!==false||c.pilot!==false||!/^20\d{2}\.[12]$/.test(c.term||'')||!c.primaryCalendarId||!c.ownerEmail)throw Error('Configure produção desativada antes de criar a agenda.');
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('Provisionamento ocupado.');
 try{
  const previous=props.getProperty('TL1_BOOKING_APP_CALENDAR_ID');
  if(previous){
   if(props.getProperty('TL1_BOOKING_APP_CALENDAR_MODE')!=='production'||!validAppCalendarId_(previous)||previous===c.primaryCalendarId||Calendar.Calendars.get(previous)?.id!==previous)throw Error('Não reutilize a agenda do piloto. Confira o projeto.');
   return {created:false,id:previous};
  }
  if(props.getProperty('TL1_BOOKING_CALENDAR_PROVISIONING'))throw Error('Tentativa anterior não confirmada. Confira antes de repetir.');
  props.setProperty('TL1_BOOKING_CALENDAR_PROVISIONING','pending-production');
  const cal=Calendar.Calendars.insert({summary:'Atendimento TL1',description:'Agenda exclusiva de atendimento individual da disciplina.',timeZone:'America/Maceio'});
  if(!validAppCalendarId_(cal?.id)||cal.id===c.primaryCalendarId)throw Error('Agenda não confirmada.');
  props.setProperty('TL1_BOOKING_APP_CALENDAR_ID',cal.id);
  props.setProperty('TL1_BOOKING_APP_CALENDAR_MODE','production');
  props.deleteProperty('TL1_BOOKING_CALENDAR_PROVISIONING');
  return {created:true,id:cal.id};
 }finally{lock.releaseLock()}
}
function calendarBoundary_(v){
 if(typeof v?.dateTime==='string'&&/(?:Z|[+-]\d{2}:\d{2})$/.test(v.dateTime)){
  const t=Date.parse(v.dateTime);if(Number.isFinite(t))return new Date(t).toISOString();
 }
 if(typeof v?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)){
  const t=Date.parse(v.date+'T00:00:00-03:00');if(Number.isFinite(t)&&new Date(t-10800000).toISOString().slice(0,10)===v.date)return new Date(t).toISOString();
 }
 throw Error('Disponibilidade não confirmada. Tente mais tarde.');
}
function busy_(c,slots){
 if(!slots.length)return [];
 // Read event details only in the dedicated app-created calendar.
 validateAvailabilityPolicy_(c);
 if(c.calendarAccess!=='app-created'||!validAppCalendarId_(c.calendarId)||c.calendarId===c.primaryCalendarId||c.conflictCalendarIds?.length!==1||c.conflictCalendarIds[0]!==c.calendarId)throw Error('Agenda dedicada não confirmada.');
 const cal=Calendar.Calendars.get(c.calendarId);if(cal?.id!==c.calendarId||cal.timeZone!=='America/Maceio')throw Error('Agenda ou fuso horário não confirmado.');
 const opt={timeMin:slots[0].start,timeMax:slots[slots.length-1].end,timeZone:'America/Maceio',singleEvents:true,showDeleted:false,maxResults:250,fields:'nextPageToken,items(status,transparency,start,end)'};
 const out=[];let pageToken,pages=0;
 do{
  const r=Calendar.Events.list(c.calendarId,{...opt,...(pageToken?{pageToken}:{})});
  if(!r||r.items!==undefined&&!Array.isArray(r.items)||++pages>20)throw Error('Disponibilidade não confirmada.');
  for(const e of r.items||[]){
   if(e.status==='cancelled'||e.transparency==='transparent')continue;
   const start=calendarBoundary_(e.start),end=calendarBoundary_(e.end);
   if(Date.parse(end)<=Date.parse(start))throw Error('Disponibilidade não confirmada.');
   out.push({start,end});
  }
  pageToken=r.nextPageToken;
 }while(pageToken);
 return [...out,...externalBusy_(c,slots)];
}
function mine_(c,who){
 const out=[];let pageToken;
 do{
  const opt={privateExtendedProperty:['tl1Owner='+who.owner,'tl1Term='+c.term],showDeleted:false,singleEvents:true,timeMin:new Date().toISOString(),maxResults:100};
  if(pageToken)opt.pageToken=pageToken;
  const r=Calendar.Events.list(c.calendarId,opt);
  out.push(...(r.items||[]));pageToken=r.nextPageToken;
  if(out.length>300)throw Error('Histórico excede o limite de consulta.');
 }while(pageToken);
 return out.filter(x=>x.status!=='cancelled'&&x.extendedProperties?.private?.tl1Owner===who.owner&&x.extendedProperties?.private?.tl1Term===c.term);
}
function confirmedBooking_(c,who,id,start,mode){
 const e=Calendar.Events.get(c.calendarId,id),p=e?.extendedProperties?.private;
 if(!e||e.id!==id||e.status==='cancelled'||p?.tl1Owner!==who.owner||p.tl1Term!==c.term||p.tl1Mode!==mode||e.visibility!=='private'||e.transparency==='transparent'||Date.parse(e.start?.dateTime)!==Date.parse(start)||Date.parse(e.end?.dateTime)!==Date.parse(start)+900000||!(e.attendees||[]).some(x=>String(x.email).toLowerCase()===who.email))throw Error('Reserva não confirmada pelo servidor. Atualize a agenda antes de repetir.');
 if(mode==='virtual'&&p.tl1Meet!==c.meetUrl)throw Error('Sala virtual não confirmada.');
 return e;
}
function receipt_(e){
 const mode=e.extendedProperties.private.tl1Mode;
 return {id:e.id,start:e.start.dateTime,end:e.end.dateTime,mode,location:mode==='virtual'?e.extendedProperties.private.tl1Meet:e.location,ownerNotification:e.extendedProperties.private.tl1Notice||'unknown',ownerNotified:e.extendedProperties.private.tl1Notice==='sent'};
}
function error_(){return HtmlService.createHtmlOutput('<html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><p>Agendamento indisponível ou sessão expirada. Volte ao Portal TL1.</p></html>').setTitle('Atendimento | TL1')}
function doGet(){return error_()}
function doPost(e){
 try{const c=cfg_(),token=e?.parameter?.token;identify_(c,token);
  const t=HtmlService.createTemplateFromFile('Booking');t.token=token;t.room=c.room;t.portal=c.pilot?'https://fonufal.github.io/tl1/_piloto-tl1/portal/acesso/#atendimento':'https://fonufal.github.io/tl1/#atendimento';
  return t.evaluate().setTitle('Atendimento | TL1').addMetaTag('viewport','width=device-width,initial-scale=1');
 }catch(_){return error_()}
}
function availability(token){
 const c=cfg_(),who=identify_(c,token),slots=bookingSlots(c,Date.now()),busy=busy_(c,slots);
 return {slots:slots.filter(x=>slotAvailable(x,busy)),bookings:mine_(c,who).map(receipt_),room:c.room};
}
function reserve(token,start,mode,requestId){
 const c=cfg_();bookingMode(mode);
 if(typeof requestId!=='string'||!/^[a-f0-9]{32}$/.test(requestId))throw Error('Solicitação inválida.');
 const lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('Agenda ocupada. Tente novamente.');
 try{
  const who=identify_(c,token),id='tl1'+hash_(who.owner+'\n'+requestId),old=mine_(c,who).find(x=>x.id===id);
  if(old){if(Date.parse(old.start.dateTime)!==Date.parse(start)||old.extendedProperties.private.tl1Mode!==mode)throw Error('Solicitação já utilizada.');return receipt_(notifyOwner_(c,confirmedBooking_(c,who,id,start,mode)))}
  const slot=exactSlot(c,Date.now(),start);if(!slot||!slotAvailable(slot,busy_(c,[slot])))throw Error('Horário indisponível. Atualize a agenda.');
  const virtual=mode==='virtual',where=virtual?c.meetUrl:c.room;
  const event={id,summary:(c.pilot?'[PILOTO] ':'')+'Atendimento TL1 — '+(virtual?'virtual':'presencial'),description:'Atendimento individual de Teoria Linguística 1. Duração máxima: 15 minutos.'+(virtual?'\nSala virtual: '+where:''),
   location:where,start:{dateTime:slot.start,timeZone:'America/Maceio'},end:{dateTime:slot.end,timeZone:'America/Maceio'},visibility:'private',transparency:'opaque',attendees:[{email:who.email}],guestsCanInviteOthers:false,guestsCanModify:false,guestsCanSeeOtherGuests:false,
   reminders:{useDefault:false,overrides:[{method:'popup',minutes:10},{method:'email',minutes:10}]},
   extendedProperties:{private:{tl1Owner:who.owner,tl1Term:c.term,tl1Mode:mode,tl1Meet:virtual?where:'',tl1Notice:'pending'}}};
  let saved;
  try{saved=Calendar.Events.insert(event,c.calendarId,{sendUpdates:'all'});}
  catch(_){const found=mine_(c,who).find(x=>x.id===id);if(!found)throw Error('Reserva ainda não confirmada. Atualize a agenda e repita a mesma solicitação.');saved=found;}
  if(saved.id!==id||saved.extendedProperties?.private?.tl1Owner!==who.owner)throw Error('Reserva não confirmada.');
  return receipt_(notifyOwner_(c,confirmedBooking_(c,who,id,start,mode)));
 }finally{lock.releaseLock()}
}
function cancelBooking(token,eventId){
 const c=cfg_(),lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('Agenda ocupada.');
 try{const who=identify_(c,token),e=mine_(c,who).find(x=>x.id===eventId);if(!e||Date.parse(e.start.dateTime)<=Date.now())throw Error('Agendamento indisponível para cancelamento.');
 Calendar.Events.remove(c.calendarId,e.id,{sendUpdates:'all'});
 if(mine_(c,who).some(x=>x.id===e.id))throw Error('Cancelamento ainda não confirmado. Atualize a agenda.');
 return {cancelled:true};
 }finally{lock.releaseLock()}
}

function patchNotice_(c,event,state){
 const props={...event.extendedProperties.private,tl1Notice:state};
 return Calendar.Events.patch({extendedProperties:{private:props}},c.calendarId,event.id,{sendUpdates:'none'});
}
function notifyOwner_(c,e){
 if(e.extendedProperties.private.tl1Notice!=='pending')return e;
 try{if(MailApp.getRemainingDailyQuota()<1)return e;}catch(_){return e}
 let marked;try{marked=patchNotice_(c,e,'sending');}catch(_){return e;}
 try{MailApp.sendEmail(c.ownerEmail,(c.pilot?'[PILOTO] ':'')+'Novo atendimento TL1',
 Utilities.formatDate(new Date(e.start.dateTime),'America/Maceio','dd/MM/yyyy HH:mm')+' — '+e.extendedProperties.private.tl1Mode);}
 catch(_){try{return patchNotice_(c,marked,'uncertain')}catch(_2){return marked}}
 try{return patchNotice_(c,marked,'sent')}catch(_){return marked}
}
function retryPendingNotices_(){
 const c=cfg_(),lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
 try{
  const rows=Calendar.Events.list(c.calendarId,{privateExtendedProperty:['tl1Notice=pending'],timeMin:new Date().toISOString(),showDeleted:false,maxResults:30}).items||[];
  for(const e of rows)if(e.extendedProperties?.private?.tl1Term===c.term&&e.extendedProperties.private.tl1Notice==='pending'&&e.extendedProperties.private.tl1Owner)notifyOwner_(c,e);
 }finally{lock.releaseLock()}
}
