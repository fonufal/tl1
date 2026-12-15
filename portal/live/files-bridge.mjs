import {auth,context} from './firebase.js';
export async function openPrivateFiles(action,data){
 const actor=auth.currentUser?.uid;if(!actor)throw Error('Faça login.');
 const p=await context(),cfg=p.config,url=cfg?.filesServiceUrl;
 if(p.uid!==actor||auth.currentUser?.uid!==actor||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url||''))throw Error('Serviço de arquivos indisponível.');
 if(action==='delivery'&&(!p.isStudent||cfg.directPdfEnabled!==true)||action==='course'&&(!p.admin||cfg.courseVerifyEnabled!==true)||['peer','peer-reset'].includes(action)&&(!p.admin||cfg.peerDeliveryEnabled!==true)||action==='peer-view'&&(!p.isStudent||cfg.peerDeliveryEnabled!==true||cfg.peerPrivateViewerEnabled!==true)||action==='peer'&&cfg.peerPrivateViewerEnabled!==true||!['delivery','course','peer','peer-reset','peer-view'].includes(action))throw Error('Operação não autorizada.');
 const token=await auth.currentUser.getIdToken(true);if(auth.currentUser?.uid!==actor)throw Error('A sessão mudou.');
 const form=document.createElement('form');form.method='POST';form.action=url;
 for(const [name,value] of Object.entries({action,token,...data})){const f=document.createElement('input');f.type='hidden';f.name=name;f.value=value;form.append(f)}
 document.body.append(form);form.submit();form.remove();
}
