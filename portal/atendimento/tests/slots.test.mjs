import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const ctx=vm.createContext({Date});vm.runInContext(fs.readFileSync(new URL('../Slots.gs',import.meta.url),'utf8'),ctx);
const cfg={startDate:'2027-03-01',endDate:'2027-03-31',horizonDays:28,blockedDates:[]};
const slots=()=>ctx.bookingSlots(cfg,Date.parse('2027-02-28T12:00:00Z'));
test('seg/qui, oito horários em cada dia, fim às 19h',()=>{const s=slots();assert.equal(s.filter(x=>x.date==='2027-03-01').length,8);assert.equal(s.filter(x=>x.date==='2027-03-04').length,8);assert.equal(s[0].start,'2027-03-01T20:00:00.000Z');assert.equal(s[7].end,'2027-03-01T22:00:00.000Z');assert.ok(s.every(x=>[1,4].includes(new Date(x.start).getUTCDay())))});
test('bloqueio global e intervalo semiaberto',()=>{const s=slots();assert.equal(ctx.slotAvailable(s[0],[s[0]]),false);assert.equal(ctx.slotAvailable(s[0],[s[1]]),true);assert.equal(ctx.slotAvailable(s[0],[{start:s[0].start,end:s[1].end}]),false)});
test('feriados e passado',()=>{const s=ctx.bookingSlots({...cfg,blockedDates:['2027-03-01']},Date.parse('2027-03-01T20:05:00Z'));assert.equal(s.some(x=>x.date==='2027-03-01'),false);assert.equal(ctx.exactSlot(cfg,Date.parse('2027-03-01T20:00:00Z'),slots()[0].start),null);assert.throws(()=>ctx.bookingMode('outro'))});


// Restricted Calendar service, no real OAuth or events.
const code=fs.readFileSync(new URL('../Code.gs',import.meta.url),'utf8');
const dedicated='c_test@group.calendar.google.com',calendarConfig={calendarAccess:'app-created',calendarId:dedicated,primaryCalendarId:'primary@example.test',conflictCalendarIds:[dedicated]};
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
test('manifesto exclui escopos amplos de Calendar e Freebusy',()=>{
 const m=JSON.parse(fs.readFileSync(new URL('../appsscript.json',import.meta.url),'utf8'));
 assert.deepEqual(m.oauthScopes.filter(x=>x.includes('/auth/calendar')),['https://www.googleapis.com/auth/calendar.app.created']);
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
