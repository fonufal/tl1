import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activityInput,restrictedLink,validGrade,voteSummary,remaining,toCsv,shuffled,validId} from './presentation-core.mjs';
const base={name:'Teoria em três minutos',instructions:'Faça a apresentação.',mode:'individual',kind:'oral',format:'both',seconds:180,ratingSeconds:30,peer:true,topics:['Língua e fala','10.25189/example']};
test('defaults and bounds preserve oral delivery model',()=>{
 assert.equal(activityInput(base).deadlineMillis,null);
 assert.equal(activityInput(base).ratingSeconds,30);
 assert.throws(()=>activityInput({...base,topics:['Língua','língua']}));
 assert.throws(()=>activityInput({...base,seconds:18000}));
 assert.throws(()=>activityInput({...base,kind:'delivery'}));
 assert.equal(activityInput({...base,kind:'delivery',deadlineMillis:1700000000}).deadlineMillis,1700000000);
});
test('delivery links are HTTPS, recognized institutional services only',()=>{
 assert.equal(restrictedLink(' https://drive.google.com/file/d/abc_123/view '),'https://drive.google.com/file/d/abc_123/view');
 assert.throws(()=>restrictedLink('https://drive.google.com/drive/folders/fake'));
 assert.throws(()=>restrictedLink('https://drive.google.com.attacker.invalid/file/d/x'));
 assert.throws(()=>restrictedLink('https://drive.google.com@attacker.invalid/file/d/x'));
 assert.throws(()=>restrictedLink('javascript:alert(1)'));
});
test('scores preserve explicit zero and never treat absent scores as zero',()=>{
 assert.equal(validGrade(0),true);
 assert.equal(validGrade(NaN),false);
 assert.equal(validGrade('4'),false);
 assert.deepEqual(voteSummary([{score:0},{score:8},{score:10},{score:'9'},{score:19}],20),{expected:20,received:3,mean:6});
 assert.deepEqual(voteSummary([],32),{expected:32,received:0,mean:null});
});
test('countdown endpoint and order remain deterministic for fixed input',()=>{
 assert.equal(remaining(1000,30,30999),1);
 assert.equal(remaining(1000,30,31000),0);
 assert.equal(remaining(null,30,31000),0);
 const ids=['a','b','c'];
 assert.deepEqual(shuffled(ids,()=>0),['b','c','a']);
 assert.deepEqual(ids,['a','b','c']);
 assert.equal(validId('../other'),false);
});
test('private CSV safely serializes embedded lines, quotes and formulas',()=>{
 const csv=toCsv([['=HYPERLINK("url")',' +1','a;b','a\nb'],['name','text','10',null]]);
 assert.ok(csv.startsWith('\ufeff'));
 assert.ok(csv.includes("'=HYPERLINK("));
 assert.ok(csv.includes("' +1"));
 assert.ok(csv.includes('"a;b"'));
 assert.ok(csv.includes('"a\nb"'));
 assert.ok(csv.includes('""url""'));
});
test('candidate entry is separately routed, never embeds example data or auth secrets',()=>{
 const entry=readFileSync(new URL('./live.html',import.meta.url),'utf8');
 assert.match(entry,/presentation-live[.]js/);
 assert.match(entry,/tl1[.]css/);
 assert.match(entry,/name="robots" content="noindex"/);
 assert.doesNotMatch(entry,/DADOS FICTÍCIOS|preview=1/);
});
