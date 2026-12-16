import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../arquivos/PublicDriveDelivery.gs',import.meta.url),'utf8');
const cls='c1',act='a1',topic='t1',link='https://drive.google.com/file/d/1234567890abcdef/view';
const hash='a'.repeat(64), stamp='2026-12-16T00:00:00.000Z';
const root=['portalV2Classes',cls,'presentationActivities',act].join('/');
const submission=root+'/submissions/'+topic, score=root+'/peerScores/peer/items/'+topic;
function harness(){
 const docs=new Map(), writes=[], state={failure:null,hash,network:false,enabled:true};
 const future=new Date(Date.now()+6e5).toISOString();
 docs.set(root,{published:true,kind:'delivery',format:'pdf',mode:'individual',peerReviewCount:1,deadline:future,peerDeadline:future});
 docs.set(root+'/claims/student',{topicId:topic});
 docs.set(root+'/reservations/'+topic,{status:'active',owner:'student'});
 docs.set(root+'/peerState/current',{phase:'open',accessVerified:true});
 docs.set(root+'/peerAssignments/peer',{targets:[topic],ownTopic:'t2'});
 const apis=runInNewContext(code+"\n;({previewPublicDrive,registerPublicDrive,readPublicPeerPdf,scorePublicPeer})",{
  config_:()=>({classIds:[cls]}),
  identify_:(_c,t)=>{if(!['student','peer','unrelated'].includes(t))throw Error('Denied');return {uid:t}},
  portal_:()=>({publicDrivePdfEnabled:state.enabled,presentationsEnabled:true,peerDeliveryEnabled:true,peerPrivateViewerEnabled:true}),
  student_:(_c,_t,who)=>{if(who.uid==='unrelated')throw Error('Denied')},validKey:x=>typeof x==='string'&&x.length>0,
  get_:(_c,_t,k)=>docs.get(k.join('/'))||null,
  drivePdfLink_:raw=>{if(raw!==link)throw Error('LINK_INVALIDO');return {link}},
  drivePdfServerVerify_:(url,expected,withBytes)=>{
   if(url!==link)throw Error('LINK_INVALIDO');
   if(state.failure)throw Error(state.failure);
   if(expected&&expected.sha256!==state.hash)throw Error('ARQUIVO_ALTERADO');
   const receipt={link,fileId:'1234567890abcdef',sha256:state.hash,source:'drive-sha256',size:100,version:'1'};
   return withBytes?{receipt,bytes:[37,80,68,70,45]}:receipt;
  },
  write_:(_c,path,data,key,create)=>({path:path.join('/'),data,key,create}),
  commit_:(_c,actor,operations)=>{
   assert.equal(actor,'a.b.c');
   for(const {path,data,key,create} of operations){
    assert.equal(create,true);
    if(docs.has(path))throw Error('Existing');
    docs.set(path,{...data,[key]:stamp});writes.push(path);
   }
   if(state.network)throw Error('Response lost');
  },
  PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'synthetic'})},
  UrlFetchApp:{fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify({user_id:'tl1-public-drive-service-v1',id_token:'a.b.c'})})},
  Utilities:{newBlob:()=>({getDataAsString:()=>JSON.stringify({sub:'tl1-public-drive-service-v1',exp:Date.now()/1000+120,iss:'https://securetoken.google.com/undefined',firebase:{sign_in_provider:'custom'},tl1_public_drive_service:true})}),base64Encode:()=> 'JVBERi0=',base64DecodeWebSafe:()=>[]}
 });
 return {apis,docs,writes,state};
}
test('submission verifies hash again, stamps receipt, and retries idempotently after response loss',()=>{
 const {apis,docs,writes,state}=harness(), args=['student',cls,act,topic,link];
 const pre=apis.previewPublicDrive(...args);
 assert.equal(pre.sha256,hash);
 state.hash='b'.repeat(64);
 assert.equal(apis.registerPublicDrive(...args,pre.sha256).confirmed,false);
 assert.equal(docs.has(submission),false);
 state.hash=hash;state.network=true;
 assert.equal(apis.registerPublicDrive(...args,pre.sha256).submittedAt,stamp);
 assert.equal(apis.registerPublicDrive(...args,pre.sha256).submittedAt,stamp);
 assert.deepEqual(writes,[submission]);
 assert.equal(docs.get(submission).submittedBy,'student');
});
test('viewer and scorer deny unrelated users, changed/revoked PDF and closed activity',()=>{
 const {apis,docs,writes,state}=harness();
 assert.equal(apis.registerPublicDrive('student',cls,act,topic,link,hash).confirmed,true);
 assert.equal(apis.readPublicPeerPdf('unrelated',cls,act,topic).confirmed,false);
 assert.equal(apis.readPublicPeerPdf('student',cls,act,topic).confirmed,false);
 assert.equal(apis.readPublicPeerPdf('peer',cls,act,topic).pdf,'JVBERi0=');
 state.failure='ACESSO_NAO_CONFIRMADO';
 assert.equal(apis.scorePublicPeer('peer',cls,act,topic,7,'ok').confirmed,false);
 state.failure=null;state.hash='b'.repeat(64);
 assert.equal(apis.readPublicPeerPdf('peer',cls,act,topic).confirmed,false);
 assert.equal(apis.scorePublicPeer('peer',cls,act,topic,7,'ok').confirmed,false);
 assert.equal(docs.has(score),false);
 state.hash=hash;
 const r=apis.scorePublicPeer('peer',cls,act,topic,7,'ok');
 assert.equal(r.submittedAt,stamp);
 assert.equal(apis.scorePublicPeer('peer',cls,act,topic,7,'ok').submittedAt,stamp);
 assert.equal(apis.scorePublicPeer('peer',cls,act,topic,9,'not same').confirmed,false);
 docs.get(root+'/peerState/current').phase='closed';
 assert.equal(apis.readPublicPeerPdf('peer',cls,act,topic).confirmed,false);
 assert.deepEqual(writes,[submission,score]);
});
test('service feature, unauthorized reservation and invalid or expired deadlines fail closed',()=>{
 const {apis,docs,state,writes}=harness(),args=['student',cls,act,topic,link];
 state.enabled=false;
 assert.equal(apis.previewPublicDrive(...args).confirmed,false);
 state.enabled=true;
 assert.equal(apis.previewPublicDrive('student',cls,act,'not-assigned',link).confirmed,false);
 for(const deadline of [undefined,'bad','2000-01-01T00:00:00Z']){
  docs.get(root).deadline=deadline;
  assert.equal(apis.previewPublicDrive(...args).confirmed,false);
  assert.equal(apis.registerPublicDrive(...args,hash).confirmed,false);
 }
 assert.deepEqual(writes,[]);
});
