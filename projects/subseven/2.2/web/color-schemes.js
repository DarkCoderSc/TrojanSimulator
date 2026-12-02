// Project appearance only. No desktop colors or media content are changed.
export const COLOR_GROUPS=[
 {name:'Windows',fields:[['title','Title bar'],['titleEnd','Title gradient end'],['titleText','Title text'],['titleGlyph','Caption glyphs'],['frame','Window frame'],['frameInset','Frame inset'],['separator','Window separators'],['background','Page background'],['panel','Status & panels'],['chrome','Toolbars & sidebars'],['chromeText','Toolbar text'],['text','Labels & text'],['tree','Navigation groups']]},
 {name:'Connection & status',fields:[['connection','Connection background'],['connectionText','Connection text'],['connectionButton','Connection button background'],['connectionButtonText','Connection button text'],['status','Status background'],['statusText','Status text']]},
 {name:'Caption inset',fields:[['captionInsetOuter','Outer inset edge'],['captionInsetBand','Inset band'],['captionInsetInner','Inner inset edge']]},
 {name:'Surface borders',fields:[['ruleBorder','Section rules'],['treeBorder','Tree connectors'],['menuBorder','Menu separators'],['progressBorder','Capture progress border'],['detailBorder','Control detail borders']]},
 {name:'Controls',fields:[['input','Input background'],['inputText','Input text'],['border','Input border'],['focus','Focused input'],['buttonText','Button text'],['buttonBorder','Button border'],['hover','Button hover'],['pressed','Button pressed'],['disabled','Disabled text']]},
 {name:'Spin buttons',fields:[['spinBackground','Arrow background'],['spinText','Arrow color'],['spinBorder','Arrow border'],['spinHover','Arrow hover'],['spinPressed','Arrow pressed'],['spinDisabled','Arrow disabled']]},
 {name:'Alternate controls',fields:[['altInput','Alternate input'],['altInputText','Alternate input text'],['altBorder','Alternate input border'],['altFocus','Alternate input focus'],['altButtonText','Alternate button text'],['altButtonBorder','Alternate button border'],['altHover','Alternate button hover'],['altPressed','Alternate button pressed']]},
 {name:'Lists',fields:[['list','List background'],['listText','List text'],['selection','Selected row'],['selectionText','Selected text'],['header','Inactive tree selection'],['headerText','Inactive tree text']]},
 {name:'List headers',fields:[['listHeader','Header background'],['listHeaderText','Header text'],['headerHighlight','Top / left edge'],['headerShadow','Bottom / right edge'],['headerFocus','Resize focus']]},
 {name:'Menus',fields:[['menu','Menu background'],['menuText','Menu text'],['menuSelection','Selected menu item']]},
 {name:'Progress',fields:[['gauge','Scanner & queue fill'],['transfer','Transfer monitor fill'],['progressBackground','Progress background'],['progressText','Progress text']]},
 {name:'Console',fields:[['consoleBackground','Output background'],['consoleText','Output text'],['consoleInput','Command background'],['consoleInputText','Command text'],['consoleReply','Reply text'],['consoleScript','Script text']]},
 {name:'Large logo',fields:[['logoBackground','Logo backdrop'],['logoHighlight','Logo highlights'],['logoShadow','Logo shadows']]}
];
export const COLOR_KEYS=Object.freeze(COLOR_GROUPS.flatMap(group=>group.fields.map(([key])=>key)));
const PALETTE_KEYS=Object.freeze([...COLOR_KEYS,'titleGradient','frameWidth','innerBorderWidth','mainInnerBorderWidth','captionInsetWidth','webcamBottomExtra','design','surfaceStyle']);
const CONTROL_ROLE_KEYS=Object.freeze(COLOR_GROUPS.filter(group=>['Spin buttons','Alternate controls'].includes(group.name)).flatMap(group=>group.fields.map(([key])=>key)));
const HEADER_ROLE_KEYS=Object.freeze(COLOR_GROUPS.find(group=>group.name==='List headers').fields.map(([key])=>key));
const CAPTION_INSET_KEYS=Object.freeze(COLOR_GROUPS.find(group=>group.name==='Caption inset').fields.map(([key])=>key));
const CONSOLE_SURFACE_KEYS=Object.freeze(['consoleBackground','consoleText','consoleInput','consoleInputText']);
const CONNECTION_BUTTON_KEYS=Object.freeze(['connectionButton','connectionButtonText']);
const BAND_ROLE_KEYS=Object.freeze(['connection','connectionText','status','statusText','ruleBorder','treeBorder','menuBorder','progressBorder','detailBorder']);
const SURFACE_ROLE_KEYS=Object.freeze(['separator','progressBackground','progressText','consoleReply','consoleScript',...CONSOLE_SURFACE_KEYS]);
const LEGACY_COLOR_KEYS=COLOR_KEYS.filter(key=>!['titleEnd','titleGlyph','logoBackground','logoHighlight','logoShadow','chrome','chromeText','frameInset',...CONTROL_ROLE_KEYS,...HEADER_ROLE_KEYS,...CAPTION_INSET_KEYS,...SURFACE_ROLE_KEYS,...BAND_ROLE_KEYS,...CONNECTION_BUTTON_KEYS].includes(key));
const CONTROL_SOURCE_KEYS=['chrome','chromeText','panel','input','inputText','border','focus','buttonText','buttonBorder','hover','pressed','disabled'];
const fatsie={background:'#000000',panel:'#004080',text:'#ffffff',title:'#8080ff',titleText:'#ffffff',frame:'#808080',border:'#808080',
 input:'#000000',inputText:'#ffffff',focus:'#004080',buttonText:'#ffffff',buttonBorder:'#8080ff',hover:'#000080',pressed:'#8080ff',disabled:'#808080',
 list:'#004080',listText:'#ffffff',selection:'#316ac5',selectionText:'#ffffff',header:'#ece9d8',headerText:'#000000',tree:'#8080ff',
 menu:'#000000',menuText:'#ffffff',menuSelection:'#8080ff',gauge:'#8080ff',transfer:'#004080',
 titleGradient:false,titleEnd:'#8080ff',logoBackground:'#121626',logoHighlight:'#3b4669',logoShadow:'#000000',
 chrome:'#004080',chromeText:'#ffffff',frameInset:'#000000',frameWidth:1,design:'sub7'};
// Sampled from Malware Museum's Optix Pro 1.33 screenshots. Hover/pressed and
// equivalent Sub7-only surfaces are adaptations; see the build evidence.
const optix={...fatsie,background:'#000000',panel:'#0e3c00',text:'#ff8000',title:'#0e3c00',titleText:'#80ff89',frame:'#80ff89',border:'#80ff89',
 inputText:'#80ff89',focus:'#0e3c00',buttonText:'#ff8000',buttonBorder:'#80ff89',hover:'#0e3c00',pressed:'#1e5914',disabled:'#697966',
 list:'#000000',listText:'#ff8000',tree:'#80ff89',menuText:'#80ff89',menuSelection:'#0e3c00',gauge:'#ffffff',transfer:'#ffffff',
 titleEnd:'#0e3c00',logoBackground:'#14220f',logoHighlight:'#659c48',chrome:'#0e3c00',chromeText:'#ff8000'};
// Joker 1.01 reference: https://www.malware.museum/release/joker/101/
// Its captured UI uses pure red ink/outlines on black. Hover, selection and
// SubSeven-only surfaces adapt that palette without introducing a new design.
const joker={...fatsie,background:'#000000',panel:'#000000',chrome:'#000000',chromeText:'#ff0000',text:'#ff0000',
 title:'#000000',titleEnd:'#000000',titleText:'#ff0000',titleGlyph:'#ff0000',frame:'#ff0000',frameInset:'#000000',border:'#ff0000',
 input:'#000000',inputText:'#ff0000',focus:'#000000',buttonText:'#ff0000',buttonBorder:'#ff0000',hover:'#200000',pressed:'#400000',disabled:'#804040',
 list:'#000000',listText:'#ff0000',selection:'#600000',selectionText:'#ffffff',header:'#000000',headerText:'#ff0000',tree:'#ff0000',
 menu:'#000000',menuText:'#ff0000',menuSelection:'#200000',gauge:'#300000',transfer:'#300000',
 connection:'#000000',connectionText:'#ff0000',connectionButton:'#000000',connectionButtonText:'#ff0000',status:'#000000',statusText:'#ff0000',
 separator:'#ff0000',ruleBorder:'#ff0000',treeBorder:'#ff0000',menuBorder:'#ff0000',progressBorder:'#ff0000',detailBorder:'#ff0000',
 progressBackground:'#000000',progressText:'#ff0000',consoleBackground:'#000000',consoleText:'#ff0000',consoleInput:'#000000',consoleInputText:'#ff0000',
 consoleReply:'#ff6060',consoleScript:'#ffaaaa',logoBackground:'#000000',logoHighlight:'#ff0000',logoShadow:'#380000',surfaceStyle:'separated'};
// Primary colors sampled from the six supplied Malware Museum releases.
// Interaction states and Sub7-only surfaces are adaptations; see build evidence.
const museumSchemes=[
 {
  "id": "net-devil",
  "name": "Net Devil",
  "colors": {
   "design": "net-devil",
   "background": "#006699",
   "panel": "#006699",
   "chrome": "#d8d0c8",
   "chromeText": "#000000",
   "frameInset": "#000000",
   "frameWidth": 2,
   "text": "#d8d0c8",
   "title": "#006699",
   "titleEnd": "#006699",
   "titleGradient": false,
   "titleText": "#d8d0c8",
   "frame": "#d8d0c8",
   "border": "#646464",
   "input": "#d8d0c8",
   "inputText": "#000000",
   "focus": "#ffffff",
   "buttonText": "#d8d0c8",
   "buttonBorder": "#d8d0c8",
   "hover": "#005580",
   "pressed": "#004466",
   "disabled": "#8298a3",
   "list": "#006699",
   "listText": "#d8d0c8",
   "selection": "#004466",
   "selectionText": "#ffffff",
   "header": "#d8d0c8",
   "headerText": "#000000",
   "tree": "#ffffff",
   "menu": "#d8d0c8",
   "menuText": "#000000",
   "menuSelection": "#92b8c9",
   "gauge": "#d8d0c8",
   "transfer": "#d8d0c8",
   "logoBackground": "#123344",
   "logoHighlight": "#5ca6c3",
   "logoShadow": "#000a12"
  }
 },
 {
  "id": "cyn",
  "name": "Cyn",
  "colors": {
   "background": "#000000",
   "panel": "#303030",
   "text": "#c0c0c0",
   "title": "#303030",
   "titleEnd": "#303030",
   "titleGradient": false,
   "titleText": "#ffffff",
   "frame": "#808080",
   "border": "#808080",
   "input": "#000000",
   "inputText": "#c0c0c0",
   "focus": "#303030",
   "buttonText": "#c0c0c0",
   "buttonBorder": "#808080",
   "hover": "#303030",
   "pressed": "#505050",
   "disabled": "#808080",
   "list": "#303030",
   "listText": "#c0c0c0",
   "selection": "#606060",
   "selectionText": "#ffffff",
   "header": "#ece9d8",
   "headerText": "#000000",
   "tree": "#c0c0c0",
   "menu": "#000000",
   "menuText": "#c0c0c0",
   "menuSelection": "#303030",
   "gauge": "#808080",
   "transfer": "#808080",
   "logoBackground": "#1c1c1c",
   "logoHighlight": "#909090",
   "logoShadow": "#000000"
  }
 },
 {
  "id": "fearless-crew",
  "name": "Fearless Crew",
  "colors": {
   "background": "#c8c8c8",
   "panel": "#c8c8c8",
   "text": "#000000",
   "title": "#000000",
   "titleEnd": "#000000",
   "titleGradient": false,
   "titleText": "#ffffff",
   "frame": "#000000",
   "border": "#000000",
   "input": "#ffffff",
   "inputText": "#000000",
   "focus": "#eeeeee",
   "buttonText": "#000000",
   "buttonBorder": "#000000",
   "hover": "#dddddd",
   "pressed": "#a0a0a0",
   "disabled": "#777777",
   "list": "#c8c8c8",
   "listText": "#000000",
   "selection": "#606060",
   "selectionText": "#ffffff",
   "header": "#ece9d8",
   "headerText": "#000000",
   "tree": "#000000",
   "menu": "#c8c8c8",
   "menuText": "#000000",
   "menuSelection": "#a0a0a0",
   "gauge": "#404040",
   "transfer": "#404040",
   "logoBackground": "#202020",
   "logoHighlight": "#b0b0b0",
   "logoShadow": "#000000"
  }
 },
 {
  "id": "naked-crew",
  "name": "Naked Crew",
  "colors": {
   "background": "#ffffff",
   "panel": "#ffffff",
   "text": "#000000",
   "title": "#ff0000",
   "titleEnd": "#ff0000",
   "titleGradient": false,
   "titleText": "#ffffff",
   "frame": "#000000",
   "border": "#000000",
   "input": "#ffffff",
   "inputText": "#000000",
   "focus": "#ffe6e6",
   "buttonText": "#000000",
   "buttonBorder": "#000000",
   "hover": "#ffe6e6",
   "pressed": "#ffb0b0",
   "disabled": "#808080",
   "list": "#ffffff",
   "listText": "#000000",
   "selection": "#cc0000",
   "selectionText": "#ffffff",
   "header": "#ece9d8",
   "headerText": "#000000",
   "tree": "#c00000",
   "menu": "#ffffff",
   "menuText": "#000000",
   "menuSelection": "#ffb0b0",
   "gauge": "#ff0000",
   "transfer": "#ff0000",
   "logoBackground": "#2b1010",
   "logoHighlight": "#ff6666",
   "logoShadow": "#080000"
  }
 },
 {
  "id": "mosucker",
  "name": "MoSucker",
  "colors": {
   "design": "mosucker",
   "background": "#000000",
   "panel": "#004000",
   "text": "#00c000",
   "title": "#000000",
   "titleEnd": "#00dc00",
   "titleGradient": true,
   "titleText": "#00c000",
   "frame": "#004000",
   "border": "#004000",
   "input": "#004000",
   "inputText": "#00c000",
   "focus": "#005800",
   "buttonText": "#00c000",
   "buttonBorder": "#004000",
   "hover": "#003000",
   "pressed": "#005800",
   "disabled": "#346834",
   "list": "#004000",
   "listText": "#00c000",
   "selection": "#00a000",
   "selectionText": "#000000",
   "header": "#004000",
   "headerText": "#00c000",
   "tree": "#00c000",
   "menu": "#000000",
   "menuText": "#00c000",
   "menuSelection": "#004000",
   "gauge": "#00c000",
   "transfer": "#00c000",
   "logoBackground": "#082408",
   "logoHighlight": "#40d440",
   "logoShadow": "#000000"
  }
 },
 {
  "id": "y3k",
  "name": "Y3K",
  "colors": {
   "background": "#ffffff",
   "panel": "#ffffff",
   "text": "#0b2b59",
   "title": "#0b2b59",
   "titleEnd": "#0b2b59",
   "titleGradient": false,
   "titleText": "#ffffff",
   "frame": "#0b2b59",
   "border": "#0b2b59",
   "input": "#ffffff",
   "inputText": "#0b2b59",
   "focus": "#e5edf8",
   "buttonText": "#0b2b59",
   "buttonBorder": "#0b2b59",
   "hover": "#e5edf8",
   "pressed": "#adc5e5",
   "disabled": "#7a879a",
   "list": "#ffffff",
   "listText": "#0b2b59",
   "selection": "#0b55b1",
   "selectionText": "#ffffff",
   "header": "#ece9d8",
   "headerText": "#0b2b59",
   "tree": "#0b2b59",
   "menu": "#ffffff",
   "menuText": "#0b2b59",
   "menuSelection": "#adc5e5",
   "gauge": "#0b2b59",
   "transfer": "#0b2b59",
   "logoBackground": "#101b2e",
   "logoHighlight": "#668fc0",
   "logoShadow": "#00040b"
  }
 }
];
// Preset roles belong to the component, not to one particular header. The
// default is the recovered FlatControls appearance, including its blue hover.
const controlOverrides={
 fatsie:{spinBackground:'#004080',spinText:'#000000',spinBorder:'#808080',spinHover:'#0b5092',spinPressed:'#8080ff',spinDisabled:'#153b60',
  altInput:'#000000',altInputText:'#ffffff',altBorder:'#808080',altFocus:'#004080',altButtonText:'#ffffff',altButtonBorder:'#8080ff',altHover:'#000080',altPressed:'#8080ff'},
 optix:{spinBackground:'#0e3c00',spinText:'#80ff89',spinBorder:'#80ff89',spinHover:'#1e5914',spinPressed:'#2c6b20',spinDisabled:'#172617'},
 'net-devil':{spinBackground:'#d8d0c8',spinText:'#000000',spinBorder:'#646464',spinHover:'#eee9e3',spinPressed:'#b8b0a8',spinDisabled:'#c5beb7',
  altButtonText:'#000000',altButtonBorder:'#ffffff',altHover:'#d8d0c8',altPressed:'#d8d0c8'},
 cyn:{spinBackground:'#303030',spinText:'#c0c0c0',spinBorder:'#808080',spinHover:'#404040',spinPressed:'#505050',spinDisabled:'#252525'},
 'fearless-crew':{spinBackground:'#c8c8c8',spinText:'#000000',spinBorder:'#808080',spinHover:'#dddddd',spinPressed:'#a0a0a0',spinDisabled:'#b8b8b8'},
 'naked-crew':{spinBackground:'#ffffff',spinText:'#000000',spinBorder:'#808080',spinHover:'#ffe6e6',spinPressed:'#ffb0b0',spinDisabled:'#e8e8e8'},
 mosucker:{spinBackground:'#002b00',spinText:'#00dc00',spinBorder:'#00a000',spinHover:'#004000',spinPressed:'#005800',spinDisabled:'#142814',
  altInput:'#000000',altInputText:'#00c000',altBorder:'#00a000',altFocus:'#002800',altButtonText:'#00c000',altButtonBorder:'#00a000',altHover:'#002800',altPressed:'#003c00'},
 joker:{spinBackground:'#000000',spinText:'#ff0000',spinBorder:'#ff0000',spinHover:'#200000',spinPressed:'#400000',spinDisabled:'#000000'},
 y3k:{spinBackground:'#e5edf8',spinText:'#0b2b59',spinBorder:'#6d7f98',spinHover:'#d0def0',spinPressed:'#adc5e5',spinDisabled:'#e1e4e8'}
};
function controlDefaults(colors,id){
 const border=contrast(colors.chrome,colors.border)>=3?colors.border:readableInk(colors.chrome,colors.inputText);
 return {spinBackground:colors.chrome,spinText:readableInk(colors.chrome,colors.text),spinBorder:border,spinHover:colors.hover,spinPressed:colors.pressed,spinDisabled:colors.chrome,
  altInput:colors.input,altInputText:colors.inputText,altBorder:border,altFocus:colors.focus,
  altButtonText:readableInk(colors.chrome,colors.buttonText),altButtonBorder:contrast(colors.chrome,colors.buttonBorder)>=3?colors.buttonBorder:readableInk(colors.chrome,colors.buttonText),
  altHover:colors.hover,altPressed:colors.pressed,...controlOverrides[id]};
}
function listHeaderDefaults(colors,id){
 // header/headerText also served inactive tree selections in older palettes.
 // Keep those values intact and give the complete column header its own roles.
 return {listHeader:colors.header,listHeaderText:colors.headerText,
  headerHighlight:'#ffffff',headerShadow:'#808080',headerFocus:'#000000',
  ...(id==='mosucker'?{listHeader:'#002000',headerHighlight:'#000000',headerShadow:'#000000',headerFocus:'#00c000'}:{}),
  ...(id==='joker'?{headerHighlight:'#ff0000',headerShadow:'#ff0000',headerFocus:'#ff0000'}:{})};
}
// These four adaptations distinguish command chrome, editable fields and
// results while retaining each source palette's identity. The recovered
// default and the Optix/Cyn/MoSucker palettes are intentionally untouched.
const readabilityOverrides={
 'fearless-crew':{chrome:'#b8bcc0',chromeText:'#17191b',text:'#17191b',inputText:'#17191b',buttonText:'#17191b',buttonBorder:'#4c5157',
  hover:'#e5e7e9',pressed:'#9fa5ac',disabled:'#626970',list:'#f2f3f4',listText:'#17191b',selection:'#3e454d',
  header:'#d5d7da',headerText:'#17191b',menu:'#e7e9eb',menuText:'#17191b',menuSelection:'#c0c6cc',
  gauge:'#4b5158',transfer:'#4b5158',separator:'#737d89',progressBackground:'#24282d',progressText:'#ffffff',consoleReply:'#725000',consoleScript:'#236000'},
 'naked-crew':{background:'#fffafa',panel:'#f3e5e5',chrome:'#f3e5e5',chromeText:'#501515',text:'#501515',
  title:'#c00000',titleEnd:'#c00000',frame:'#5c2020',frameInset:'#fffafa',border:'#945959',inputText:'#501515',
  buttonText:'#501515',buttonBorder:'#9d3333',hover:'#fae4e4',pressed:'#e9b9b9',disabled:'#8a6262',listText:'#501515',
  selection:'#b00000',header:'#e7cdcd',headerText:'#421414',tree:'#9d2020',menu:'#fffafa',menuText:'#501515',menuSelection:'#e9b9b9',
  gauge:'#b00000',transfer:'#b00000',separator:'#b87b7b',progressBackground:'#5c1010',progressText:'#ffffff',consoleReply:'#805000',consoleScript:'#286000'},
 y3k:{background:'#f7f9fc',panel:'#dce7f5',chrome:'#dce7f5',chromeText:'#0b2b59',frameInset:'#f7f9fc',border:'#7288a5',
  buttonBorder:'#3d5d88',disabled:'#63758c',header:'#c7d7eb',menu:'#f7f9fc',menuSelection:'#d0def0',transfer:'#37638f',
  separator:'#617d9f',progressBackground:'#0b2b59',progressText:'#ffffff',consoleReply:'#775400',consoleScript:'#206036'},
 'net-devil':{text:'#f3eee8',titleText:'#f3eee8',input:'#f5f1eb',buttonText:'#f3eee8',list:'#d8d0c8',listText:'#000000',
  selection:'#006699',selectionText:'#ffffff',disabled:'#a6bbc6',transfer:'#006699',
  separator:'#143a4c',progressBackground:'#034d6a',progressText:'#ffffff',consoleReply:'#665000',consoleScript:'#006000'}
};
const presetSources=[
 {id:'fatsie',name:'Sub7 Fatsie',colors:fatsie},
 {id:'optix',name:'Optix Pro',colors:optix},
 ...museumSchemes.map(scheme=>({...scheme,colors:{chrome:scheme.colors.panel,chromeText:scheme.colors.text,frameInset:scheme.colors.background,frameWidth:1,design:'sub7',...scheme.colors}})),
 {id:'joker',name:'Joker',colors:joker}
];
function consoleDefaults(colors){
 if(colors.design==='net-devil')return {consoleBackground:colors.chrome,consoleText:colors.chromeText,consoleInput:colors.chrome,consoleInputText:colors.chromeText};
 // The old surface marker is only a migration hint for missing console roles.
 // Painting consumes the same explicit tokens for every palette.
 if(colors.surfaceStyle==='separated')return {consoleBackground:colors.input,consoleText:colors.inputText,consoleInput:colors.input,consoleInputText:colors.inputText};
 return {consoleBackground:'#242829',consoleText:'#ffffff',consoleInput:colors.panel,consoleInputText:colors.inputText};
}
function surfaceDefaults(colors){return {separator:colors.background,progressBackground:'#000000',progressText:colors.text,
 consoleReply:colors.design==='net-devil'?'#665000':'#ffff00',consoleScript:colors.design==='net-devil'?'#006000':'#00ff00',...consoleDefaults(colors)};}
function bandDefaults(colors){return {connection:colors.chrome,connectionText:colors.chromeText,status:colors.panel,statusText:colors.text,
 ruleBorder:colors.text,treeBorder:colors.tree,menuBorder:colors.panel,progressBorder:colors.chrome,detailBorder:'#808080'};}
function connectionButtonDefaults(colors){return {connectionButton:colors.connection??colors.chrome,connectionButtonText:colors.connectionText??colors.chromeText};}
const completePalette=(colors,id)=>({surfaceStyle:'legacy',titleGlyph:'#000000',...surfaceDefaults(colors),...bandDefaults(colors),...connectionButtonDefaults(colors),
 captionInsetOuter:'#000000',captionInsetBand:'#ffffff',captionInsetInner:'#000000',...colors,...controlDefaults(colors,id),...listHeaderDefaults(colors,id),
 innerBorderWidth:id==='fatsie'?2:1,mainInnerBorderWidth:1,captionInsetWidth:id==='y3k'?1:0,webcamBottomExtra:id==='fatsie'?1:0});
const previousPresets=presetSources.filter(scheme=>Object.hasOwn(readabilityOverrides,scheme.id)).map(scheme=>({...scheme,colors:completePalette(scheme.colors,scheme.id)}));
// Net Devil formerly painted blue result lists but gray memos through CSS.
// Upgrade only that exact preset when both become the shared result surface.
const previousNetDevil=presetSources.find(scheme=>scheme.id==='net-devil');
previousPresets.push({...previousNetDevil,colors:completePalette({...previousNetDevil.colors,...readabilityOverrides['net-devil'],
 surfaceStyle:'separated',list:'#034d6a',listText:'#f3eee8',selection:'#d8d0c8',selectionText:'#07354b'},'net-devil')});
// Preserve the complete former Y3K palette for exact-preset migration. A
// customized saved palette remains untouched, including its chosen widths.
const previousY3k=presetSources.find(scheme=>scheme.id==='y3k');
previousPresets.push({...previousY3k,colors:completePalette({...previousY3k.colors,...readabilityOverrides.y3k,surfaceStyle:'separated'},'y3k')});
const y3kRefinement={background:'#ffffff',panel:'#ffffff',chrome:'#ffffff',frameInset:'#ffffff',frame:'#000000',border:'#000000',separator:'#000000',
 connection:'#19223b',connectionText:'#ffffff',connectionButton:'#ffffff',connectionButtonText:'#0b2b59',status:'#0b2b59',statusText:'#ffffff',
 ruleBorder:'#000000',treeBorder:'#000000',menuBorder:'#000000',progressBorder:'#000000',detailBorder:'#000000',
 buttonBorder:'#000000',focus:'#ffffff',hover:'#ffffff',pressed:'#ffffff',header:'#ffffff',menu:'#ffffff',menuSelection:'#ffffff',
 spinBackground:'#ffffff',spinBorder:'#000000',spinHover:'#ffffff',spinPressed:'#ffffff',spinDisabled:'#ffffff',
 altBorder:'#000000',altButtonBorder:'#000000',altFocus:'#ffffff',altHover:'#ffffff',altPressed:'#ffffff',
 listHeader:'#ffffff',headerHighlight:'#000000',headerShadow:'#000000',headerFocus:'#000000'};
const compatibleSchemes=Object.freeze(presetSources.map(scheme=>{
 const colors={...scheme.colors,...readabilityOverrides[scheme.id],...(Object.hasOwn(readabilityOverrides,scheme.id)?{surfaceStyle:'separated'}:{})};
 return Object.freeze({...scheme,colors:Object.freeze({...completePalette(colors,scheme.id),...(scheme.id==='y3k'?y3kRefinement:{})})});
}));
// Retired presets remain migration references for saved/custom palettes, not
// selectable options. Their component styling is retained only for those saves.
export const COLOR_SCHEMES=Object.freeze(compatibleSchemes.filter(scheme=>scheme.id!=='net-devil'));
export const COLOR_STORAGE_KEY='trojan-emulator:subseven/2.2:colors';
export const cssColorVariable=key=>'--sub7-'+key.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());
export function normalizeColor(value,fallback='#000000'){
 if(typeof value!=='string')return fallback;
 const color=value.trim().toLowerCase();
 if(/^#[a-f0-9]{6}$/.test(color))return color;
 if(/^#[a-f0-9]{3}$/.test(color))return '#'+[...color.slice(1)].map(c=>c+c).join('');
 return fallback;
}
export function normalizeFrameWidth(value,fallback=1){return Number.isFinite(value)?Math.max(1,Math.min(4,Math.round(value))):fallback;}
export function normalizeInnerBorderWidth(value,fallback=2){return normalizeFrameWidth(value,fallback);}
export function normalizeCaptionInsetWidth(value,fallback=0){return Number.isFinite(value)?Math.max(0,Math.min(4,Math.round(value))):fallback;}
export function normalizePalette(value){
 // Version 10 named this decoration for both caption and connection header.
 // Read those aliases only; all subsequent saves use caption-only names.
 if(value&&typeof value==='object'&&['Width','Outer','Band','Inner'].some(part=>Object.hasOwn(value,'headerInset'+part))){
  const old=value;value={...old};
  for(const part of ['Width','Outer','Band','Inner'])if(!Object.hasOwn(old,'captionInset'+part)&&Object.hasOwn(old,'headerInset'+part))value['captionInset'+part]=old['headerInset'+part];
  // Only the exact shipped Y3K preset adopts its thinner default. A custom
  // palette keeps its selected width even when that width was two pixels.
  const y3k=compatibleSchemes.find(scheme=>scheme.id==='y3k').colors;
  if(!Object.hasOwn(old,'captionInsetWidth')&&old.headerInsetWidth===2&&
   PALETTE_KEYS.every(key=>(key==='titleGlyph'&&!Object.hasOwn(value,key))||(Object.hasOwn(value,key)&&(key==='captionInsetWidth'||value[key]===y3k[key]))))value.captionInsetWidth=1;
 }
 // Only an unchanged saved preset adopts the refined version. Any customized
 // color, caption mode, frame or component family remains user-owned.
 const previous=previousPresets.find(scheme=>LEGACY_COLOR_KEYS.every(key=>value&&Object.hasOwn(value,key)&&normalizeColor(value[key])===scheme.colors[key])&&
  PALETTE_KEYS.every(key=>!Object.hasOwn(value,key)||value[key]===scheme.colors[key]));
 if(previous)return {...compatibleSchemes.find(scheme=>scheme.id===previous.id).colors};
 // Recognize older preset colors before filling new logo/chrome/frame roles.
 // In particular a saved Net Devil palette should receive its gray toolbar.
 const fallback=compatibleSchemes.find(scheme=>LEGACY_COLOR_KEYS.every(key=>value&&Object.hasOwn(value,key)&&normalizeColor(value[key])===scheme.colors[key]))?.colors||COLOR_SCHEMES[0].colors;
 const colors={...Object.fromEntries(COLOR_KEYS.map(key=>[key,normalizeColor(value&&Object.hasOwn(value,key)?value[key]:null,fallback[key])])),
  titleGradient:!!(value&&Object.hasOwn(value,'titleGradient')&&value.titleGradient===true),
  frameWidth:normalizeFrameWidth(value&&Object.hasOwn(value,'frameWidth')?value.frameWidth:null,fallback.frameWidth),
  // Keep a preset's component style when its colors become a custom palette.
  design:value&&Object.hasOwn(value,'design')&&['sub7','net-devil','mosucker'].includes(value.design)?value.design:fallback.design,
  // Retained for saved-palette compatibility; shared CSS does not branch on
  // this marker. Newly introduced console roles can infer their old paint.
  surfaceStyle:value&&Object.hasOwn(value,'surfaceStyle')&&['legacy','separated'].includes(value.surfaceStyle)?value.surfaceStyle:fallback.surfaceStyle};
 // Old customized palettes may differ only in a caption/logo. Inherit their
 // component family's defaults; otherwise derive missing roles from their own
 // controls instead of unexpectedly inserting blue Fatsie arrow buttons.
 const family=compatibleSchemes.find(scheme=>CONTROL_SOURCE_KEYS.every(key=>colors[key]===scheme.colors[key]));
 // Older palettes have no gutter setting. Follow their recognizable control
 // family without overwriting any saved color or an explicitly chosen width.
 const frameFamily=family?.colors||fallback;
 colors.innerBorderWidth=normalizeInnerBorderWidth(value?.innerBorderWidth,frameFamily.innerBorderWidth);
 colors.mainInnerBorderWidth=normalizeFrameWidth(value?.mainInnerBorderWidth);
 // Recognize old Y3K controls even when unrelated caption or logo colors were
 // customized. All other missing inset settings remain disabled.
 const insetFamily=family||previousPresets.find(scheme=>CONTROL_SOURCE_KEYS.every(key=>colors[key]===scheme.colors[key]));
 colors.captionInsetWidth=normalizeCaptionInsetWidth(value?.captionInsetWidth,insetFamily?.id==='y3k'?1:0);
 colors.webcamBottomExtra=value?.webcamBottomExtra===0||value?.webcamBottomExtra===1?value.webcamBottomExtra:frameFamily.webcamBottomExtra;
 // MoSucker previously shared the generic component style. Upgrade saved
 // controls, including palettes with customized captions, and keep the family
 // when subsequent color edits make the selected scheme "custom".
 if(colors.design==='sub7'&&family?.id==='mosucker')colors.design='mosucker';
 const defaults=family?.colors||controlDefaults(colors);
 for(const key of CONTROL_ROLE_KEYS)colors[key]=normalizeColor(value&&Object.hasOwn(value,key)?value[key]:null,defaults[key]);
 // Recognize saved header families even after an unrelated caption edit. A
 // customized legacy header keeps its chosen fill/text and original bevel.
 const headerFamily=compatibleSchemes.find(scheme=>['header','headerText','panel'].every(key=>colors[key]===scheme.colors[key]));
 const headers=headerFamily?.colors||listHeaderDefaults(colors);
 for(const key of HEADER_ROLE_KEYS)colors[key]=normalizeColor(value&&Object.hasOwn(value,key)?value[key]:null,headers[key]);
 const surfaceFamily=compatibleSchemes.find(scheme=>['background','chrome','text','transfer','design'].every(key=>colors[key]===scheme.colors[key]));
 const surfaces=surfaceFamily?.colors||surfaceDefaults(colors);
 for(const key of SURFACE_ROLE_KEYS)colors[key]=normalizeColor(value&&Object.hasOwn(value,key)?value[key]:null,surfaces[key]);
 // Missing console fields inherit the saved palette's own surfaces, including
 // custom input/chrome colors, instead of borrowing an unrelated preset.
 const console=consoleDefaults(colors);
 for(const key of CONSOLE_SURFACE_KEYS)colors[key]=normalizeColor(value&&Object.hasOwn(value,key)?value[key]:null,console[key]);
 const bandFamily=compatibleSchemes.find(scheme=>['background','panel','chrome','text','chromeText','title'].every(key=>colors[key]===scheme.colors[key]));
 const bands=bandFamily?.colors||bandDefaults(colors);
 for(const key of BAND_ROLE_KEYS)colors[key]=normalizeColor(value&&Object.hasOwn(value,key)?value[key]:null,bands[key]);
 // Connection buttons may contrast with their band. Older custom palettes
 // inherit their own band paint; recognizable Y3K controls gain white faces.
 const connectionFamily=compatibleSchemes.find(scheme=>['connection','connectionText','chrome','chromeText','input','inputText'].every(key=>colors[key]===scheme.colors[key]));
 const connectionButtons=connectionFamily?.colors||connectionButtonDefaults(colors);
 for(const key of CONNECTION_BUTTON_KEYS)colors[key]=normalizeColor(value&&Object.hasOwn(value,key)?value[key]:null,connectionButtons[key]);
 return colors;
}
export function schemeFor(colors){return COLOR_SCHEMES.find(scheme=>PALETTE_KEYS.every(key=>colors[key]===scheme.colors[key]))?.id||'custom';}
export function customSwatches(value){return Array.from({length:16},(_,i)=>normalizeColor(Array.isArray(value)?value[i]:null));}
function luminance(color){
 const [r,g,b]=color.slice(1).match(/../g).map(channel=>{const c=parseInt(channel,16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
 return r*.2126+g*.7152+b*.0722;
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
// Caption/control glyphs must remain visible even on a black caption. Preserve
// the historical ink whenever it already contrasts, including all Fatsie inks.
function readableInk(background,preferred){
 const bg=luminance(background),fg=luminance(preferred);
 if((Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=3)return preferred;
 return (bg+.05)/.05>=1.05/(bg+.05)?'#000000':'#ffffff';
}
export function paletteVariables(colors){
 const vars=Object.fromEntries(COLOR_KEYS.filter(key=>key!=='titleGlyph').map(key=>[cssColorVariable(key),colors[key]]));
 // Existing palettes retain their recovered black emblem/control strokes.
 // Monochrome palettes can supply the same semantic ink as their caption text.
 vars['--sub7-title-glyph']=colors.titleGlyph;
 vars['--sub7-caption-background']=colors.titleGradient?`linear-gradient(to right, ${colors.title}, ${colors.titleEnd})`:colors.title;
 vars['--sub7-caption-control-ink']=readableInk(colors.titleGradient?colors.titleEnd:colors.title,colors.titleGlyph);
 vars['--sub7-caption-pressed-ink']=readableInk(colors.background,contrast(colors.background,colors.title)>=3?colors.title:colors.titleGlyph);
 vars['--sub7-radio-mark']=readableInk(colors.input,contrast(colors.input,colors.title)>=3?colors.title:colors.titleGlyph);
 vars['--sub7-spin-ink']=colors.spinText;
 vars['--sub7-frame-width']=normalizeFrameWidth(colors.frameWidth)+'px';
 vars['--sub7-inner-border-width']=normalizeInnerBorderWidth(colors.innerBorderWidth)+'px';
 vars['--sub7-main-inner-border-width']=normalizeFrameWidth(colors.mainInnerBorderWidth)+'px';
 const insetWidth=normalizeCaptionInsetWidth(colors.captionInsetWidth),insetPadding=insetWidth>0?insetWidth+1:0;
 vars['--sub7-caption-inset-width']=insetWidth+'px';
 vars['--sub7-caption-inset-padding']=insetPadding+'px';
 vars['--sub7-caption-extra']=insetPadding*2+'px';
 vars['--sub7-webcam-bottom-extra']=(colors.webcamBottomExtra===0?0:1)+'px';
 // Main-client/capture toolbars retain their genuine one-pixel divider in
 // the original appearance; explicit width edits use the chosen thickness.
 const innerWidth=normalizeInnerBorderWidth(colors.innerBorderWidth);
 vars['--sub7-compact-divider-width']=(innerWidth===2&&colors.webcamBottomExtra===1?1:innerWidth)+'px';
 vars['--sub7-alt-hover-ink']=readableInk(colors.altHover,colors.altButtonText);
 vars['--sub7-alt-pressed-ink']=readableInk(colors.altPressed,colors.altButtonText);
 vars['--sub7-chrome-button-border']=colors.altButtonBorder;
 vars['--sub7-chrome-hover-ink']=vars['--sub7-alt-hover-ink'];
 vars['--sub7-chrome-pressed-ink']=vars['--sub7-alt-pressed-ink'];
 return vars;
}

export class Sub7Appearance{
 constructor({root,storage}={}){
  this.root=root;this.storage=storage;let saved;
  try{const raw=storage?.getItem(COLOR_STORAGE_KEY);if(raw&&raw.length<12000)saved=JSON.parse(raw);}catch{}
  this.colors=normalizePalette(saved?.colors);this.committed={...this.colors};
  this.custom=saved?.custom?normalizePalette(saved.custom):null;this.swatches=customSwatches(saved?.swatches);this.committedSwatches=[...this.swatches];
  this.paint(this.colors);
 }
 paint(colors){
  const scheme=schemeFor(colors);
  const innerWidth=String(normalizeInnerBorderWidth(colors.innerBorderWidth)),webcamExtra=String(colors.webcamBottomExtra===0?0:1),captionInsetWidth=String(normalizeCaptionInsetWidth(colors.captionInsetWidth));
  const layoutChanged=this.root?.dataset&&(this.root.dataset.sub7InnerBorderWidth!==innerWidth||this.root.dataset.sub7WebcamBottomExtra!==webcamExtra||this.root.dataset.sub7CaptionInsetWidth!==captionInsetWidth);
  if(this.root?.dataset&&this.root.dataset.sub7Scheme!==scheme)this.root.dataset.sub7Scheme=scheme;
  if(this.root?.dataset&&this.root.dataset.sub7Design!==colors.design)this.root.dataset.sub7Design=colors.design;
  if(this.root?.dataset&&this.root.dataset.sub7Surfaces!==colors.surfaceStyle)this.root.dataset.sub7Surfaces=colors.surfaceStyle;
  if(this.root?.dataset){this.root.dataset.sub7InnerBorderWidth=innerWidth;this.root.dataset.sub7WebcamBottomExtra=webcamExtra;this.root.dataset.sub7CaptionInsetWidth=captionInsetWidth;this.root.dataset.sub7CaptionInset=captionInsetWidth==='0'?'false':'true';}
  for(const [key,value]of Object.entries(paletteVariables(colors))){if(this.root?.style.getPropertyValue(key)!==value)this.root?.style.setProperty(key,value);}
  const document=this.root?.ownerDocument,LayoutEvent=document?.defaultView?.CustomEvent;
  if(layoutChanged&&LayoutEvent)document.dispatchEvent(new LayoutEvent('sub7-frame-layout-change'));
 }
 preview(colors){this.colors=normalizePalette(colors);this.paint(this.colors);return {...this.colors};}
 commit(){
  this.committed={...this.colors};if(schemeFor(this.colors)==='custom')this.custom={...this.colors};
  this.committedSwatches=[...this.swatches];
  try{this.storage?.setItem(COLOR_STORAGE_KEY,JSON.stringify({version:11,colors:this.committed,custom:this.custom,swatches:this.swatches}));}catch{}
 }
 dirty(){return PALETTE_KEYS.some(key=>this.colors[key]!==this.committed[key])||this.swatches.some((color,index)=>color!==this.committedSwatches[index]);}
 cancel(){this.swatches=[...this.committedSwatches];this.preview(this.committed);}
}
