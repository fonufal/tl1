import {test} from 'node:test';
import {equal,deepEqual} from 'node:assert/strict';
import {institutionalQr} from './service.mjs';
function fixture() {
  let history, writes=0, chain=Promise.resolve();
  const run=institutionalQr({
    clock:()=>100,
    authenticate:async token=>{if(token!=='sintetico') throw Error();return {uid:'u',provider:'google.com',emailVerified:true};},
    transact:fn=>{
      const work=chain.then(()=>fn({
        load:async()=>({existing:history,config:{enabled:true,pilotOnly:true,automaticQrPilot:true,pilotUntil:999,activeTerm:'t',classIds:['a']},
          membership:{uid:'u',classId:'a',active:true,term:'t'},
          window:{id:'2026-12-06-start',date:'2026-12-06',phase:'start',classId:'a',locationId:'l',locationVersion:1,opensAt:100,closesAt:200},
          place:{id:'l',classId:'a',version:1,latitude:1,longitude:1,radius:50}}),
        write:async r=>{writes++;history=r;},
      }));
      chain=work.catch(()=>{});return work;
    },
    readReceipt:async()=>history,
  });
  return {run,writes:()=>writes};
}
test('porta institucional: duas requisições concorrentes devolvem um único registro, recibo minimizado',async()=>{
  const f=fixture(), req={token:'sintetico',phase:'start',point:{latitude:1,longitude:1,accuracy:15}};
  equal((await f.run({...req,token:'inválido'})).status,'unauthorized');
  equal((await f.run({...req,point:undefined})).status,'ready');equal(f.writes(),0);
  const [a,b]=await Promise.all([f.run(req),f.run(req)]);
  equal(a.status,'confirmed');equal(b.status,'already');equal(f.writes(),1);
  deepEqual(a.receipt,{windowId:'2026-12-06-start',date:'2026-12-06',phase:'start',
    state:'present',origin:'qr',times:2,confirmedAt:100});
  deepEqual(a.receipt,b.receipt);
});
