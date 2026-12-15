import {decide} from './check-in.mjs';

// Institutional port, deliberately not deployed. authenticate verifies the Firebase
// ID token (including revocation), never a client-supplied UID/email. transact must
// run its callback in a serializable Firestore transaction, choose the active class
// from the UID, and read live config, phase, private place and current history by
// UID + window. load receives no coordinates; its context must be re-read on retries.
// write performs create-if-absent (never overwrite a result), with server clock and
// an audit record in the same transaction. readReceipt must perform a fresh trusted
// read and return only the receipt fields after commit, not a client/cache echo.
export function institutionalQr({authenticate,transact,readReceipt,clock}) {
  return async function run({token,phase,point}) {
    let identity;
    try {
      if (typeof token!=='string'||!token) return {status:'unauthorized'};
      identity=await authenticate(token);
    } catch { return {status:'unauthorized'}; }
    try {
      const result=await transact(async ({load,write})=>{
        const now=clock(), snapshot=await load({uid:identity.uid,phase,now});
        if(!snapshot)return {status:'unauthorized'};
        const decision=decide({...snapshot,phase,identity,now,point});
        if(decision.status==='write'){
          await write(decision.record);
          return {status:'confirmed',key:decision.record.windowId,classId:decision.record.classId};
        }
        if(decision.status==='already'){
          return snapshot.existing?.state==='present' && snapshot.existing.origin==='qr' ?
            {status:'already',key:snapshot.window.id,classId:snapshot.membership.classId} : {status:'unavailable'};
        }
        return decision;
      });
      if(!result.key) return {status:result.status};
      const source=await readReceipt({uid:identity.uid,classId:result.classId,windowId:result.key});
      if(source?.uid!==identity.uid || source.classId!==result.classId || source.windowId!==result.key || source.phase!==phase ||
        source.state!=='present'||source.origin!=='qr'||source.times!==2||!Number.isSafeInteger(source.confirmedAt)) {
        return {status:'error'};
      }
      const {windowId,date,state,origin,times,confirmedAt}=source;
      return {status:result.status,receipt:{windowId,date,phase,state,origin,times,confirmedAt}};
    } catch {return {status:'error'};} // No raw provider errors or position in logs.
  };
}
