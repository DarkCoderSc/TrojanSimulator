const SVG_NS='http://www.w3.org/2000/svg',FILTER_ID='shell-selection-tint';

// WebKit can ignore external SVG filter resources on HTML icons. Keep this
// definition in the desktop's own document, outside its replaceable shell.
export function installSelectionTint(doc=document){
 const existing=doc.getElementById(FILTER_ID);if(existing)return existing;
 const svg=doc.createElementNS(SVG_NS,'svg'),defs=doc.createElementNS(SVG_NS,'defs'),filter=doc.createElementNS(SVG_NS,'filter'),matrix=doc.createElementNS(SVG_NS,'feColorMatrix');
 svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 Object.assign(svg.style,{position:'absolute',overflow:'hidden',pointerEvents:'none'});
 filter.setAttribute('id',FILTER_ID);filter.setAttribute('color-interpolation-filters','sRGB');
 // Mix 22% XP selection blue into RGB without changing source alpha.
 matrix.setAttribute('type','matrix');matrix.setAttribute('values','.78 0 0 0 .04227  0 .78 0 0 .09145  0 0 .78 0 .16996  0 0 0 1 0');
 filter.append(matrix);defs.append(filter);svg.append(defs);doc.body.append(svg);
 return filter;
}
