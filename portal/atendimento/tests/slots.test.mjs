import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const ctx=vm.createContext({Date});vm.runInContext(fs.readFileSync(new URL('../Slots.gs',import.meta.url),'utf8'),ctx);
const cfg={startDate:'2027-03-01',endDate:'2027-03-31',horizonDays:28,blockedDates:[]};
const slots=()=>ctx.bookingSlots(cfg,Date.parse('2027-02-28T12:00:00Z'));
test('seg/qui, oito horários em cada dia, fim às 19h',()=>{const s=slots();assert.equal(s.filter(x=>x.date==='2027-03-01').length,8);assert.equal(s.filter(x=>x.date==='2027-03-04').length,8);assert.equal(s[0].start,'2027-03-01T20:00:00.000Z');assert.equal(s[7].end,'2027-03-01T22:00:00.000Z');assert.ok(s.every(x=>[1,4].includes(new Date(x.start).getUTCDay())))});
test('bloqueio global e intervalo semiaberto',()=>{const s=slots();assert.equal(ctx.slotAvailable(s[0],[s[0]]),false);assert.equal(ctx.slotAvailable(s[0],[s[1]]),true);assert.equal(ctx.slotAvailable(s[0],[{start:s[0].start,end:s[1].end}]),false)});
test('feriados e passado',()=>{const s=ctx.bookingSlots({...cfg,blockedDates:['2027-03-01']},Date.parse('2027-03-01T20:05:00Z'));assert.equal(s.some(x=>x.date==='2027-03-01'),false);assert.equal(ctx.exactSlot(cfg,Date.parse('2027-03-01T20:00:00Z'),slots()[0].start),null);assert.throws(()=>ctx.bookingMode('outro'))});
