import assert from 'node:assert/strict';
import test from 'node:test';
import {validPilotTerm,courseTermAllowed,courseClassAllowed,chronologically,dateMillis,downloadUrl,driveFileId,normalizeDraft,publicLesson,selectTargets} from '../course-core.mjs';
const pdf='fixture_ID_abcdefghijklmnop',original='fixture_ORIGINAL_abcdefghijklmnop';
const row={term:'2026.2',scope:'TODAS',lessonId:'aula-1',date:'2026-12-03',completedTime:'16:00',state:'ministrada',unit:'Unidade',title:'Aula',description:'Descrição',pdfId:pdf,originalId:original,readings:[{title:'Texto',href:'https://example.test/reading'}]};
const end=dateMillis(row.date,row.completedTime);
test('date civil Maceió and publication only after actual ending',()=>{
 assert.equal(new Date(end).toISOString(),'2026-12-03T19:00:00.000Z');
 assert.throws(()=>dateMillis('2026-02-30'));
 assert.throws(()=>publicLesson(row,true,end-1),/término/);
 assert.equal(publicLesson(row,true,end).availableAt,end);
});
test('restricted PDF must be explicitly confirmed; projected row excludes original and admin metadata',()=>{
 assert.throws(()=>publicLesson(row,false,end),/permissões/);
 const result=publicLesson({...row,updatedBy:'fixture'},true,end);
 assert.equal(result.pdfId,pdf);
 assert.equal(result.downloadVerified,true);
 assert.ok(!('originalId' in result)&&!('updatedBy' in result));
 assert.equal(downloadUrl(pdf),'https://drive.google.com/uc?export=download&id='+pdf);
});
test('no PDF link for planned or pending; rendered records without PDF are valid',()=>{
 assert.throws(()=>normalizeDraft({...row,state:'prevista'}),/slides/);
 assert.throws(()=>normalizeDraft({...row,state:'pendente',pdfId:''}),/ministrado/);
 assert.equal(publicLesson({...row,pdfId:''},false,end).downloadVerified,false);
 assert.throws(()=>publicLesson({...row,state:'prevista',description:'',pdfId:''},false,end-24*3600*1000),/dia da aula/);
});
test('accept canonical Drive path, not an outside host, folder, or HTML URL',()=>{
 assert.equal(driveFileId('https://drive.google.com/file/d/'+pdf+'/view?usp=sharing'),pdf);
 for(const bad of ['https://drive.google.com.evil.test/file/d/'+pdf+'/view','javascript:alert(1)','https://drive.google.com/drive/folders/'+pdf])assert.throws(()=>driveFileId(bad));
 assert.throws(()=>normalizeDraft({...row,readings:[{title:'Inválido',href:'javascript:alert(1)'}]}));
});
const classes=[{id:'A',term:'2026.2',status:'active'},{id:'B',term:'2026.2'},{id:'P',term:'2026.2',status:'draft'},{id:'H',term:'2026.1',status:'archived'}];
test('common publication only goes to selected current same-offer classes',()=>{
 assert.deepEqual(selectTargets({admin:true,classes},row,['A','B','A']),['A','B']);
 for(const bad of [['P'],['H'],['outside'],[]])assert.throws(()=>selectTargets({admin:true,classes},row,bad));
 assert.throws(()=>selectTargets({admin:false,classes},row,['A']),/docente/);
});
test('a per-class variant cannot go to another class; sort by actual dates',()=>{
 assert.deepEqual(selectTargets({admin:true,classes},{...row,scope:'A'},['A']),['A']);
 assert.throws(()=>selectTargets({admin:true,classes},{...row,scope:'A'},['B']),/variante/);
 assert.deepEqual(chronologically([row,{...row,date:'2026-11-15',lessonId:'earlier'}]).map(x=>x.lessonId),['earlier','aula-1']);
});

test('strict pilot offer and currently scoped classrooms, without enabling normal offers in pilot',()=>{
 const term='piloto-20261203',a=term+'-a',b=term+'-b';
 const config={pilotOnly:true,activeTerm:term,classIds:[a,b]};
 assert.equal(validPilotTerm(term),true);
 assert.equal(validPilotTerm('piloto-20240229'),true);
 for(const t of ['piloto-20260229','piloto-20261301','piloto-demo','piloto-2026-12-03','piloto-30261203','2026.2'])assert.equal(validPilotTerm(t),false,t);
 assert.equal(courseTermAllowed(config,'2026.2'),false);
 assert.equal(courseTermAllowed({pilotOnly:false},term),false);
 assert.equal(courseClassAllowed(config,{id:a,term}),true);
 assert.equal(courseClassAllowed(config,{id:'piloto-20261203-c',term}),false);
 assert.equal(courseClassAllowed(config,{id:'A',term:'2026.2'}),false);
 const profile={admin:true,config,classes:[{id:a,term},{id:b,term},{id:'A',term:'2026.2'}]};
 assert.deepEqual(selectTargets(profile,{...row,term},[a,b]),[a,b]);
 assert.throws(()=>selectTargets(profile,{...row,term},['A']));
 assert.doesNotThrow(()=>normalizeDraft({...row,term,scope:a}));
});
