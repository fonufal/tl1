const messages = {
 unavailable:'A chamada automática não está ativa. Nenhuma presença foi registrada.',
 early:'A janela ainda não começou.',expired:'A janela encerrou. Se houve problema técnico, solicite conferência.',
 cancelled:'Esta etapa foi cancelada.',unheld:'Não há etapa cadastrada.',
 unauthorized:'A conta não está habilitada nesta turma.',
 outside:'O perímetro não foi confirmado. Você pode tentar de novo ou solicitar conferência.',
 inconclusive:'A precisão não permitiu confirmar o perímetro. Você pode tentar de novo ou solicitar conferência.',
 error:'Não foi possível confirmar a gravação. Consulte seu histórico ou tente de novo.',
};
export function mount({stage,button,phase,service,point}) {
  if (!service || !['start','end'].includes(phase)) return;
  button.hidden=false;
  button.onclick=async()=>{
    button.disabled=true;
    stage.textContent='Verificando com o servidor…';
    try {
      const pre=await service.preflight({phase});
      let reply=pre;
      if(pre.status==='ready'){
        let position;
        try {position=await point();}
        catch {stage.textContent='Localização não disponível. Confira a permissão, tente de novo ou solicite conferência.';return;}
        reply=await service.submit({phase,position});
      }
      const r=reply.receipt;
      if (['confirmed','already'].includes(reply.status) && r?.phase===phase &&
          r.state==='present' && r.origin==='qr' && r.times===2 && Number.isSafeInteger(r.confirmedAt)) {
        stage.textContent='Presença confirmada pelo servidor · 2 tempos · '+new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Maceio',dateStyle:'short',timeStyle:'short'}).format(r.confirmedAt);
      } else {
        stage.textContent=messages[reply.status]??messages.error;
      }
    } catch {stage.textContent=messages.error;}
    finally {button.disabled=false;}
  };
}
export function capturePoint() {
  return new Promise((resolve,reject)=>{
    if (!navigator.geolocation) return reject();
    navigator.geolocation.getCurrentPosition(({coords})=>{
      const {latitude,longitude,accuracy}=coords;
      resolve({latitude,longitude,accuracy});
    },reject,{maximumAge:0,enableHighAccuracy:true,timeout:12000});
  });
}
