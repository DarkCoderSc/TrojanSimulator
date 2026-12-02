import {el} from './dom.js';

// Warm the bundled console face before the short POST screen becomes visible.
if(typeof document!=='undefined')document.fonts?.load('16px "XP Console"').catch(()=>{});

// Rebuild the supplied POST screen as text and vector artwork. The source
// screenshot is kept for provenance, not enlarged to fill modern displays.
export function createBiosScreen(){
 return el('div',{class:'power-bios-content'},
  el('img',{class:'power-bios-energy',src:'/shared/windows-xp/boot/energy-star.svg',alt:'Energy Star — EPA Pollution Preventer',draggable:false}),
  el('div',{class:'power-bios-heading'},el('span',{class:'power-bios-award','aria-hidden':'true'}),
   el('pre',{text:'Award Modular BIOS v4.51PG, An Energy Star Ally\nCopyright (C) 1984-98, Award Software, Inc.'})),
  el('pre',{class:'power-bios-post',text:
   'W616BMS V1.3 111700\n\n'+
   'PENTIUM III-MMX CPU at 500 MHz         , Host Bus 100MHz\n'+
   'Memory Test :  393216K OK\n\n'+
   'Award Plug and Play BIOS Extension v1.0A\n'+
   'Copyright (C) 1998, Award Software, Inc.\n'+
   '  Detecting IDE Primary Master  ... 86B_CD00\n'+
   '  Detecting IDE Primary Slave   ... None\n'+
   '  Detecting IDE Secondary Master... None\n'+
   '  Detecting IDE Secondary Slave ... None\n\n'+
   'Floppy disk(s) fail (40)\n'+
   'CMOS checksum error - Defaults loaded'}),
  el('pre',{class:'power-bios-prompt'},'Press ',el('strong',{text:'F1'}),' to continue, ',el('strong',{text:'DEL'}),' to enter SETUP\n11/17/2000-i440ZX-W977-2A69KM4NC-00'));
}
