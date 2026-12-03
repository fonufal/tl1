// Only canonical IDs and a personal assessment leave this module.
const RATINGS=Object.freeze({rever:'review',parcial:'partial',consegui:'secure'});
export const ratingLabels=Object.freeze({review:'Preciso rever',partial:'Mais ou menos',secure:'Consegui explicar'});
// Exact reserved Pages segment: neither query nor hash can select pilot storage.
export const isVoicePilotPath=pathname=>typeof pathname==='string'&&pathname.split('/').includes('_piloto-tl1');
export const voiceStorageKey=(name,namespace='production')=>{
 if(namespace==='production')return name;
 if(namespace==='pilot')return 'tl1-pilot:'+name;
 throw Error('Namespace de estudo inválido.');
};
const safeId=/^[A-Za-z0-9_-]{1,160}$/;
const canonical=(concepts,concept,unit,rating)=>
  typeof concept==='string'&&safeId.test(concept)&&typeof unit==='string'&&safeId.test(unit)&&
  concepts.get(concept)===unit&&Object.hasOwn(ratingLabels,rating);
export function legacySessions(state,concepts){
 const rows=[];
 for(const [concept,v] of Object.entries(state?.ratings??{})){
  const unit=concepts.get(concept),rating=RATINGS[v];
  if(canonical(concepts,concept,unit,rating))rows.push({id:'legacy-'+concept+'-'+rating,unit,concept,rating,origin:'local-legacy'});
 }
 return rows.sort((a,b)=>a.id.localeCompare(b.id));
}
export function practiceSession(detail,concepts,id,now){
 const {unit,concept}=detail??{},rating=RATINGS[detail?.rating];
 if(!canonical(concepts,concept,unit,rating)||!safeId.test(id)||!Number.isSafeInteger(now)||now<0)return null;
 return {id:'study-'+id,unit,concept,rating,origin:'portal-study',practicedAt:now};
}
export function queue(storage,uid,concepts,namespace='production'){
 if(typeof uid!=='string'||!uid)throw Error('Identidade ausente.');
 const prefix=voiceStorageKey('tl1-voice-pending-v2:',namespace)+encodeURIComponent(uid)+':';
 function valid(row){
  return row&&typeof row.id==='string'&&safeId.test(row.id)&&canonical(concepts,row.concept,row.unit,row.rating)&&
  (row.origin==='local-legacy'&&row.id==='legacy-'+row.concept+'-'+row.rating&&row.practicedAt===undefined||
    row.origin==='portal-study'&&row.id.startsWith('study-')&&Number.isSafeInteger(row.practicedAt)&&row.practicedAt>=0);
 }
 return {
  save(row){
   if(!valid(row))throw Error('Autoavaliação inválida.');
   const {id,unit,concept,rating,origin,practicedAt}=row;
   storage.setItem(prefix+id,JSON.stringify({id,unit,concept,rating,origin,practicedAt}));
  },
  rows(){
   const keys=Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k?.startsWith(prefix)).sort();
   return keys.flatMap(k=>{
    try{const row=JSON.parse(storage.getItem(k));return valid(row)&&k===prefix+row.id?[row]:[]}catch{return []}
   });
  },
  remove(id){storage.removeItem(prefix+id)}
 };
}
export async function flushQueue(pending,stillCurrent,write){
 let confirmed=0;
 for(const row of pending.rows()){
  if(!stillCurrent())break;
  // If confirmation is lost, preserve the SAME id for the next attempt.
  if(await write(row)!==true)break;
  if(!stillCurrent())break;
  pending.remove(row.id);
  confirmed++;
 }
 return confirmed;
}
