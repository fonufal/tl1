import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const core=readFileSync(new URL('../course-core.mjs',import.meta.url),'utf8');
const source=readFileSync(new URL('../course-ui.mjs',import.meta.url),'utf8');
const dataURL=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const api=dataURL("export const listCourseLessons=(...args)=>globalThis.courseTestLessons(...args); export const listCourseDrafts=()=>[]; export const findCourseDraftForImport=()=>null; export const saveCourseDraft=()=>{}; export const publishCourseDraft=()=>{};");
const {renderCourseLessons}=await import(dataURL(source.replace('../live/files-bridge.mjs',dataURL('export const openPrivateFiles=()=>{throw Error("Sem serviço no fixture")};')).replace('./course-api.mjs',api).replace('./course-core.mjs',dataURL(core))));
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.textContent='';this.parent=null}
 append(...els){for(const e of els){e.parent=this;this.children.push(e)}}
 replaceChildren(...els){this.children=[];this.append(...els)}
 contains(el){return this.children.includes(el)}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}
 setAttribute(){}
 get childElementCount(){return this.children.length}
}
globalThis.document={createElement:tag=>new Element(tag)};
const cls={id:'c1',role:'student'};
const profile={config:{courseLessonsEnabled:true},classes:[cls]};
test('slide download follows actual contents; labels and malicious reading URL remain inert',async()=>{
 const pdfId='fixture_pdf_1234567890';
 globalThis.courseTestLessons=async()=>[
  {date:'2026-12-03',title:'<em>Fixture</em>',unit:'Unidade',state:'ministrada',description:'Descrição',pdfId,downloadVerified:true,
   readings:[{title:'Inerte',href:'javascript:alert(1)'}]},
  {date:'2026-12-04',title:'Outra aula',unit:'Unidade',state:'pendente',pdfId,downloadVerified:true}
 ];
 const host=new Element('div');await renderCourseLessons(host,{profile,cls});
 const [first,second]=host.children;
 assert.equal(first.children[1].textContent,'<em>Fixture</em>');
 assert.equal(first.children[2].textContent,'Descrição');
 assert.equal(first.children[3].textContent,'Baixar slides (PDF) ↗');
 assert.match(first.children[3].href,/^https:\/\/drive\.google\.com/);
 assert.equal(first.children[5].children[0].children[0].tagName,'span');
 assert.ok(!second.children.some(n=>n.tagName==='a'));
});
test('feature disabled, unrelated role, or stale session exposes no course content',async()=>{
 const host=new Element('div');
 let calls=0;
 globalThis.courseTestLessons=async()=>{calls++;return[{title:'Privado'}]};
 await renderCourseLessons(host,{profile:{config:{}},cls});
 await renderCourseLessons(host,{profile,cls:{id:'c1',role:'projector'}});
 assert.equal(calls,0);
 const run=renderCourseLessons(host,{profile,cls,isCurrent:()=>false});host.replaceChildren();await run;
 assert.equal(calls,1);assert.equal(host.children.length,0);
});
