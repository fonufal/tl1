import test from 'node:test';
import assert from 'node:assert/strict';
import {localEpoch,windowId,schedule,availability,administrative,totals,matrix,attendanceRoster,effectiveHistory} from './core.mjs';

test('Maceió é UTC−03 neste calendário e datas inexistentes não normalizam',()=>{
  assert.equal(new Date(localEpoch('2026-12-07','14:00')).toISOString(),'2026-12-07T17:00:00.000Z');
  for(const [d,t] of [['2026-02-29','14:00'],['2026-04-31','14:00'],['2026-12-07','24:00']]) assert.throws(()=>localEpoch(d,t));
});
test('Janelas por fase são estáveis e verificam começo inclusivo e fim exclusivo',()=>{
  const w=schedule({date:'2026-12-07',phase:'start',time:'14:00',minutes:3,locationId:'sala-a'});
  assert.equal(w.id,'2026-12-07-start');
  assert.equal(w.closesAt-w.opensAt,180000);
  assert.equal(availability(w,w.opensAt-1),'early');
  assert.equal(availability(w,w.opensAt),'open');
  assert.equal(availability(w,w.closesAt-1),'open');
  assert.equal(availability(w,w.closesAt),'expired');
  assert.equal(availability({...w,cancelled:true},w.opensAt),'cancelled');
  assert.equal(availability(null,w.opensAt),'unheld');
  assert.throws(()=>windowId('2026-12-07','other'));
  assert.throws(()=>schedule({...w,minutes:61}));
});
test('Correções exigem encontro ativo, motivo e são idempotentes',()=>{
  const x={before:{state:'pending'},state:'present',reason:'  Conferido  ',window:{}};
  assert.deepEqual(administrative(x),{state:'present',previous:'pending',reason:'Conferido'});
  assert.equal(administrative({...x,before:{state:'present'}}),null);
  assert.throws(()=>administrative({...x,reason:' '}));
  assert.throws(()=>administrative({...x,window:{cancelled:true}}));
});
test('Cancelamentos e pendências não entram no denominador',()=>{
  assert.deepEqual(totals(['present','absent','pending','cancelled','unheld','open'].map(state=>({state}))),{present:2,absent:2,pending:2,defined:4});
});
test('Exportação não transforma indefinido em zero e protege fórmulas',()=>{
  const rec={name:'@Fixture',officialId:'=1+2',history:[{date:'2026-12-07',phase:'start',state:'absent'},{date:'2026-12-07',phase:'end',state:'cancelled'}]};
  const csv=matrix([rec],['2026-12-07']);
  assert.ok(csv.includes('"\'@Fixture";"\'=1+2";"";"2";"0"'));
  assert.throws(()=>matrix([{...rec,history:[...rec.history,rec.history[0]]}],['2026-12-07']));
});

test('matriz preserva matrículas, ingressos não realizados e históricos sem inventar vínculos',()=>{
 const members=[{id:'a',email:'a@example.test',name:'Ana'},{id:'old',email:'old@example.test',name:'Anterior'}];
 const en=[{id:'a@example.test',active:true,uid:'a',registration:'0001'},{id:'b@example.test',active:true,uid:'',registration:'0002'},{id:'x@example.test',active:true,uid:'a',registration:'0003'}];
 const assignments=en.map(x=>({id:x.id,active:true,classId:'c1'}));
 const rows=attendanceRoster(members,en,assignments,'c1');
 assert.equal(rows.length,4);
 assert.equal(rows.find(x=>x.email==='a@example.test').officialId,'0001');
 assert.equal(rows.find(x=>x.email==='b@example.test').id,null);
 assert.equal(rows.find(x=>x.email==='x@example.test').status,'Vínculo a conferir');
 assert.equal(rows.find(x=>x.id==='old').status,'Histórico — conferir situação');
 assert.match(matrix(rows.map(x=>({...x,history:[]})),['2026-12-07']),/Aguardando primeiro ingresso/);
});
test('cancelamento posterior preserva recibo e não conta presença ou falta',()=>{
 const row={id:'2026-12-07-start',date:'2026-12-07',phase:'start',state:'absent'};
 const w={id:row.id,date:row.date,phase:row.phase,cancelled:true};
 const results=effectiveHistory([row],[w]);
 assert.equal(row.state,'absent');assert.equal(results[0].state,'cancelled');
 assert.equal(totals(results).absent,0);
 assert.equal(effectiveHistory([row],[])[0].state,'pending');
 assert.equal(effectiveHistory([row],[{...w,cancelled:false}])[0].state,'absent');
});
