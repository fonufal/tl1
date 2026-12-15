// Shared slot model. All dates refer to Maceió; no student data.
function bookingSlots(config,now){
 const day=86400000, duration=900000, from=Date.parse(config.startDate+'T00:00:00-03:00'), to=Date.parse(config.endDate+'T00:00:00-03:00')+day;
 if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from||to-from>370*day)throw Error('Período inválido.');
 if(new Date(from-3*3600000).toISOString().slice(0,10)!==config.startDate||new Date(to-day-3*3600000).toISOString().slice(0,10)!==config.endDate)throw Error('Data inválida.');
 const horizon=config.horizonDays??28;if(!Number.isInteger(horizon)||horizon<1||horizon>60)throw Error('Horizonte inválido.');
 const limit=Math.min(to,now+horizon*day),start=Math.max(from,Math.floor((now-3*3600000)/day)*day+3*3600000);
 const out=[];
 for(let d=start;d<limit;d+=day){
  const local=new Date(d-3*3600000),date=local.toISOString().slice(0,10);
  if(![1,4].includes(local.getUTCDay())||(config.blockedDates||[]).includes(date))continue;
  for(let i=0;i<8;i++){
   const t=d+17*3600000+i*duration;if(t<=now||t+duration>to||t>limit)continue;
   out.push({start:new Date(t).toISOString(),end:new Date(t+duration).toISOString(),date,time:'17:00'});
   out[out.length-1].time=new Date(t-3*3600000).toISOString().slice(11,16);
  }
 }
 return out;
}
function slotAvailable(slot,busy){const s=Date.parse(slot.start),e=Date.parse(slot.end);return busy.every(x=>Number.isFinite(Date.parse(x.start))&&Number.isFinite(Date.parse(x.end))&&!(Date.parse(x.start)<e&&Date.parse(x.end)>s))}
function exactSlot(config,now,start){return bookingSlots(config,now).find(x=>x.start===start)||null}
function bookingMode(mode){if(!['virtual','presencial'].includes(mode))throw Error('Modalidade inválida.');return mode}
