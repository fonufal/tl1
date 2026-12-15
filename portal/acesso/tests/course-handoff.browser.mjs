import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)('playwright');
const src=new URL('../',import.meta.url);
const fixture={term:'2026.2',lessonId:'encontro-09',scope:'c1',date:'2026-11-20',completedTime:'10:30',state:'ministrada',unit:'Sintaxe',title:'Aula anterior fictícia',description:'Texto anterior.',readings:[],pdfId:'fixture_A_PDF_1234567890',originalId:'',revision:5};
const ready={...fixture,title:'Aula revista fictícia',description:'Testando a versão nova.',pdfId:'fixture_A2_PDF_1234567890'};
delete ready.revision;
const api=`
const fixture=${JSON.stringify(fixture)};
const calls={writes:0,published:0}; window.courseFixture=calls;
let current=fixture;
export const listCourseLessons=async()=>[];
export const listCourseDrafts=async()=>[current];
export async function findCourseDraftForImport(profile,row){
 if(!profile.admin)throw Error('Área exclusiva do docente.');
 return row.lessonId===current.lessonId&&row.term===current.term&&row.scope===current.scope?current:null;
}
export async function saveCourseDraft(profile,row,expected){
 calls.writes++;calls.expected=expected;
 if(expected!==current.revision)throw Error('Revisão divergente.');
 current={...row,revision:expected+1};return current;
}
export async function publishCourseDraft(profile,params){
 if(params.draft.revision!==6||!params.aclConfirmed||params.targetIds.join()!=='c1')throw Error('Confirmações não verificadas.');
 calls.published++;return {published:['c1'],preserved:[]};
}
`;
const html=`
<meta charset="utf-8"><script type="module">
import {renderCourseAdmin} from './course-ui.mjs';
const classes=['c1','c2'].map(id=>({id,term:'2026.2',role:'admin',label:id==='c1'?'Turma A':'Turma B'}));
renderCourseAdmin(document.querySelector('main'),{profile:{uid:'fixture',admin:true,config:{courseLessonsEnabled:true,courseManualAclAllowed:true},classes}});
</script><main></main>`;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('content-type','text/html');return res.end(html);}
  res.setHeader('content-type','text/javascript');
  if(path==='/course-api.mjs')return res.end(api);
  if(path==='/live/files-bridge.mjs')return res.end('export const openPrivateFiles=()=>{throw Error("Serviço indisponível no fixture")};');
  if(!['/course-ui.mjs','/course-core.mjs'].includes(path))throw Error();
  res.end(await readFile(new URL('.'+path,src)));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 for(const [label, options] of [['desktop',{}],['mobile Chromium emulado',devices['Pixel 7']]]){
  const page=await browser.newPage(options);
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.getByText('Curso e leituras: registro das aulas',{exact:true}).click();
  const scope=page.locator('form select').nth(2);
  assert.equal(await scope.inputValue(),'TODAS');
  await page.getByLabel('Importar metadados JSON', {exact:false}).fill(JSON.stringify(ready));
  await page.getByRole('button',{name:'Preencher com JSON',exact:true}).click();
  await page.getByText(/Importação preparada sobre a revisão 5/).waitFor();
  assert.equal(await scope.inputValue(),'c1');
  assert.equal(await page.getByLabel('Título',{exact:true}).inputValue(),ready.title);
  assert.equal(await page.getByRole('button',{name:'Publicar nas turmas marcadas'}).isVisible(),false);
  assert.equal(await page.evaluate(()=>window.courseFixture.writes),0);
  await page.getByRole('button',{name:'Salvar rascunho',exact:true}).click();
  await page.getByText(/Rascunho salvo e confirmado/).waitFor();
  assert.equal(await page.evaluate(()=>window.courseFixture.expected),5);
  assert.equal(await page.getByRole('checkbox',{name:'Turma A',exact:true}).isChecked(),true);
  assert.equal(await page.getByRole('checkbox',{name:'Turma B',exact:true}).count(),0);
  const pub=page.getByRole('button',{name:'Publicar nas turmas marcadas'});
  await pub.click();
  await page.getByText('Confirme a publicação do rascunho salvo.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.courseFixture.published),0);
  await page.getByLabel('Conferi que o PDF final é o correto',{exact:false}).check();
  await page.getByLabel('Confirmo a publicação desta revisão',{exact:false}).check();
  await pub.click();
  await page.getByText(/turma\(s\) com publicação confirmada/).waitFor();
  assert.equal(await page.evaluate(()=>window.courseFixture.published),1);
  console.log('OK: '+label+' — importação sobre revisão 5, preservação de escopo, gravação e publicação separadas (servidor simulado).');
  await page.close();
 }
}finally{await browser.close();server.close()}
