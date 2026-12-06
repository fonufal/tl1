import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as core from '../voice-study.mjs';
const source=readFileSync(new URL('../voice-study-ui.mjs',import.meta.url),'utf8');
const script=source.replace(/^import [^\n]+\n/,'')
 .replace("await import('./firebase.js')",'__stubApi');
function setup({pilot=false,pause=false,legacy=false}={}){
 const hooks=new Map(),values=new Map(),written=[],dialogs=[];
 const key=pilot?'tl1-pilot:':'',uid='a';
 if(pause)values.set(key+'tl1-voice-consent-v2:'+uid,'no');
 const localStorage={get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,
  setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const make=()=>({hidden:true,textContent:'',children:[],append(el){this.children.push(el)},replaceChildren(...els){this.children=els}});
 const nodes=new Map();
 const document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)},createElement:make};
 const account={uid,emailVerified:true,getIdTokenResult:async()=>({claims:{email_verified:true},signInProvider:'google.com'})};
 const ctrl={guest:false,revoked:false},navigator={onLine:true};let refresh;
 const api={auth:{currentUser:account},watchAuth(cb){refresh=cb;void cb(account)},context:async()=>{if(ctrl.revoked)throw Error('Stop');return{
  uid,isStudent:true,config:{pilotOnly:pilot,voiceStudyEnabled:true,pilotUntil:{toMillis:()=>Date.now()+5000}}}},
  ownStudy:async()=>written.slice(),saveStudySession:async row=>{written.push(row);return true}};
 const win={TL1_CONCEPTS:[{id:'signo',unit:'u1',title:'Signo'}],TL1VoiceStudy:{namespace:pilot?'pilot':'production',
  useAccount(){},readLegacy:()=>legacy?{ratings:{signo:'rever'}}:{}},addEventListener:(k,v)=>hooks.set(k,v)};
 let allow=false,serial=0;
 vm.runInNewContext(script,{...core,document,window:win,localStorage,navigator,location:{pathname:pilot?'/tl1/_piloto-tl1/voz-alta-preview.html':'/tl1/voz-alta-preview.html'},
  __stubApi:api,clearTimeout(){},setTimeout(){},
  confirm(text){dialogs.push(text);return allow},crypto:{randomUUID:()=>String(++serial)}});
 return {api,refresh,ctrl,navigator,written,dialogs,values,allow:()=>{allow=true},get:id=>document.getElementById(id),
  rate:()=>hooks.get('tl1-study-rating')({detail:{unit:'u1',concept:'signo',rating:'consegui'}}),
  emit:name=>hooks.get(name)?.()};
}
const settle=()=>new Promise(ok=>setImmediate(ok));
test('new authorized ratings sync without a click and local-only choice is preserved',async()=>{
 const active=setup(),paused=setup({pause:true});await settle();
 active.rate();paused.rate();await settle();
 assert.equal(active.written.length,1);assert.equal(paused.written.length,0);
 assert.equal(active.dialogs.length,0);assert.equal(paused.dialogs.length,0);
 assert.equal(active.written[0].origin,'portal-study');
 assert.match(paused.get('study-sync-opt').textContent,/Retomar/);
});
test('pilot queues after connection loss and never claims server history while offline',async()=>{
 const h=setup({pilot:true});await settle();
 assert.equal(h.get('study-server-history').hidden,false);
 h.navigator.onLine=false;h.rate();await settle();
 assert.equal(h.written.length,0);assert.equal(h.get('study-server-history').hidden,true);
 assert.match(h.get('study-sync-status').textContent,/Sem conexão/);
 assert.ok([...h.values.keys()].some(x=>x.startsWith('tl1-pilot:tl1-voice-pending-v2:')));
 h.navigator.onLine=true;h.emit('online');await settle();
 assert.equal(h.written.length,1);
 h.ctrl.revoked=true;h.emit('focus');await settle();
 assert.equal(h.get('study-server-history').hidden,true);
 h.rate();await settle();assert.equal(h.written.length,1);
});
test('legacy copy still requires separate authorization and preserves its source/date uncertainty',async()=>{
 const h=setup({legacy:true});await settle();
 assert.equal(h.written.length,0);assert.equal(h.get('study-sync-import').hidden,false);
 h.get('study-sync-import').onclick();await settle();
 assert.equal(h.written.length,0);
 h.allow();h.get('study-sync-import').onclick();await settle();
 assert.equal(h.written.length,1);assert.equal(h.written[0].origin,'local-legacy');
 assert.equal(Object.hasOwn(h.written[0],'practicedAt'),false);
 assert.equal(h.get('study-sync-import').hidden,true);
});
