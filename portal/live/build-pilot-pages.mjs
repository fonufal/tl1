// Creates a static, allowlisted preview of the candidate in a brand-new local directory.
// It does not deploy, copy documents/fixtures/secrets, or touch current Pages routes.
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {basename,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const out=process.argv[2]&&resolve(process.argv[2]);
if(!out||basename(out)!=='_piloto-tl1')throw Error('Indique um diretório novo com nome _piloto-tl1.');
const files=[
 'assets/css/styles.css','assets/js/app.js','data/conceitos.js','data/leituras.js',
 'voz-alta.html','voz-alta-preview.html','apresentacoes/firebase-config.js',
 'portal/tl1.css','portal/voz-alta.css','portal/atendimento/index.html',
 ...['acesso.css','acesso.js','offer-admin.mjs','course-api.mjs','course-core.mjs','course-ui.mjs','index.html'].map(x=>'portal/acesso/'+x),
 ...['live.html','module.css','presentation-core.mjs','presentation-firebase.js','presentation-live.js','peer-core.mjs','peer-store.mjs'].map(x=>'portal/apresentacoes/'+x),
 ...['candidata.html','candidata.mjs','core.mjs','firebase.mjs','frequencia.css','qr-start.html','qr-end.html','qr-service-client.mjs'].map(x=>'portal/frequencia/'+x),
 ...['inicio/index.html','fim/index.html','check-in.mjs','entry.mjs','service.mjs','ui.mjs'].map(x=>'portal/frequencia/qr/'+x),
 ...['homologacao.html','live-store.js','live-ui.js','model.mjs','questao.css'].map(x=>'portal/em-questao/'+x),
 ...['core.mjs','firebase.js','roster.mjs','voice-study-ui.mjs','voice-study.mjs','files-bridge.mjs'].map(x=>'portal/live/'+x),
];
await mkdir(out);
const entry='portal/acesso/';
await writeFile(resolve(out,'index.html'),'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Piloto TL1</title><meta http-equiv="refresh" content="0;url='+entry+'"><p><a href="'+entry+'">Acessar piloto TL1</a></p></html>','utf8');
for(const file of files){
 let content=await readFile(resolve(root,file),'utf8');
 // All previews intentionally return to the pilot root, not to another product.
 if(file.endsWith('.html')){
  if(!/name="robots"/.test(content))content=content.replace('</head>','<meta name="robots" content="noindex,nofollow"></head>');
  content=content.replaceAll('./?preview=1#home','./');
  if(file==='portal/acesso/index.html')content=content.replace('<main id="principal">','<main id="principal"><p class="previewbar">PILOTO TL1 • SOMENTE CONTAS DE TESTE • SEM REGISTROS ACADÊMICOS</p>');
 }
 const dest=resolve(out,file); await mkdir(dirname(dest),{recursive:true});await writeFile(dest,content,'utf8');
}
console.log(files.length+1+' arquivos estáticos isolados. Nenhum arquivo de teste, PDF, configuração real ou registro incluído.');
