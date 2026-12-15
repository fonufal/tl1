// Monta um ruleset de piloto local. Não autentica, não conecta e não implanta.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const marker='    // CANDIDATO: namespace isolado. Não publicar sem emulador e revisão.';
const finish=/\r?\n[ \t]*}\r?\n[ \t]*}[ \t]*(?:\r?\n)*$/;
const sha=value=>createHash('sha256').update(value).digest('hex');
export function reconcileProductionRules(activeBytes,candidate,expectedHash){
 if(!/^[a-f0-9]{64}$/.test(expectedHash)||sha(activeBytes)!==expectedHash)throw Error('O SHA-256 não coincide com o ruleset de produção verificado.');
 const active=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(activeBytes);
 if(!active.includes('service cloud.firestore')||!active.includes('match /databases/{database}/documents')||!finish.test(active))throw Error('Estrutura da origem de produção não reconhecida.');
 if(/\/portalV2[A-Za-z]/.test(active))throw Error('A origem já contém V2; faça uma nova comparação, sem concatenar.');
 if(candidate.indexOf(marker)<0||candidate.lastIndexOf(marker)!==candidate.indexOf(marker)||!finish.test(candidate))throw Error('Marcador da base V2 ausente ou ambíguo.');
 const last=active.match(finish);
 const durable=active.slice(0,last.index);
 return durable+'\n\n'+candidate.slice(candidate.indexOf(marker));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,active,candidate,expected,target,...extra]=process.argv;
 if(!active||!candidate||!expected||!target||extra.length)throw Error('Uso: node reconcile-production-rules.mjs <origem ativa privada> <candidata> <SHA-256 verificado> <saída nova privada>');
 const result=reconcileProductionRules(await readFile(active),await readFile(candidate,'utf8'),expected);
 await writeFile(target,result,{flag:'wx',mode:0o600});
 process.stdout.write('Arquivo privado montado, sem deploy. SHA-256: '+sha(result)+'\n');
}
