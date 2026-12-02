import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const root=new URL('../../../',import.meta.url);
const html=readFileSync(new URL('voz-alta-preview.html',root),'utf8');
const app=readFileSync(new URL('assets/js/app.js',root),'utf8');
const canonical=readFileSync(new URL('voz-alta.html',root),'utf8');
test('candidate preserves legacy route, and element IDs used by the app exist uniquely',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const [,id] of app.matchAll(/\$\('#([\w-]+)'\)/g))assert.ok(ids.includes(id),id);
 assert.match(html,/voice-study-ui\.mjs/);
 assert.doesNotMatch(canonical,/voice-study-ui\.mjs/);
 for(const id of ['inicio','praticar','glossario','estudo','sobre'])assert.ok(ids.includes(id),id);
});
test('approved flow remains usable without recording support and scopes the local study history',async()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
 const element=(props={})=>({classList:{toggle(){},add(){},remove(){}},addEventListener(){},setAttribute(){},toggleAttribute(){},scrollIntoView(){},...props});
 const els=Object.fromEntries(ids.map(id=>[id,element()]));
 for(const id of ['read-time','study-time','speak-time'])els[id].value='60';
 els['mode-select'].value='explique';els['unit-select'].value='all';
 const rating=element({dataset:{rating:'consegui'}});
 const extras={nav:element(),'.menu-button':element()};
 const doc={getElementById:id=>els[id],querySelector:s=>s.startsWith('#')?els[s.slice(1)]:extras[s],
  querySelectorAll:s=>s==='.rating-buttons button'?[rating]:[]};
 const c={id:'signo',unit:'u1',title:'Signo',definition:'Definição de teste',connections:[],essential:['Conceito'],source:'Fonte didática',error:'Erro',example:'Exemplo'};
 const win={TL1_CONCEPTS:[c],TL1_UNITS:[{id:'u1',title:'Unidade'}],TL1_READINGS:{signo:{blocks:[{p:'Síntese de teste',source:'Fonte',t:60}]}},scrollTo(){},addEventListener(){},dispatchEvent(e){win.captured=e.detail}};
 const data=new Map([['tl1-study-v1',JSON.stringify({sessions:3,ratings:{signo:'rever'},units:{u1:3},recent:[]})]]);
 let timer;
 vm.runInNewContext(app,{document:doc,window:win,navigator:{},location:{hash:'#estudo'},
  localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
  CustomEvent:class{constructor(_,options){this.detail=options.detail}},setTimeout(){},setInterval(fn){timer=fn;return 1},clearInterval(){timer=null}});
 const tick=()=>{for(let i=0;i<60;i++)timer?.()};
 assert.equal(els['read-stage'].hidden,true);
 assert.match(els['study-stats'].innerHTML,/3<\/strong>/);
 win.TL1VoiceStudy.useAccount('tested-A');
 assert.match(els['study-stats'].innerHTML,/0<\/strong>/);
 await els['stage-start'].onclick();assert.equal(els['read-stage'].hidden,false);
 tick();assert.equal(els['read-stage'].hidden,true);assert.equal(els['study-stage'].hidden,true);
 await els['stage-start'].onclick();assert.equal(els['study-stage'].hidden,false);
 tick();assert.equal(els['study-stage'].hidden,true);
 els['recording-enabled'].checked=true;
 await els['stage-start'].onclick();assert.equal(els['speak-stage'].hidden,false);
 assert.match(els['recording-message'].textContent,/não oferece gravação/);
 tick();assert.equal(els['feedback'].hidden,false);
 rating.onclick();
 assert.equal(win.captured.concept,'signo');assert.equal(win.captured.rating,'consegui');
 assert.equal(JSON.parse(data.get('tl1-study-v1:tested-A')).ratings.signo,'consegui');
 els['transcript-text'].value='Texto privado de teste com espaço';
 win.TL1VoiceStudy.useAccount('tested-B');
 assert.equal(els['transcript-text'].value,'');
 assert.match(els['study-stats'].innerHTML,/0<\/strong>/);
 win.TL1VoiceStudy.useAccount(null);
 assert.equal(win.TL1VoiceStudy.readLegacy().ratings.signo,'rever');
 assert.match(els['study-stats'].innerHTML,/3<\/strong>/);
});
