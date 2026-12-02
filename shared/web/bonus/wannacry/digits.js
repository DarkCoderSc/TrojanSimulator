// The original counter used a dot-matrix face. Draw its pixels explicitly so
// the host's installed fonts and font smoothing cannot change its spacing.
const glyphs={
 '0':['01110','10001','10011','10101','11001','10001','01110'],
 '1':['00100','01100','00100','00100','00100','00100','01110'],
 '2':['01110','10001','00001','00010','00100','01000','11111'],
 '3':['11110','00001','00001','01110','00001','00001','11110'],
 '4':['00010','00110','01010','10010','11111','00010','00010'],
 '5':['11111','10000','10000','11110','00001','00001','11110'],
 '6':['01110','10000','10000','11110','10001','10001','01110'],
 '7':['11111','00001','00010','00100','01000','01000','01000'],
 '8':['01110','10001','10001','01110','10001','10001','01110'],
 '9':['01110','10001','10001','01111','00001','00001','01110'],
 ':':['0','1','1','0','1','1','0']};
export function drawCounter(canvas,text){
 if(canvas.dataset.value===text)return;canvas.dataset.value=text;canvas.setAttribute('aria-label',text);
 const pitch=3,width=[...text].reduce((sum,c)=>sum+(c===':'?3:6)*pitch,0);
 canvas.width=width;canvas.height=23;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,width,23);ctx.fillStyle='#fff';let x=0;
 for(const char of text){const rows=glyphs[char];rows.forEach((row,y)=>[...row].forEach((p,col)=>{if(p==='1')ctx.fillRect(x+col*pitch,y*pitch,2,2);}));x+=(char===':'?3:6)*pitch;}
}
