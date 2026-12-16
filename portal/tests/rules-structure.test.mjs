import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const rules=readFileSync(new URL('../live/firestore.candidate.rules',import.meta.url),'utf8');
test('um ruleset, sem cauda nem funções duplicadas',()=>{
 const names=[...rules.matchAll(/^    function (\w+)\(/gm)].map(x=>x[1]);
 assert.equal(names.length,new Set(names).size);assert.equal(rules.match(/^service cloud\.firestore/gm).length,1);
 assert.ok(rules.trimEnd().endsWith('  }\n}'));
 for(const line of rules.split('\n'))if(!line.trim().startsWith('//'))assert.equal((line.match(/(?<!\\)'/g)||[]).length%2,0,line);
 assert.equal(rules.match(/^    match \/portalV2Classes\/\{classId\}\/courseLessons\/\{lessonId\} \{/gm).length,1);
});
test('recibos privados e bloqueio de publicação estão presentes',()=>{
 const peer=rules.split('match /peerAccessReceipts/{id} {')[1]?.split('match /peerState/{id}')[0];
 assert.match(peer,/allow get,list: if portalAdmin\(\);/);
 assert.match(peer,/allow create,update: if id=='current' && \(publicDriveOpenReceipt\(c,a\) \|\| \(\s*publicDriveService\(c\)/);
 assert.match(peer,/allow delete: if false;/);
 assert.match(rules,/peerOpenReceipt\(c,a,resource\.data\.generation\)/);
 assert.match(rules,/courseAclVerified\(classId,d\)/);
 assert.match(rules,/match \/portalV2Offers\/\{term\}\/fileAcl\/\{id\}[\s\S]*?allow write: if false;/);
});
