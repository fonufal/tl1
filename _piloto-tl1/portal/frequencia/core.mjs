export const PHASES = ['start', 'end'];
export const STATES = ['unheld', 'open', 'pending', 'present', 'absent', 'cancelled'];
export const TIMES = {start: '1º e 2º tempos', end: '3º e 4º tempos'};
export const LABELS = {unheld:'Não realizada',open:'Aberta',pending:'Em conferência',present:'Presença',absent:'Falta',cancelled:'Cancelada'};

export function localEpoch(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || date<'2003-01-01') throw Error('Data ou horário inválido.');
  const iso = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(+iso) || iso.toISOString().slice(0,10)!==date) throw Error('Data inválida.');
  return Date.parse(`${date}T${time}:00-03:00`);
}

export function windowId(date, phase) {
  if (!PHASES.includes(phase)) throw Error('Etapa inválida.');
  localEpoch(date,'00:00');
  return `${date}-${phase}`;
}

export function schedule(data) {
  const {date, phase, time, minutes, locationId, cancelled=false} = data;
  const id = windowId(date, phase), opensAt = localEpoch(date,time);
  if (!Number.isInteger(minutes)||minutes<1||minutes>60||typeof locationId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(locationId)) throw Error('Duração ou local inválido.');
  return {id,date,phase,opensAt,closesAt:opensAt+minutes*60_000,locationId,cancelled};
}

export function availability(window, serverEpoch) {
  if (!window) return 'unheld';
  if (window.cancelled) return 'cancelled';
  if (![serverEpoch,window.opensAt,window.closesAt].every(Number.isFinite)||window.opensAt>=window.closesAt) return 'unheld';
  return serverEpoch < window.opensAt ? 'early' : serverEpoch >= window.closesAt ? 'expired' : 'open';
}

export function administrative({before, state, reason, window}) {
  if (!window || window.cancelled) throw Error('Encontro não cadastrado ou cancelado.');
  if (!['present','absent'].includes(state)) throw Error('Resultado inválido.');
  const clean=String(reason??'').trim();
  if (!clean||clean.length>500) throw Error('Informe o motivo (1 a 500 caracteres).');
  if (before?.state===state) return null;
  return {state,reason:clean,previous:before?.state??'unheld'};
}

export function totals(rows) {
  const result={present:0,absent:0,pending:0,defined:0};
  for (const r of rows) {
    if (['present','absent','pending'].includes(r.state)) result[r.state]+=2;
  }
  result.defined=result.present+result.absent;
  return result;
}

const csvCell = v => {
  let s=String(v??'');
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
};

export function matrix(records, dates) {
  const hdr=['Estudante','Identificador acadêmico',...dates,'Faltas definidas','Tempos pendentes'];
  const rows=records.map(({name,officialId,history})=>{
    const byDate=new Map();
    for (const h of history) {
      if (!dates.includes(h.date)||!PHASES.includes(h.phase)) continue;
      if (!byDate.has(h.date)) byDate.set(h.date,new Map());
      const phases = byDate.get(h.date);
      if (phases.has(h.phase)) throw Error('Etapa duplicada; conferência necessária antes de exportar.');
      phases.set(h.phase,h.state);
    }
    const states=[...byDate.values()].flatMap(v=>[...v.values()].map(state=>({state})));
    const x=totals(states), cells=dates.map(d=>{
      const v=byDate.get(d);
      if (!v||PHASES.some(p=>!['present','absent'].includes(v.get(p)))) return '';
      return PHASES.filter(p=>v.get(p)==='absent').length*2;
    });
    return [name,officialId,...cells,x.absent,x.pending];
  });
  return '\ufeff'+[hdr,...rows].map(r=>r.map(csvCell).join(';')).join('\r\n')+'\r\n';
}
