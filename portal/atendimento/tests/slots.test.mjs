import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const ctx=vm.createContext({Date});vm.runInContext(fs.readFileSync(new URL('../Slots.gs',import.meta.url),'utf8'),ctx);
const cfg={startDate:'2027-03-01',endDate:'2027-03-31',horizonDays:28,blockedDates:[]};
const slots=()=>ctx.bookingSlots(cfg,Date.parse('2027-02-28T12:00:00Z'));
test('seg/qui, oito horários em cada dia, fim às 19h',()=>{const s=slots();assert.equal(s.filter(x=>x.date==='2027-03-01').length,8);assert.equal(s.filter(x=>x.date==='2027-03-04').length,8);assert.equal(s[0].start,'2027-03-01T20:00:00.000Z');assert.equal(s[7].end,'2027-03-01T22:00:00.000Z');assert.ok(s.every(x=>[1,4].includes(new Date(x.start).getUTCDay())))});
test('bloqueio global e intervalo semiaberto',()=>{const s=slots();assert.equal(ctx.slotAvailable(s[0],[s[0]]),false);assert.equal(ctx.slotAvailable(s[0],[s[1]]),true);assert.equal(ctx.slotAvailable(s[0],[{start:s[0].start,end:s[1].end}]),false)});
test('feriados e passado',()=>{const s=ctx.bookingSlots({...cfg,blockedDates:['2027-03-01']},Date.parse('2027-03-01T20:05:00Z'));assert.equal(s.some(x=>x.date==='2027-03-01'),false);assert.equal(ctx.exactSlot(cfg,Date.parse('2027-03-01T20:00:00Z'),slots()[0].start),null);assert.throws(()=>ctx.bookingMode('outro'))});


// Restricted Calendar service, no real OAuth or events.
const code=fs.readFileSync(new URL('../Code.gs',import.meta.url),'utf8');
const dedicated='c_test@group.calendar.google.com',calendarConfig={pilot:true,calendarAccess:'app-created',calendarId:dedicated,primaryCalendarId:'primary@example.test',conflictCalendarIds:[dedicated]};
const adapter=(pages,timezone='America/Maceio')=>{
 const calls=[];
 const calendar={Calendars:{get:id=>{calls.push(id);return {id,timeZone:timezone}}},Events:{list:(id,opt)=>{calls.push({id,opt});if(!pages.length)throw Error('unexpected read');return pages.shift()}}};
 return {calls,busy:new Function('Calendar',code+'\nreturn busy_;')(calendar)};
};
test('escopo limitado consulta apenas agenda criada, expande recorrências e pagina',()=>{
 const first=slots()[0],second=slots()[1],third=slots()[2];
 const {calls,busy}=adapter([{items:[{status:'confirmed',start:{dateTime:first.start},end:{dateTime:first.end}},{status:'confirmed',transparency:'transparent',start:{dateTime:second.start},end:{dateTime:second.end}}],nextPageToken:'next'},{items:[{status:'cancelled',start:{dateTime:third.start},end:{dateTime:third.end}},{start:{date:'2027-03-04'},end:{date:'2027-03-05'}}]}]);
 const b=busy(calendarConfig,slots());
 assert.equal(b.length,2);assert.equal(ctx.slotAvailable(first,b),false);assert.equal(ctx.slotAvailable(second,b),true);assert.equal(ctx.slotAvailable(third,b),true);
 assert.ok(slots().filter(x=>x.date==='2027-03-04').every(x=>!ctx.slotAvailable(x,b)));
 assert.equal(calls[0],dedicated);assert.ok(calls.slice(1).every(x=>x.id===dedicated&&x.opt.singleEvents===true));assert.equal(calls[2].opt.pageToken,'next');
});
test('agenda dedicada rejeita configuração externa, principal, fuso inválido e dados malformados',()=>{
 for(const bad of [{calendarId:'primary'},{primaryCalendarId:dedicated},{conflictCalendarIds:[dedicated,'other']},{calendarAccess:'broad'}]){
  const {busy,calls}=adapter([]);assert.throws(()=>busy({...calendarConfig,...bad},slots()));assert.equal(calls.length,0);
 }
 assert.throws(()=>adapter([],'UTC').busy(calendarConfig,slots()));
 assert.throws(()=>adapter([{items:[{start:{date:'2027-02-30'},end:{date:'2027-03-05'}}]}]).busy(calendarConfig,slots()));
 assert.throws(()=>adapter([{items:[{start:{dateTime:'2027-03-01T17:00:00'},end:{dateTime:'2027-03-01T18:00:00'}}]}]).busy(calendarConfig,slots()));
});
test('manifesto permite somente agenda criada e disponibilidade, sem acesso anônimo',()=>{
 const m=JSON.parse(fs.readFileSync(new URL('../appsscript.json',import.meta.url),'utf8'));
 assert.deepEqual(m.oauthScopes.filter(x=>x.includes('/auth/calendar')),['https://www.googleapis.com/auth/calendar.app.created','https://www.googleapis.com/auth/calendar.events.freebusy']);
 assert.deepEqual(m.webapp,{access:'ANYONE',executeAs:'USER_DEPLOYING'});
});
test('validação de URL aceita somente as duas rotas de implantação autorizadas',()=>{
 const src=fs.readFileSync(new URL('../../acesso/acesso.js',import.meta.url),'utf8');
 const pattern=src.slice(src.indexOf('function refreshBooking()')).match(/\/\^https:[^\n]+?\/\.test\(url\)/)[0];
 const f=new Function('url','return '+pattern) ;
 for(const u of ['https://script.google.com/macros/s/AK-test_1/exec','https://script.google.com/a/macros/fale.ufal.br/s/AK-test_1/exec'])assert.equal(f(u),true);
 for(const u of ['http://script.google.com/macros/s/x/exec','https://script.google.com.evil.test/macros/s/x/exec','https://script.google.com/a/macros/other.test/s/x/exec','https://script.google.com/macros/s/x/dev','https://script.google.com/macros/s/x/exec?token=x','https://script.google.com/macros/s/x/exec#x'])assert.equal(f(u),false);
});
test('provisionamento da agenda exige piloto fechado e evita criação repetida',()=>{
 const map=new Map([['TL1_BOOKING_CONFIG',JSON.stringify({enabled:false,pilot:true,primaryCalendarId:'primary@example.test',term:'piloto-20261215',ownerEmail:'owner@example.test',testEmails:['a@example.test','b@example.test'],classIds:['piloto-20261215-a','piloto-20261215-b']})]]);
 const props={getProperty:k=>map.get(k),setProperty:(k,v)=>map.set(k,v),deleteProperty:k=>map.delete(k)};
 let inserts=0;
 const f=new Function('PropertiesService','LockService','Calendar',code+'\nreturn provisionPilotCalendar_;')({getScriptProperties:()=>props},{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},{Calendars:{insert:o=>{assert.equal(o.timeZone,'America/Maceio');inserts++;return {id:dedicated}},get:id=>({id})}});
 assert.deepEqual(f(),{created:true,id:dedicated});assert.deepEqual(f(),{created:false,id:dedicated});assert.equal(inserts,1);
 assert.equal(map.get('TL1_BOOKING_APP_CALENDAR_ID'),dedicated);
 map.set('TL1_BOOKING_CONFIG',JSON.stringify({enabled:true,pilot:true,primaryCalendarId:'primary@example.test'}));assert.throws(f);
});


function bookingFixture(){
 const start='2027-03-01T20:00:00.000Z',end='2027-03-01T20:15:00.000Z',term='piloto-20261215';
 const rows=new Map(),cfg={calendarAccess:'app-created',calendarId:dedicated,primaryCalendarId:'primary@example.test',conflictCalendarIds:[dedicated],pilot:true,term,room:'Sala fictícia',meetUrl:'https://meet.google.com/abc-defg-hij',ownerEmail:'teacher@example.test',startDate:'2027-03-01',endDate:'2027-03-31',horizonDays:28,blockedDates:[]};
 let inserts=0,removed=0,mails=0,lock=false,corrupt=false,external=[];
 const clone=x=>structuredClone(x),check=id=>assert.equal(id,dedicated);
 const service={Freebusy:{query:q=>({calendars:Object.fromEntries(q.items.map(x=>[x.id,{busy:clone(external)}]))})},Calendars:{get:id=>{check(id);return {id,timeZone:'America/Maceio'}}},Events:{
  list:(id,opt)=>{check(id);let items=[...rows.values()];if(opt.privateExtendedProperty)items=items.filter(e=>opt.privateExtendedProperty.every(f=>{const [k,v]=f.split('=');return e.extendedProperties.private[k]===v}));return {items:clone(items)}},
  insert:(event,id,opt)=>{check(id);assert.equal(opt.sendUpdates,'all');assert.equal(lock,true);assert.equal(rows.has(event.id),false);inserts++;rows.set(event.id,clone(event));return clone(event)},
  get:(id,key)=>{check(id);const e=clone(rows.get(key));if(corrupt&&e)e.visibility='public';return e},
  remove:(id,key,opt)=>{check(id);assert.equal(opt.sendUpdates,'all');assert.equal(lock,true);removed++;rows.delete(key)},
  patch:(p,id,key)=>{check(id);const e={...rows.get(key),...p};rows.set(key,clone(e));return clone(e)}
 }};
 const who=token=>{if(!['a','b'].includes(token))throw Error('denied');return {uid:token,email:token+'@example.test',owner:'owner-'+token}};
 class Clock extends Date{static now(){return Date.parse('2027-02-28T12:00:00Z')}constructor(...args){super(...(args.length?args:[Clock.now()]))}}
 const src=fs.readFileSync(new URL('../Slots.gs',import.meta.url),'utf8')+'\n'+code;
 const m=new Function('Date','Calendar','LockService','MailApp','Utilities','adapter',src+'\ncfg_=()=>adapter.cfg;identify_=(c,t)=>adapter.who(t);hash_=s=>adapter.hash(s);return {availability,reserve,cancelBooking};')(Clock,service,{getScriptLock:()=>({tryLock:()=>{if(lock)return false;lock=true;return true},releaseLock:()=>{lock=false}})},{getRemainingDailyQuota:()=>100,sendEmail:()=>{mails++}},{formatDate:()=> 'fixture'},{cfg,who,hash:s=>Array.from(s,x=>x.charCodeAt(0).toString(16)).join('')});
 return {m,rows,start,end,cfg,counts:()=>({inserts,removed,mails}),corrupt:()=>corrupt=true,external:x=>external=x};
}
test('Atendimento Apps Script: reserva confirmada, conflito entre contas, retry, cancelamento e nova reserva',()=>{
 const f=bookingFixture(),id='a'.repeat(32);
 assert.ok(f.m.availability('a').slots.some(s=>s.start===f.start));
 const r=f.m.reserve('a',f.start,'virtual',id);assert.equal(r.location,f.cfg.meetUrl);assert.equal(r.start,f.start);
 assert.deepEqual(f.m.reserve('a',f.start,'virtual',id),r);assert.deepEqual(f.counts(),{inserts:1,removed:0,mails:1});
 assert.throws(()=>f.m.reserve('a',f.start,'presencial',id));
 assert.equal(f.m.availability('b').bookings.length,0);assert.ok(!f.m.availability('b').slots.some(s=>s.start===f.start));
 assert.throws(()=>f.m.reserve('b',f.start,'presencial','b'.repeat(32)));
 assert.throws(()=>f.m.cancelBooking('b',r.id));assert.deepEqual(f.m.cancelBooking('a',r.id),{cancelled:true});
 assert.equal(f.m.availability('a').bookings.length,0);
 assert.equal(f.m.reserve('b',f.start,'presencial','b'.repeat(32)).location,f.cfg.room);
 assert.deepEqual(f.counts(),{inserts:2,removed:1,mails:2});
});
test('Atendimento: releitura inconsistente não produz recibo confirmado nem notificação',()=>{
 const f=bookingFixture();f.corrupt();
 assert.throws(()=>f.m.reserve('a',f.start,'virtual','a'.repeat(32)),/Reserva não confirmada/);
 assert.deepEqual(f.counts(),{inserts:1,removed:0,mails:0});
});


test('disponibilidade externa usa somente IDs selecionados e intervalos livres/ocupados',()=>{
 const primary='owner@example.test',secondary='shared@group.calendar.google.com',s=slots();
 const c={...calendarConfig,pilot:false,primaryCalendarId:primary,externalConflictsPolicy:'freebusy-confirmed',availabilityCalendarIds:[primary,secondary]};
 const calls=[],calendar={Calendars:{get:id=>{assert.equal(id,dedicated);return {id,timeZone:'America/Maceio'}}},Events:{list:(id)=>{assert.equal(id,dedicated);return {items:[]}}},Freebusy:{query:q=>{calls.push(q);return {calendars:{[primary]:{busy:[s[0]]},[secondary]:{busy:[s[2]]}}}}}};
 const run=new Function('Calendar',code+'\nreturn busy_;')(calendar),b=run(c,s);
 assert.equal(b.length,2);assert.deepEqual(calls[0].items,[{id:primary},{id:secondary}]);
 assert.ok(!ctx.slotAvailable(s[0],b)&&ctx.slotAvailable(s[1],b)&&!ctx.slotAvailable(s[2],b));
 assert.deepEqual(b.map(x=>Object.keys(x).sort()),[['end','start'],['end','start']]);
 for(const bad of [{availabilityCalendarIds:[secondary]},{availabilityCalendarIds:[primary,dedicated]},{availabilityCalendarIds:[primary,primary]},{availabilityCalendarIds:[primary,'group']},{pilot:true}]){
  assert.throws(()=>run({...c,...bad},s));
 }
});
test('erro, grupo expandido, intervalo inválido ou agenda ausente bloqueia disponibilidade',()=>{
 const id='owner@example.test',c={...calendarConfig,pilot:false,primaryCalendarId:id,externalConflictsPolicy:'freebusy-confirmed',availabilityCalendarIds:[id]};
 for(const response of [{calendars:{}},{calendars:{[id]:{busy:[],errors:[{reason:'forbidden'}]}}},{calendars:{[id]:{busy:[{start:'invalid',end:'invalid'}]}}},{calendars:{[id]:{busy:[]}},groups:{[id]:{calendars:[id]}}}]){
  const f=new Function('Calendar',code+'\nreturn externalBusy_;')({Freebusy:{query:()=>response}});
  assert.throws(()=>f(c,slots()));
 }
});
test('produção cria agenda própria desativada e não reutiliza calendário do piloto',()=>{
 const map=new Map([['TL1_BOOKING_CONFIG',JSON.stringify({enabled:false,pilot:false,primaryCalendarId:'owner@example.test',ownerEmail:'owner@example.test',term:'2027.1'})]]);
 const props={getProperty:k=>map.get(k),setProperty:(k,v)=>map.set(k,v),deleteProperty:k=>map.delete(k)};
 let inserts=0;const f=new Function('PropertiesService','LockService','Calendar',code+'\nreturn provisionProductionCalendar_;')({getScriptProperties:()=>props},{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},{Calendars:{insert:o=>{assert.equal(o.summary,'Atendimento TL1');inserts++;return {id:dedicated}},get:id=>({id})}});
 assert.deepEqual(f(),{created:true,id:dedicated});assert.deepEqual(f(),{created:false,id:dedicated});assert.equal(inserts,1);
 map.delete('TL1_BOOKING_APP_CALENDAR_MODE');assert.throws(f);assert.equal(inserts,1);
});

test('reserva verifica novamente disponibilidade externa sob trava e não cria compromisso em conflito',()=>{
 const f=bookingFixture(),id='external@example.test';f.cfg.externalConflictsPolicy='freebusy-confirmed';f.cfg.availabilityCalendarIds=[id];
 assert.ok(f.m.availability('a').slots.some(s=>s.start===f.start));
 f.external([{start:f.start,end:f.end}]);assert.throws(()=>f.m.reserve('a',f.start,'virtual','a'.repeat(32)),/Horário indisponível/);
 assert.deepEqual(f.counts(),{inserts:0,removed:0,mails:0});
 f.external([]);assert.equal(f.m.reserve('a',f.start,'virtual','a'.repeat(32)).start,f.start);
});
