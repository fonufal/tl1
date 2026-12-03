// Browser fixture of the approved entry, same-origin normal/pilot paths, no real Firebase.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=fileURLToPath(new URL('../../../',import.meta.url));
const dbStub=`
 const u={uid:'synthetic',emailVerified:true,getIdTokenResult:async()=>({claims:{email_verified:true},signInProvider:'google.com'})};
 const pilot=location.pathname.split('/').includes('_piloto-tl1');
 export const auth={currentUser:u};
 export function watchAuth(fn){void fn(u)}
 export const login=async()=>{};
 export const logout=async()=>{};
 export async function context(){
  if(window.__denyPilot && pilot)throw Error('revoked');
  return {uid:u.uid,isStudent:true,config:{voiceStudyEnabled:true,pilotOnly:pilot,pilotUntil:{toMillis:()=>Date.now()+300000}}};
 }
 export async function ownStudy(){return []}
 export async function saveStudySession(){return true}
`;
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const relative=pathname.replace(/^\/(?:_piloto-tl1\/)?/,'');
  if(relative==='portal/live/firebase.js'){res.setHeader('Content-Type','text/javascript');return res.end(dbStub)}
  const target=resolve(dir,relative);
  if(!target.startsWith(resolve(dir)+sep))throw Error('invalid path');
  res.setHeader('Content-Type',types[extname(target)]||'text/plain');
  res.end(await readFile(target));
 }catch{res.statusCode=404;res.end()}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 const ctx=await browser.newContext();
 await ctx.addInitScript(()=>{
  if(localStorage.getItem('fixture')==='done')return;
  const study={sessions:27,ratings:{signo:'rever'},units:{},recent:[]};
  localStorage.setItem('tl1-study-v1',JSON.stringify(study));
  localStorage.setItem('tl1-study-v1:synthetic',JSON.stringify(study));
  localStorage.setItem('tl1-voice-consent-v2:synthetic','yes');
  localStorage.setItem('tl1-voice-imported-v2:synthetic','yes');
  localStorage.setItem('tl1-voice-legacy-claim-v2','synthetic');
  localStorage.setItem('fixture','done');
 });
 const normal=await ctx.newPage();
 await normal.goto(base+'/voz-alta-preview.html#estudo');
 await normal.getByText('Histórico da conta conferido.',{exact:false}).waitFor({state:'attached'});
 assert.match(await normal.locator('#study-stats').textContent(),/27/);
 assert.match(await normal.locator('#study-sync-opt').textContent(),/Pausar/);
 const original=await normal.evaluate(()=>[...Object.entries(localStorage)].sort());
 const pilot=await ctx.newPage();
 await pilot.goto(base+'/_piloto-tl1/voz-alta-preview.html#estudo');
 await pilot.getByText('Histórico da conta conferido.',{exact:false}).waitFor({state:'attached'});
 assert.doesNotMatch(await pilot.locator('#study-stats').textContent(),/27/);
 assert.match(await pilot.locator('#study-sync-opt').textContent(),/Sincronizar próximas/);
 assert.equal(await pilot.locator('#study-sync-import').evaluate(el=>el.hidden),true);
 pilot.on('dialog',d=>d.accept());
 await pilot.locator('#study-sync-opt').evaluate(b=>b.click());
 assert.equal(await pilot.evaluate(()=>localStorage.getItem('tl1-pilot:tl1-voice-consent-v2:synthetic')),'yes');
 await pilot.evaluate(()=>{window.__denyPilot=true;window.dispatchEvent(new Event('focus'))});
 await pilot.getByText('Histórico vinculado indisponível neste piloto.',{exact:false}).waitFor({state:'attached'});
 assert.equal(await pilot.locator('#study-server-history').evaluate(el=>el.hidden),true);
 assert.equal(await pilot.locator('#study-sync-opt').evaluate(el=>el.hidden),true);
 for(const [k,v] of original)assert.equal(await normal.evaluate(k=>localStorage.getItem(k),k),v,k);
 console.log('Dois caminhos reais no mesmo Chromium: legado, conta, consentimento, revogação e retorno separados; Firebase simulado.');
}finally{
 await browser?.close();
 await new Promise(ok=>server.close(ok));
}
