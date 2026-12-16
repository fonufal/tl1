import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../arquivos/PublicDrivePdf.gs',import.meta.url),'utf8');
const {parse,verify}=runInNewContext(code+'\n;({parse:drivePdfLink_,verify:drivePdfVerify_})');
const id='1234567890abcdef', link='https://drive.google.com/file/d/'+id+'/view?resourcekey=0-test';
const bytes=Buffer.from('%PDF-1.7\nsynthetic fixture\n%%EOF\n');
const sha256=b=>createHash('sha256').update(Buffer.from(b)).digest('hex');
const hash=sha256(bytes);
function adapter({meta={},status=200,media=206,body=bytes,mutate=false,range=null,errorReason}={}){
 let count=0;
 return {sha256,fetch:(u,h)=>{
  assert.ok(u.startsWith('https://www.googleapis.com/drive/v3/files/'+id+'?'));
  assert.ok(!u.includes('key='));
  assert.equal(h['X-Goog-Api-Key'],'fixture');
  assert.equal(h.Authorization,undefined);
  assert.equal(h['X-Goog-Drive-Resource-Keys'],id+'/0-test');
  if(u.includes('fields=')){
   count++;
   return {status,text:()=>JSON.stringify(status>=400?{error:{errors:[{reason:errorReason}]}}:{id,mimeType:'application/pdf',trashed:false,size:String(bytes.length),version:mutate&&count>1?'2':'1',sha256Checksum:hash,capabilities:{canDownload:true},...meta})};
  }
  return {status:media,bytes:()=>media===206?body.subarray(0,5):body,header:()=>range??'bytes 0-4/'+bytes.length};
 }};
}
test('canonical link and resource key',()=>{assert.equal(parse(link).link,link);assert.equal(parse('https://drive.google.com/open?id='+id).id,id)});
test('reject untrusted hosts and ambiguous parameters',()=>{for(const u of ['http://drive.google.com/file/d/'+id,'https://drive.google.com.evil.test/file/d/'+id,'https://drive.google.com@evil.test/file/d/'+id,link+'&resourcekey=other','https://docs.google.com/document/d/'+id,link+'&id=differentId'])assert.throws(()=>parse(u),/LINK_INVALIDO/)});
test('Drive checksum with anonymous range probe',()=>assert.equal(verify(link,'fixture',adapter()).sha256,hash));
test('anonymous access unavailable or revoked',()=>{assert.throws(()=>verify(link,'fixture',adapter({status:404})),/ACESSO_NAO_CONFIRMADO/);assert.throws(()=>verify(link,'fixture',adapter({status:403,errorReason:'insufficientFilePermissions'})),/ACESSO_NAO_CONFIRMADO/)});
test('quota, invalid key and ambiguous errors are not diagnosed as a private file',()=>{for(const [status,errorReason] of [[400,'keyInvalid'],[401],[403],[403,'rateLimitExceeded'],[429],[503]])assert.throws(()=>verify(link,'fixture',adapter({status,errorReason})),/SERVICO_INDISPONIVEL/)});
test('wrong MIME, blocked download, deleted file, invalid header',()=>{assert.throws(()=>verify(link,'fixture',adapter({meta:{mimeType:'text/plain'}})),/PDF_INVALIDO/);assert.throws(()=>verify(link,'fixture',adapter({meta:{capabilities:{canDownload:false}}})),/ACESSO_NAO_CONFIRMADO/);assert.throws(()=>verify(link,'fixture',adapter({meta:{trashed:true}})),/ACESSO_NAO_CONFIRMADO/);assert.throws(()=>verify(link,'fixture',adapter({body:Buffer.alloc(10)})),/PDF_INVALIDO/)});
test('fallback computes actual SHA-256 of media',()=>{const r=verify(link,'fixture',adapter({meta:{sha256Checksum:undefined},media:200}));assert.equal(r.source,'download-sha256');assert.equal(r.sha256,hash)});
test('range inconsistencies and version race fail closed',()=>{assert.throws(()=>verify(link,'fixture',adapter({range:'bytes 0-4/9999'})),/INTEGRIDADE_NAO_CONFIRMADA/);assert.throws(()=>verify(link,'fixture',adapter({mutate:true})),/ARQUIVO_ALTERADO/)});
test('stored receipt detects replacement',()=>assert.throws(()=>verify(link,'fixture',adapter(),{fileId:id,link,sha256:'b'.repeat(64)}),/ARQUIVO_ALTERADO/));
test('display only bytes matching recorded digest',()=>{const expected={fileId:id,link,sha256:hash};const r=verify(link,'fixture',adapter({media:200}),expected,true);assert.equal(sha256(r.bytes),hash);const changed=Buffer.from(bytes);changed[6]^=1;assert.throws(()=>verify(link,'fixture',adapter({media:200,body:changed}),expected,true),/ARQUIVO_ALTERADO/)});
test('fallback limit and missing configuration fail closed',()=>{assert.throws(()=>verify(link,'fixture',adapter({meta:{sha256Checksum:undefined,size:String(10*1024*1024+1)}})),/PDF_EXCEDE_LIMITE/);assert.throws(()=>verify(link,'',adapter()),/SERVICO_INDISPONIVEL/)});
