const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
export function renderOfferAdmin(root,ctx,isCurrent,save){
 if(!ctx.admin||ctx.config.pilotOnly!==false||ctx.config.facultyWorkspaceEnabled!==true)return;
 const section=el('section'),status=el('p');status.setAttribute('role','status');
 section.append(el('h2','Ofertas, turmas e módulos'),el('p','Área docente. O acesso discente permanece fechado até a entrada das matrículas oficiais.'),el('p','Oferta selecionada: '+(ctx.config.activeTerm||'nenhuma')));
 const bind=(form,fn)=>form.addEventListener('submit',async event=>{
  event.preventDefault();if(!isCurrent())return;
  const button=form.querySelector('button');button.disabled=true;status.textContent='Gravando…';
  try{const apply=save??(await import('../live/firebase.js')).saveFacultySetup;if(!isCurrent())return;
   await apply({...fn(),expectedTerm:ctx.config.activeTerm});if(!isCurrent())return;
   status.textContent='Gravado. Recarregando a configuração…';location.reload();
  }catch(e){if(isCurrent())status.textContent=e?.code?'Não foi possível confirmar a gravação no servidor.':e.message;}
  finally{button.disabled=false}
 });
 const field=(form,id,title,value='')=>{const label=el('label',title),input=el('input');label.htmlFor=id;input.id=id;input.required=true;input.value=value;form.append(label,input);return input;};
 const form=el('form'),term=field(form,'offer-term','Oferta oficial (AAAA.1 ou AAAA.2)',ctx.config.activeTerm);
 term.maxLength=6;term.pattern='20[0-9]{2}[.][12]';form.append(el('button','Selecionar oferta'));
 bind(form,()=>({action:'term',term:term.value}));section.append(form);
 if(ctx.config.activeTerm){
  const create=el('form'),id=field(create,'offer-class-id','Identificador da nova turma',ctx.config.activeTerm+'-'),name=field(create,'offer-class-label','Nome da nova turma');
  id.maxLength=53;name.maxLength=80;create.append(el('button','Criar turma vazia'));
  bind(create,()=>({action:'class',term:ctx.config.activeTerm,id:id.value,label:name.value}));section.append(create);
 }
 if(ctx.classes.length){const list=el('ul');for(const c of ctx.classes){const li=el('li',c.term+' · '+c.label+' · '+(c.status==='archived'?'Arquivada':'Ativa'));if(c.status!=='archived'&&/^20\d{2}\.[12]-[a-z0-9-]{1,45}$/.test(c.id)){
  const archive=el('form'),check=el('input');check.type='checkbox';check.required=true;const label=el('label','Confirmo arquivar esta turma sem excluir seus registros');label.prepend(check);
  archive.append(label,el('button','Arquivar turma'));bind(archive,()=>({action:'archive',term:c.term,id:c.id}));li.append(archive);
 }list.append(li);}section.append(list);}
 const cfg=el('form'),flags={};cfg.append(el('h3','Configuração dos módulos'));
 for(const [flag,title] of Object.entries({courseLessonsEnabled:'Curso e Leituras',presentationsEnabled:'Apresentações',quizEnabled:'Em Questão',voiceStudyEnabled:'Teoria em Voz Alta',attendanceCandidate:'Frequência administrativa'})){
  const l=el('label',title),box=el('input');box.type='checkbox';box.checked=ctx.config[flag]===true;flags[flag]=box;l.prepend(box);cfg.append(l);
 }
 cfg.append(el('p','Atendimento, frequência automática via QR e rotinas privadas de arquivos exigem configuração própria antes da ativação.'),el('button','Salvar configuração dos módulos'));
 bind(cfg,()=>({action:'modules',flags:Object.fromEntries(Object.entries(flags).map(([k,v])=>[k,v.checked]))}));section.append(cfg,status);root.replaceChildren(section);
}
