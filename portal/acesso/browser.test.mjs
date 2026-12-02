import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,extname} from 'node:path';
const {chromium,devices}=createRequire(import.meta.url)('playwright');
const root=process.cwd();
const server=createServer(async(req,res)=>{
 try{
  const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!p.startsWith(root+'/')||!(p.includes('/portal/')||p.endsWith('/voz-alta.html')))throw Error();
  if(p.endsWith('/portal/live/firebase.js')){
   res.setHeader('content-type','text/javascript');
   return res.end(`let state, fn;
   export const auth={currentUser:null};
   export const watchAuth=f=>{fn=f;f(null)};
   export const logout=()=>{auth.currentUser=null;fn(null)};
   export const login=()=>{state=new URLSearchParams(location.search).get('role');auth.currentUser={uid:state};fn(auth.currentUser)};
   export async function context(){if(state==='blocked')throw Error('Vínculo ausente.');
    return {admin:state==='admin',classes:[{id:'c1',label:'Turma fictícia',term:'demo',role:'student',name:'<img src=x onerror=alert(1)>',scopes:[],courseLinks:[{title:'Teste inseguro',url:'javascript:alert(1)'}]}],config:{}}}
   export const publishedNotices=()=>[{title:'Aviso sintético',body:'Fixture'}];
   export const publishNotice=()=>Promise.resolve();
   export const inspectRoster=()=>Promise.resolve({});
   export const addRoster=()=>Promise.resolve({});
   `);
  }
  const full=req.url.split('?')[0].endsWith('/')?resolve(p,'index.html'):p;
  const types={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
  res.setHeader('content-type',types[extname(full)]||'text/plain');
  res.end(await readFile(full));
 }catch{res.statusCode=404;res.end('Not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 for(const [label,options,role] of [['desktop',{viewport:{width:1440,height:900}},'admin'],['mobile Chromium',devices['Pixel 7'],'student'],['mobile Chromium menor',{viewport:{width:320,height:660},isMobile:true,hasTouch:true},'blocked']]){
  const ua=await browser.newContext(options),p=await ua.newPage();
  await p.goto('http://127.0.0.1:'+server.address().port+'/portal/acesso/?role='+role+'#admin');
  const btn=p.getByRole('button',{name:/Entrar com Google/i});
  await btn.click();
  if(role==='blocked'){
   await p.getByText('Vínculo ausente.').waitFor();
   assert.equal(await p.locator('#private').isVisible(),false);
  }else{
   await p.locator('#private').waitFor();
   assert.equal(await p.locator('#admin').isVisible(),role==='admin');
   assert.equal(await p.locator('#student-greeting img').count(),0);
   if(role==='student'){
    await p.getByRole('link',{name:/Curso e leituras/i}).first().click();
    assert.equal(await p.getByText('Teste inseguro').count(),0);
   }
   const usable=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
   assert.equal(usable,true);
   await p.getByRole('button',{name:'Sair',exact:true}).click();
   assert.equal(await p.locator('#private').isVisible(),false);
   assert.equal(await p.locator('#student-greeting').textContent(),'');
  }
  console.log('OK:',label,role,'(fixture; sem Firebase real)');
  await ua.close();
 }
} finally {await browser.close();server.close()}
