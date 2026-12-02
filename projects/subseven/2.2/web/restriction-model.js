// Resolve UI macros to the original wire command before applying the server's
// allowlist. Arguments are data, not extra command names; matching is exact.
const aliases={
 PCINFO:'GETPCINFO',DOCHANGEPORT:'CHANGEPORT',DOSETPASSWORD:'CHANGEPASS',DOREMOVESERVER:'REMOVESERVER',DOCLOSESERVER:'CLOSESERVER',
 UPDATE:'UPDATESERVER',DOUPDATEFROMURL:'UPDATESERVERFROMWEB',DOWEBDOWNLOAD:'DOWNLOADFILEFROMWEB',STARTSCANNER:'STARTSCAN',
 APPREDIRECTENABLE:'STARTAPPREDIRECT',APPREDIRECTDISABLE:'STOPAPPREDIRECT',DORUNTELNET:'STARTAPPREDIRECT',START_PR:'SETPORTREDIRECT',FTP_ON:'ENABLEFTPSERVER',
 DOOPENBROWSER:'OPENBROWSER',DOSETCLIPBOARD:'SETCLIPBOARDTEXT',CLEARCLIPBOARDTEXT:'CLEARCLIPBOARD',DOT2S:'TEXT2SPEECH',DOPRINT:'PRINTTEXT',
 DOSTARTMATRIX:'STARTMATRIX',DOCHANGECOLORS:'CHANGEWINDOWSCOLORS',DOSETVOLUMESETTINGS:'SETVOLUMESETTINGS',DOSETTIME:'SETTIME',DOSETDATE:'SETDATE',
 DOCHANGERESOLUTION:'CHANGERESOLUTION',SENDTYPEDKEYS:'TYPEKEYS',DOFLIP:'FLIPSCREEN',
 PSTEALICQPASS:'STEALICQPASS',RMSTART:'RMOPEN',RMSTOP:'RMCLOSE',RMMESSAGE:'RMDISPLAY',RWSTARTRECORD:'RECORDMIC',
};
export function restrictionCommand(value){
 const token=String(value??'').trim().split(/\s/)[0].toUpperCase();
 return aliases[token]||token;
}
export function restrictionRequest(value){
 const request=String(value??'').trim(),space=request.indexOf(' '),token=space<0?request:request.slice(0,space);
 return (restrictionCommand(token)+(space<0?'':request.slice(space))).replace(/[a-z]/g,c=>c.toUpperCase());
}
export function normalizeRestrictionCommands(values){
 return [...new Set((Array.isArray(values)?values:[]).filter(value=>typeof value==='string'&&!/[\r\n\0]/.test(value)).map(restrictionRequest).filter(value=>/^[A-Z][A-Z0-9_]*(?: .*)?$/.test(value)))].slice(0,2048);
}
export function commandAuthorized(settings,command,{preflight=false}={}){
 if(settings?.fields?.FlatCheckBox13!==true)return true;
 const allowed=new Set(normalizeRestrictionCommands(settings.restrictions));
 const request=restrictionRequest(command),token=restrictionCommand(command);
 return allowed.has(token)||allowed.has(request)||(preflight&&[...allowed].some(rule=>restrictionCommand(rule)===token));
}
