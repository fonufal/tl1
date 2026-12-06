import {test} from 'node:test';
import {deepEqual,equal} from 'node:assert/strict';
import {decide,perimeter} from './check-in.mjs';
const c={phase:'start',now:100,identity:{uid:'ficticio',provider:'google.com',emailVerified:true},
 config:{enabled:true,pilotOnly:true,automaticQrPilot:true,pilotUntil:999,classIds:['a','b'],activeTerm:'teste'},
 membership:{uid:'ficticio',classId:'a',active:true,term:'teste'},
 window:{id:'2026-12-06-start',date:'2026-12-06',phase:'start',classId:'a',locationId:'sala',
 locationVersion:1,opensAt:100,closesAt:200},place:{id:'sala',version:1,classId:'a',latitude:1,longitude:1,radius:50}};
const point={latitude:1,longitude:1,accuracy:50};
test('início inclusivo, fim exclusivo; cancelamento e sinal desligado',()=>{
 equal(decide(c).status,'ready');
 equal(decide({...c,now:99}).status,'early');
 equal(decide({...c,now:200}).status,'expired');
 equal(decide({...c,window:{...c.window,cancelled:true}}).status,'cancelled');
 equal(decide({...c,config:{...c.config,automaticQrPilot:undefined}}).status,'unavailable');
 equal(decide({...c,now:999}).status,'unavailable');
});
test('identidade Google verificada, turma, versão de local e fase exigidas',()=>{
 equal(decide({...c,identity:{...c.identity,emailVerified:false}}).status,'unauthorized');
 equal(decide({...c,membership:{...c.membership,active:false}}).status,'unauthorized');
 equal(decide({...c,membership:{...c.membership,classId:'b'}}).status,'unheld');
 equal(decide({...c,phase:'end'}).status,'unheld');
 equal(decide({...c,point,place:{...c.place,version:2}}).status,'unavailable');
});
test('perímetro distingue dentro, fora e inconclusivo; sem aceitar precisão zero',()=>{
 equal(perimeter(c.place,point),'compatible');
 equal(perimeter(c.place,{...point,accuracy:51}),'inconclusive');
 equal(perimeter(c.place,{...point,longitude:2}),'outside');
 equal(perimeter(c.place,{...point,accuracy:0}),'inconclusive');
});
test('evento minimizado, preserva histórico existente e nunca registra falta',()=>{
 deepEqual(decide({...c,point}),{status:'write',record:{windowId:'2026-12-06-start',date:'2026-12-06',
 phase:'start',state:'present',times:2,origin:'qr',classId:'a',uid:'ficticio',confirmedAt:100}});
 equal(decide({...c,point,existing:{state:'absent'}}).status,'already');
 equal(decide({...c,point:{...point,accuracy:70}}).status,'inconclusive');
});
