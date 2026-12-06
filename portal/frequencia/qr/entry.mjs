import {mount,capturePoint} from './ui.mjs';

// Keep globally disabled until the institutional backend, privacy and physical
// acceptance gates recorded in HOMOLOGACAO.md are all complete.
const service=null;
const stage=document.getElementById('estado');
mount({stage,button:document.getElementById('confirmar'),phase:stage.dataset.phase,service,point:capturePoint});
