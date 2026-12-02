import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoster,rosterDiff} from '../roster.mjs';
test('lista privada: normalização institucional, sem dados excedentes',()=>{
 const one={name:'Nome  Fictício',email:' A@FALE.UFAL.BR '};
 assert.deepEqual(parseRoster(JSON.stringify([one])),[{name:'Nome Fictício',email:'a@fale.ufal.br'}]);
 for(const rows of [[one,one],[{...one,email:'f@someufal.br'}],[{...one,email:'x/y@ufal.br'}],[{...one,matricula:'123'}],[]])
  assert.throws(()=>parseRoster(JSON.stringify(rows)));
});
test('não substitui registros reativados, alterados ou vinculados',()=>{
 const items=[{name:'Demo',email:'a@ufal.br'},{name:'Nova',email:'b@ufal.br'},{name:'Atual',email:'c@ufal.br'}];
 const old=new Map([[items[0].email,{name:'Demo',uid:'uid',active:false}],[items[2].email,{name:'Divergente',uid:'historico',active:true}]]);
 assert.deepEqual(rosterDiff(items,old),{newRows:[items[1]],conflicts:[items[0].email,items[2].email],unchanged:0});
});
