const {test}=require('node:test');
const {equal,match}=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {resolve,relative,extname}=require('node:path');

test('entradas isoladas QR início/fim: fechadas em desktop e viewport móvel',async()=>{
 const {chromium}=require('playwright-core');
 const root=resolve(__dirname,'../../..');
 const server=createServer(async(req,res)=>{
   const file=resolve(root,'.'+req.url);
   if(relative(root,file).startsWith('..')) {res.writeHead(404).end();return;}
   try{
     const path=req.url.endsWith('/')?resolve(file,'index.html'):file;
     const contents=await readFile(path);
     res.setHeader('content-type',({'.html':'text/html','.mjs':'text/javascript','.css':'text/css'})[extname(path)]??'application/octet-stream');
     res.end(contents);
   }catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try {
   browser=await chromium.launch({executablePath:process.env.TL1_CHROME||undefined,headless:true,args:['--no-sandbox']});
   for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
    const page=await browser.newPage({viewport});
    await page.addInitScript(()=>{navigator.geolocation.getCurrentPosition=()=>{throw Error('GPS must not be invoked');};});
    const failures=[]; page.on('pageerror',e=>failures.push(e.message));
    for(const [path,phase] of [['inicio','start'],['fim','end']]) {
     const origin='http://127.0.0.1:'+server.address().port;
     const script=page.waitForResponse(r=>r.url().endsWith('/qr/entry.mjs'));
     const res=await page.goto(origin+'/portal/frequencia/qr/'+path+'/');
     equal(res.status(),200);equal((await script).status(),200);
     await page.locator('#estado').waitFor();
     equal(await page.locator('#estado').getAttribute('data-phase'),phase);
     equal(await page.locator('#confirmar').isVisible(),false);
     match(await page.getByRole('status').innerText(),/Nenhuma presença foi registrada/);
     equal(await page.getByRole('link',{name:/interface de conferência/}).getAttribute('href'),'../../candidata.html');
     equal(failures.length,0);
    }
    await page.close();
   }
 } finally {await browser?.close();await new Promise(r=>server.close(r));}
});
