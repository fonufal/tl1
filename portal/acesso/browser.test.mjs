import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,extname} from 'node:path';
const {chromium,devices}=createRequire(import.meta.url)('playwright');
const root=process.cwd();
const setField=(control,value)=>control.evaluate((field,text)=>{
 field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));
},value);
const server=createServer(async(req,res)=>{
 try{
  const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!p.startsWith(root+'/')||!(p.includes('/portal/')||p.endsWith('/voz-alta.html')))throw Error();
  if(p.endsWith('/portal/live/firebase.js')){
   res.setHeader('content-type','text/javascript');
   return res.end(`let state;const listeners=[];const roster=new Map();
   const emailLines=raw=>raw.trim().split(/\\r?\\n/).filter(Boolean);
   export const auth={currentUser:null};
   export const watchAuth=f=>{listeners.push(f);f(null)};
   export const logout=()=>{auth.currentUser=null;listeners.forEach(f=>f(null))};
   export const login=()=>{state=new URLSearchParams(location.search).get('role');auth.currentUser={uid:state};listeners.forEach(f=>f(auth.currentUser))};
   export async function context(){
    if(state==='blocked')throw Object.assign(Error('Detalhe interno que nunca deve aparecer.'),{code:'portal/not-allowed'});
    const admin=['admin','faculty'].includes(state),student=!admin;
    if(state==='faculty')return {uid:state,admin:true,isStudent:false,activeClassId:null,mainClassId:null,classes:[],config:{activeTerm:'',enabled:false,pilotOnly:false,facultyWorkspaceEnabled:true}};
    const active=state==='studentB'?'c2':'c1';
    const classes=[{id:'c1',label:'Turma fictícia A',term:'demo',role:student?'student':'admin',name:'<img src=x onerror=alert(1)>',scopes:[],courseLinks:[{title:'Referência sintética A',url:'https://example.test/a'},{title:'Teste inseguro',url:'javascript:alert(1)'}]},{id:'c2',label:'Turma fictícia B',term:'demo',role:student?'student':'admin',scopes:[],courseLinks:[{title:'Referência sintética B',url:'https://example.test/b'}]},{id:'old',label:'Turma arquivada fictícia',term:'demo-old',status:'archived',role:student?'historical':'admin',scopes:[]}];
    return {uid:state,admin,isStudent:student,activeClassId:student?active:null,mainClassId:active,classes:student?classes.filter(c=>[active,'old'].includes(c.id)):classes,config:{activeTerm:'demo'}};
   }
   export const publishedNotices=()=>[{title:'Aviso sintético',body:'Fixture'}];
   export const publishNotice=()=>Promise.resolve();
   let interrupt=true;
   export const inspectRoster=(cid,raw)=>{const emails=emailLines(raw),known=new Set((roster.get(cid)??[]).map(x=>x.email));return Promise.resolve({total:emails.length,newCount:raw.includes('bloqueado')?0:emails.filter(e=>!known.has(e)).length,indexCount:0,unchanged:emails.filter(e=>known.has(e)).length,invalid:[],duplicates:[],conflicts:raw.includes('bloqueado')?[{line:1,reason:'Vínculo ativo em outra turma.'}]:[]})};
   export const addRoster=async(cid,raw,onProgress)=>{const emails=emailLines(raw),old=roster.get(cid)??[],known=new Set(old.map(x=>x.email)),newEmails=emails.filter(e=>!known.has(e));const append=list=>roster.set(cid,[...old,...list.map(email=>({email,name:'',registration:'',active:true,uid:''}))]);if(interrupt&&emails.length>25){interrupt=false;append(newEmails.slice(0,2));onProgress?.({confirmed:2,total:emails.length});throw Error('Gravação interrompida: 2 de '+emails.length+' endereços em lotes confirmados. Confira a mesma lista na mesma turma.')}append(newEmails);return {added:newEmails.length,indexed:0,unchanged:emails.length-newEmails.length}};
   export const listRoster=(cid)=>Promise.resolve(roster.get(cid)??[]);
   export const manageRoster=()=>Promise.resolve(true);
   `);
  }
  const full=req.url.split('?')[0].endsWith('/')?resolve(p,'index.html'):p;
  const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript'};
  res.setHeader('content-type',types[extname(full)]||'text/plain');
  res.end(await readFile(full));
 }catch{res.statusCode=404;res.end('Not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 for(const [label,options,role] of [['desktop',{viewport:{width:1440,height:900}},'admin'],['painel docente sem turma',{viewport:{width:900,height:720}},'faculty'],['mobile Chromium',devices['Pixel 7'],'studentA'],['desktop em outra turma',{viewport:{width:1200,height:800}},'studentB'],['mobile Chromium menor',{viewport:{width:320,height:660},isMobile:true,hasTouch:true},'blocked']]){
  const ua=await browser.newContext(options),p=await ua.newPage();
  await p.goto('http://127.0.0.1:'+server.address().port+'/portal/acesso/?role='+role+'&turma='+(role==='studentB'?'c1':'c2')+(role.startsWith('student')?'#curso':'#admin'));
  const btn=p.getByRole('button',{name:/Entrar com Google/i});
  await btn.click();
  if(role==='blocked'){
   await p.getByText('Esta conta não tem acesso ao portal.',{exact:false}).waitFor();
   assert.equal(await p.getByText('Detalhe interno que nunca deve aparecer.').count(),0);
   assert.equal(await p.getByRole('button',{name:/Trocar conta/i}).count(),1);
   assert.equal(await p.locator('#private').isVisible(),false);
  }else{
   await p.locator('#private').waitFor();
   assert.equal(await p.locator('#admin').isVisible(),['admin','faculty'].includes(role));
   if(role==='faculty'){await p.getByRole('heading',{name:'Ofertas, turmas e módulos'}).waitFor();assert.equal(await p.locator('#roster-tools').isVisible(),false);assert.equal(await p.locator('#notice-form').isVisible(),false);assert.equal(await p.getByRole('button',{name:'Selecionar oferta'}).isEnabled(),true);assert.equal(await p.getByRole('button',{name:'Salvar configuração dos módulos'}).isEnabled(),true);}
   assert.equal(await p.locator('#student-greeting img').count(),0);
   if(role==='admin'){
    await p.locator('#roster-tools').evaluate(details=>{details.open=true});
    await setField(p.getByLabel('E-mail Google autorizado'),'bloqueado@example.test');
    await p.getByRole('button',{name:'Conferir lista'}).evaluate(button=>button.click());
    await p.getByText('Linha 1: Vínculo ativo em outra turma.').waitFor();
    assert.equal(await p.getByRole('button',{name:'Adicionar ou regularizar vínculos'}).isEnabled(),false);
    await setField(p.getByLabel('E-mail Google autorizado'),'');
    const list=['um@example.test','dois@example.test',...Array.from({length:59},(_,i)=>'sintetico'+i+'@example.test')].join('\n');
    const paste=p.getByLabel('Ou cole uma lista de e-mails, CSV ou JSON');
    await setField(paste,list);
    assert.equal(await p.getByLabel('Nome (opcional)',{exact:true}).inputValue(),'');
    assert.equal(await p.getByLabel('Matrícula (opcional)',{exact:true}).inputValue(),'');
    await p.getByRole('button',{name:'Conferir lista'}).evaluate(button=>button.click());
    await p.getByText('61 novos;', {exact:false}).waitFor();
    await p.getByLabel('Confirmo a lista e a turma selecionada.').evaluate(box=>{box.checked=true});
    await p.getByRole('button',{name:'Adicionar ou regularizar vínculos'}).evaluate(button=>button.click());
    await p.getByText('Gravação interrompida: 2 de 61', {exact:false}).waitFor();
    assert.equal(await paste.inputValue(),list);
    assert.equal(await p.getByLabel('Confirmo a lista e a turma selecionada.').isChecked(),false);
    await p.getByRole('button',{name:'Conferir lista'}).evaluate(button=>button.click());
    await p.getByText('59 novos;', {exact:false}).waitFor();
    await p.getByLabel('Confirmo a lista e a turma selecionada.').evaluate(box=>{box.checked=true});
    await p.getByRole('button',{name:'Adicionar ou regularizar vínculos'}).evaluate(button=>button.click());
    await p.getByText('2 já registrados. Confirmação do servidor recebida.',{exact:false}).waitFor();
    await p.getByRole('button',{name:'Consultar cadastro'}).evaluate(button=>button.click());
    await p.getByText('um@example.test',{exact:false}).first().waitFor();
    await p.getByText('dois@example.test',{exact:false}).first().waitFor();
   }
   if(role.startsWith('student')){
    assert.equal(await p.locator('#class-choice').isVisible(),false);
    assert.equal(await p.locator('label[for="class-choice"]').isVisible(),false);
    const own=role==='studentB'?'B':'A',other=own==='A'?'B':'A';
    assert.match(await p.locator('.student-context').textContent(),new RegExp('Turma fictícia '+own+'$'));
    await p.getByRole('link',{name:'Referência sintética '+own+' ↗',exact:true}).waitFor();
    assert.equal(await p.getByRole('link',{name:'Referência sintética '+other+' ↗',exact:true}).count(),0);
    assert.equal(await p.locator('#private input:visible, #private select:visible, #private textarea:visible, [role="dialog"]:visible').count(),0);
    assert.equal(await p.getByRole('button',{name:/confirmar|continuar|entrar com google/i}).count(),0);
    assert.equal(await p.getByText('Teste inseguro').count(),0);
   }
   const usable=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
   assert.equal(usable,true);
   await p.getByRole('button',{name:'Sair',exact:true}).evaluate(button=>button.click());
   assert.equal(await p.locator('#private').isVisible(),false);
   assert.equal(await p.locator('#student-greeting').textContent(),'');
  }
  console.log('OK:',label,role,'(fixture; sem Firebase real)');
  await ua.close();
 }
} finally {await browser.close();server.close()}
