import {availability, PHASES, windowId} from '../core.mjs';

export function perimeter(place, point) {
  for (const p of [place,point]) {
    if (!p || ![p.latitude,p.longitude].every(Number.isFinite) ||
        Math.abs(p.latitude)>90 || Math.abs(p.longitude)>180) return 'inconclusive';
  }
  if (!Number.isFinite(point.accuracy)||point.accuracy<=0 ||
      !Number.isFinite(place.radius)||place.radius<1||place.radius>500) return 'inconclusive';
  const rad=x=>x*Math.PI/180;
  const h=Math.sin(rad(point.latitude-place.latitude)/2)**2 +
    Math.cos(rad(place.latitude))*Math.cos(rad(point.latitude))*Math.sin(rad(point.longitude-place.longitude)/2)**2;
  const distance=2*6371008.8*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  return distance+point.accuracy<=place.radius?'compatible':
    distance-point.accuracy>place.radius?'outside':'inconclusive';
}

// Server-only policy: inject verified Firebase identity, a trustworthy clock and a
// database transaction that reads live config, active membership, window and location.
export function decide({phase, now, identity, config, membership, window, place, existing, point}) {
  if (!PHASES.includes(phase) || !Number.isSafeInteger(now)) return {status:'unavailable'};
  if (!identity?.uid || identity.provider!=='google.com'||identity.emailVerified!==true) return {status:'unauthorized'};
  if (config?.enabled!==true || config.pilotOnly!==true || config.automaticQrPilot!==true ||
      !Number.isSafeInteger(config.pilotUntil)||now>=config.pilotUntil) return {status:'unavailable'};
  if (membership?.uid!==identity.uid || membership.active!==true ||
      membership.term!==config.activeTerm || !Array.isArray(config.classIds) ||
      !config.classIds.includes(membership.classId)) return {status:'unauthorized'};
  let id;
  try { id=windowId(window?.date,phase); } catch {return {status:'unheld'};}
  if (window?.phase!==phase || window.id!==id || window.classId!==membership.classId) return {status:'unheld'};
  const state=availability(window,now);
  if (state==='cancelled'||state==='unheld') return {status:state};
  if (existing) return {status:'already'};
  if (state!=='open') return {status:state};
  if (point===undefined) return {status:'ready'};
  if (place?.id!==window.locationId||place?.classId!==membership.classId||
      place.version!==window.locationVersion || !Number.isInteger(place.version)) return {status:'unavailable'};
  const spatial=perimeter(place,point);
  if(spatial!=='compatible') return {status:spatial};
  return {status:'write',record:{windowId:id,date:window.date,phase,state:'present',
    times:2,origin:'qr',classId:membership.classId,uid:identity.uid,confirmedAt:now}};
}
