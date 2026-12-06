import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.TL1_PLAYWRIGHT ?? 'playwright');
const root=new URL('../../',import.meta.url).pathname;
const fake=`
const branch=new URL(location.href).searchParams.get('fake');
if(branch)sessionStorage.setItem('fixture-mode',branch);
const admin=sessionStorage.getItem('fixture-mode')!=='student';
export const watchAuth=f=>f({uid:'fixture-only'});
export const login=async()=>{},logout=async()=>{};
export const context=async()=>({uid:'fixture-only',admin,activeClassId:admin?null:'a',mainClassId:'a',classes:[{id:'a',label:'Turma fictícia A',term:'Simulação',role:admin?'admin':'student'},{id:'b',label:'Turma fictícia B',term:'Simulação',role:admin?'admin':'historical'}]});
export const loadOwn=async id=>id==='a'?[{date:'2026-12-07',phase:'start',state:'present',origin:'admin'}]:[];
export const loadOffice=async id=>({windows:[{id:'2026-12-07-start',date:'2026-12-07',phase:'start',version:1}],locations:[{id:'sala',name:'Sala fictícia'}],members:[{id:'s',name:'Estudante fictício '+id,officialId:'fixture-id'}]});
export const storeWindow=async()=>true,storeLocation=async()=>true,storeCorrection=async()=>['confirmed-fixture'];
export const registeredHistory=async()=>[],requestReview=async()=>true,reviewRequests=async()=>[{id:'s',reason:'Caso fictício'}];`;
const types={'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.js':'text/javascript'};
const server=createServer(async (req,res)=>{
  const rel=new URL(req.url,'http://localhost').pathname;
  if(rel==='/portal/frequencia/firebase.mjs'){
    res.writeHead(200,{'Content-Type':'text/javascript'});res.end(fake);return;
  }
  try{
    const file=path.resolve(root,'.'+rel);
    if (!file.startsWith(path.resolve(root)+path.sep)) throw Error('outside');
    const bytes=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream'});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/portal/frequencia/candidata.html';
let browser;
test.after(async()=>{await browser?.close();server.close();});
browser=await chromium.launch({executablePath:process.env.TL1_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
test('Candidato docente em Chromium: troca de turma, conferência e recibo administrativo',async()=>{
  const p=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.locator('#member').waitFor();
  await p.locator('#turma').selectOption('b');
  await p.getByText('Estudante fictício b',{exact:true}).waitFor({state:'attached'});
  await p.locator('#pendencias-form button[type=submit]').click();
  await p.getByText('Estudante fictício b · Aguardando conferência · Caso fictício',{exact:true}).waitFor();
  await p.locator('#motivo').fill('Motivo de fixture');
  await p.locator('#correcao-form button[type=submit]').click();
  await p.getByText('Resultado confirmado pelo servidor.',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await p.close();
});
test('Candidato discente em Chromium móvel simulado: apenas histórico e pedido pessoal',async()=>{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url+'?fake=student');
  await p.getByText('07/12/2026 · 1º e 2º tempos · Presença (administrativo)',{exact:true}).waitFor();
  assert.equal(await p.locator('#correcao-form').count(),0);
  await p.locator('#review-date').fill('2026-12-07');
  await p.locator('#review-reason').fill('Razão fictícia');
  await p.locator('#review-form button[type=submit]').click();
  await p.getByText('Solicitação confirmada. Ela não é comprovante de presença.',{exact:true}).waitFor();
  assert.equal(await p.locator('#turma').count(),0);
  await p.getByRole('link',{name:'Turma fictícia B · Simulação'}).click();
  await p.getByText('Nenhum registro confirmado para esta turma.',{exact:true}).waitFor();
  assert.equal(await p.locator('#review-form').count(),0);
  assert.deepEqual(errors,[]);
  await p.close();
});
