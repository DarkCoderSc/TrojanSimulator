// Reconstructed shadow/glow layers for custom palettes. The preserved source
// bitmaps remain SourceGraphic; their actual pixels supply the shape and blur.
// These are an interpretation of flattened artwork, not recovered source layers.
const SVG_NS='http://www.w3.org/2000/svg';
const DEFINITIONS_ID='sub7-themed-logo-definitions';
export const LOGO_TONES=Object.freeze({
 panel:Object.freeze({id:'sub7-themed-panel-logo',backdropBlue:121,highlightBlue:169}),
 home:Object.freeze({id:'sub7-themed-home-logo',backdropBlue:38,highlightBlue:105})
});
// The home artwork has many low-contrast highlight pixels. A modest gamma lift
// makes those bevels visible without spreading or sharpening the original blur.
export const HOME_HIGHLIGHT_EXPONENT=.82;

// SVG matrix inputs use channels normalized to [0,1]. The alpha result clamps
// at 0/1, separating shadows below the original backdrop from highlights above.
export function logoAlphaMatrix(backdropBlue,highlightBlue,highlight=false){
 const divisor=highlight?highlightBlue-backdropBlue:backdropBlue;
 const slope=(highlight?255:-255)/divisor;
 const offset=highlight?-backdropBlue/divisor:1;
 return `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${slope} 0 ${offset}`;
}

export function installThemedLogoFilters(doc=document){
 if(doc.getElementById(DEFINITIONS_ID))return;
 const node=(name,attributes={})=>{
  const result=doc.createElementNS(SVG_NS,name);
  for(const [key,value]of Object.entries(attributes))result.setAttribute(key,String(value));
  return result;
 };
 const svg=node('svg',{id:DEFINITIONS_ID,width:0,height:0,'aria-hidden':'true',focusable:'false',class:'sub7-logo-filter-definitions'});
 const defs=node('defs');svg.append(defs);
 for(const [role,{id,backdropBlue,highlightBlue}]of Object.entries(LOGO_TONES)){
  const filter=node('filter',{id,x:0,y:0,width:'100%',height:'100%','color-interpolation-filters':'sRGB'});
  filter.append(
   node('feFlood',{class:'sub7-logo-base-'+role,result:'base'}),
   node('feColorMatrix',{in:'SourceGraphic',type:'matrix',values:logoAlphaMatrix(backdropBlue,highlightBlue),result:'shadowMask'}),
   node('feFlood',{class:'sub7-logo-shadow-'+role,result:'shadowColor'}),
   node('feComposite',{in:'shadowColor',in2:'shadowMask',operator:'in',result:'shadow'}),
   node('feComposite',{in:'shadow',in2:'base',operator:'over',result:'shaded'}),
   node('feColorMatrix',{in:'SourceGraphic',type:'matrix',values:logoAlphaMatrix(backdropBlue,highlightBlue,true),result:'glowMask'})
  );
  if(role==='home'){
   const lifted=node('feComponentTransfer',{in:'glowMask',result:'glowMask'});
   lifted.append(node('feFuncA',{type:'gamma',amplitude:1,exponent:HOME_HIGHLIGHT_EXPONENT,offset:0}));
   filter.append(lifted);
  }
  filter.append(
   node('feFlood',{class:'sub7-logo-glow-'+role,result:'glowColor'}),
   node('feComposite',{in:'glowColor',in2:'glowMask',operator:'in',result:'glow'}),
   node('feComposite',{in:'glow',in2:'shaded',operator:'over'})
  );
  defs.append(filter);
 }
 (doc.body||doc.documentElement).append(svg);
}
