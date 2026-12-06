import {test} from 'node:test';
import {equal,match} from 'node:assert/strict';
import {mount} from './ui.mjs';
function setup(preflight,submit,point) {
  const stage={textContent:'pre'},button={hidden:true};
  mount({stage,button,phase:'start',service:{preflight,submit},point});
  return {stage,button};
}
test('início fora do horário não aciona localização nem escrita',async()=>{
  const stop=()=>{throw Error('unexpected read or write');};
  const {stage,button}=setup(async()=>({status:'early'}),stop,stop);
  await button.onclick();match(stage.textContent,/ainda não começou/);
});
test('sem recibo de pós-gravação não exibe sucesso',async()=>{
  const {stage,button}=setup(async()=>({status:'ready'}),async()=>({status:'confirmed'}),async()=>({}));
  await button.onclick();match(stage.textContent,/Não foi possível confirmar a gravação/);
});
test('mostra recibo somente com fase, origem e tempos confirmados',async()=>{
  const {stage,button}=setup(async()=>({status:'ready'}),async()=>({status:'confirmed',
    receipt:{phase:'start',origin:'qr',state:'present',times:2,confirmedAt:Date.UTC(2026,11,6)}}),async()=>({}));
  await button.onclick();match(stage.textContent,/Presença confirmada pelo servidor · 2 tempos/);
  equal(button.disabled,false);
});
