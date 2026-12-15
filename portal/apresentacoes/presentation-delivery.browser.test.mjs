// Teste local da interface candidata: npm install playwright-core; TL1_CHROMIUM=/path/chromium node <este arquivo>.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
assert.ok(process.env.TL1_CHROMIUM);
const fake=String.raw`
 import {restrictedLink,activityInput} from './presentation-core.mjs';
 const admin=new URLSearchParams(location.search).has('docente');
 const all=[{id:'a',role:'admin',term:'demonstracao',label:'Turma A'},{id:'b',role:'admin',term:'demonstracao',label:'Turma B'},{id:'old',role:'admin',term:'anterior',status:'archived',label:'Turma arquivada'}];
 const classes=admin?all:[{...all[0],role:'student'}];
 const row={id:'atividade',name:'Trabalho fictício',mode:'individual',kind:'delivery',published:true,format:'pdf',seconds:180,ratingSeconds:30,peer:false,scope:['a','b'],date:'2027-05-10',instructions:'Entregar o PDF.'};
 let own=null;
 export const watchAuth=cb=>queueMicrotask(()=>cb({uid:'ficticio'}));
 export const presentationContext=async()=>({admin,classes,config:{activeTerm:'demonstracao',peerPrivateViewerEnabled:true},activeClassId:admin?null:'a',roles:{}});
 export const activities=async()=>[row];
 export const topics=async()=>[{id:'tema',label:'Tema fictício',taken:true,position:0}];
 export const ownClaim=async()=>({topicId:'tema'});
 export const ownSubmission=async()=>own;
 export const saveActivity=async(scope,input)=>{activityInput(input);window.__tl1Scope=scope;return row.id;};
 export async function submit(c,a,t,x){
  if(x.destination==='drive'){if(!x.confirmRestricted)throw Error('Compartilhamento não confirmado.');restrictedLink(x.link,x.format);}
  own={destination:x.destination,reference:x.reference};
  return own;
 }
`;
const peerFake=String.raw`
 const saved=()=>JSON.parse(sessionStorage.getItem('peer-scores')||'{}');
 const items=()=>[{id:'pdf',submission:{destination:'drive',format:'pdf',link:'https://drive.google.com/file/d/PRIVADO/view'}},{id:'video',submission:{destination:'external',format:'link',link:'https://youtu.be/abcdefghijk'}}].map(r=>{const score=saved()[r.id];return {...r,score:score?{...score,submittedAt:{toDate:()=>new Date(score.submittedAt)}}:undefined}});
 export async function ownPeers(){const scores=saved();return {state:{phase:'open'},activity:{name:'Trabalho fictício',instructions:'Critérios de avaliação'},delivered:true,active:true,assignment:{targets:['pdf','video']},items:items(),progress:{given:Object.keys(scores).length,required:2,complete:Object.keys(scores).length===2}}}
 export async function scorePeer(c,a,t,grade,note){const scores=saved();scores[t]={grade,note,submittedAt:'2026-12-15T15:00:00Z'};sessionStorage.setItem('peer-scores',JSON.stringify(scores));return scores[t]}
`;
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,'http://127.0.0.1').pathname,f=resolve(root,'.'+p);assert.ok(f.startsWith(root+sep));
  const body=f.endsWith('/presentation-firebase.js')?fake:f.endsWith('/peer-store.mjs')?peerFake:f.endsWith('/files-bridge.mjs')?'export async function openPrivateFiles(action,data){window.__tl1FileAction={action,data}}':await readFile(f);
  res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end();}
});
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const host='127.0.0.1:'+server.address().port,url='http://'+host+'/portal/apresentacoes/live.html';
 browser=await chromium.launch({executablePath:process.env.TL1_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const desktop=await browser.newPage({viewport:{width:1440,height:900}}),phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 for(const p of [desktop,phone]){p.setDefaultTimeout(10000);await p.route('**/*',r=>new URL(r.request().url()).host===host?r.continue():r.abort());}
 await desktop.goto(url+'?docente#edit/a/new');
 const select=desktop.locator('select[name=scope]'); await select.waitFor();
 assert.equal(await select.inputValue(),'TODAS');
 assert.deepEqual(await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['TODAS','a','b']);
 await desktop.locator('input[name=name]').fill('Entrega fictícia');
 await desktop.locator('select[name=kind]').selectOption('delivery');
 await desktop.locator('input[name=peer]').uncheck();
 await desktop.locator('input[name=date]').fill('2027-05-10');
 await desktop.locator('textarea[name=instructions]').fill('PDF.');
 await desktop.locator('textarea[name=topics]').fill('Tema');
 await desktop.getByRole('button',{name:'Salvar atividade ↗',exact:true}).click();
 await desktop.waitForFunction(()=>Array.isArray(window.__tl1Scope));
 assert.deepEqual(await desktop.evaluate(()=>window.__tl1Scope),['a','b']);

 await phone.goto(url+'#submit/a/atividade');
 await phone.getByRole('link',{name:'Abrir Drive em outra aba ↗',exact:true}).waitFor();
 await phone.locator('input[name=link]').fill('https://docs.google.com/document/d/EXEMPLO/edit');
 await phone.locator('input[name=restricted]').check();
 await phone.getByRole('button',{name:'Registrar entrega ↗',exact:true}).click();
 await phone.getByText('Use o arquivo do Drive ou Docs; entregas no SIGAA usam referência separada.',{exact:true}).waitFor();
 await phone.locator('input[name=link]').fill('https://drive.google.com/file/d/EXEMPLO/view');
 await phone.getByRole('button',{name:'Registrar entrega ↗',exact:true}).click();
 await phone.getByText('O portal registrou a referência; o arquivo permanece no Drive.',{exact:true}).waitFor();

 await phone.reload();
 await phone.locator('#destination').selectOption('sigaa');
 await phone.getByRole('link',{name:'Abrir SIGAA em outra aba ↗',exact:true}).waitFor();
 assert.equal(await phone.locator('input[name=link]').isDisabled(),true);
 await phone.locator('input[name=reference]').fill('RECIBO-DE-TESTE');
 await phone.getByRole('button',{name:'Registrar entrega ↗',exact:true}).click();
 await phone.getByText('O portal registrou a referência; o arquivo permanece no SIGAA.',{exact:true}).waitFor();
 console.log('Apresentações: TODAS padrão, cópia A/B, PDF Drive restrito e recibo SIGAA (adaptador sintético).');

 await phone.goto(url+'#peer/a/atividade');
 await phone.getByRole('button',{name:'Abrir PDF privado ↗',exact:true}).waitFor();
 assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'A tela de avaliação excede o viewport móvel');
 assert.equal(await phone.locator('a[href*="drive.google.com/file"]').count(),0);
 await phone.getByRole('button',{name:'Abrir PDF privado ↗',exact:true}).click();
 await phone.waitForFunction(()=>window.__tl1FileAction?.action==='peer-view');
 assert.deepEqual(await phone.evaluate(()=>window.__tl1FileAction.data),{classId:'a',activityId:'atividade',topicId:'pdf'});
 assert.equal(await phone.getByRole('link',{name:'Abrir material externo ↗'}).getAttribute('referrerpolicy'),'no-referrer');
 await phone.locator('#peer-score-0 [name=grade]').fill('8.5');
 await phone.locator('#peer-score-0 [name=note]').fill('Comentário fictício');
 phone.once('dialog',d=>d.accept());
 await phone.locator('#peer-score-0 button[type=submit]').click();
 await phone.getByText('Avaliação registrada — 8.5 / 10',{exact:true}).waitFor();
 await phone.getByText('Seu comentário: Comentário fictício',{exact:true}).waitFor();
 assert.equal(await phone.locator('#peer-score-0').count(),0);
 await phone.reload();
 await phone.getByText('Avaliação registrada — 8.5 / 10',{exact:true}).waitFor();
 await phone.getByText('Seu comentário: Comentário fictício',{exact:true}).waitFor();
 await phone.getByText(/Registro confirmado no servidor/).waitFor();
 await phone.getByText('1 / 2 avaliações concluídas',{exact:true}).waitFor();
 console.log('Pares: PDF sem link Drive, ação protegida, link externo sem referenciador e recibo persistente com nota e comentário (fixture).');

}finally{
 if(browser)await browser.close();
 if(server.listening)await new Promise(r=>server.close(r));
}
