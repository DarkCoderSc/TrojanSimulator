// Small demonstration registry, not a registry import. Generic XP version and
// .DEFAULT display/input settings were sampled from the supplied reg.txt
// (UTF-16LE, 23 November 2026). The .DEFAULT settings are also presented under
// HKCU to make the current-user branch familiar. No account identifiers,
// product keys, licensing values, passwords or machine-specific data are kept.
// Additional application branches are fictional examples matching the client
// reference images; HKEY_DYN_DATA is retained because Sub7 lists that root.
export const REGISTRY_ROOTS=Object.freeze([
 'HKEY_CLASSES_ROOT','HKEY_CURRENT_USER','HKEY_LOCAL_MACHINE','HKEY_USERS',
 'HKEY_CURRENT_CONFIG','HKEY_DYN_DATA'
].map(path=>Object.freeze({path,name:path})));

const string=(name,data)=>({name,type:'string',data});
const integer=(name,data)=>({name,type:'integer',data});
const other=name=>({name,type:'other',data:''});
const desktop=[string('DragFullWindows','2'),string('MenuShowDelay','400'),string('ScreenSaveTimeOut','600'),string('ScreenSaveActive','1'),string('TileWallpaper','0'),string('WallpaperStyle','2')];
const keyboard=[string('KeyboardDelay','1'),string('KeyboardSpeed','31')];
const mouse=[string('DoubleClickSpeed','500'),string('MouseSensitivity','10'),string('MouseSpeed','1')];
const consoleValues=[integer('FontSize',0),integer('QuickEdit',0),integer('ScreenColors',7),integer('WindowSize',0x190050)];

const entries=[
 ['0\\.txt',[string('','txtfile')]],
 ['0\\.bmp',[string('','Paint.Picture')]],
 ['0\\.wav',[string('','SoundRec')]],
 ['0\\txtfile',[string('','Text Document')]],
 ['0\\txtfile\\DefaultIcon',[string('','%SystemRoot%\\system32\\shell32.dll,-152')]],
 ['0\\txtfile\\shell\\open\\command',[string('','%SystemRoot%\\system32\\NOTEPAD.EXE %1')]],
 ['0\\Folder',[string('','Folder')]],
 ['0\\Directory\\shell',[]],
 ['1\\AppEvents\\Schemes',[string('','.Default')]],
 ['1\\Console',consoleValues],
 ['1\\Control Panel\\Desktop',desktop],
 ['1\\Control Panel\\Keyboard',keyboard],
 ['1\\Control Panel\\Mouse',mouse],
 ['1\\Control Panel\\Colors',[string('Background','0 78 152'),string('Window','255 255 255'),string('Menu','236 233 216')]],
 ['1\\Environment',[string('TEMP','%USERPROFILE%\\Local Settings\\Temp'),string('TMP','%USERPROFILE%\\Local Settings\\Temp')]],
 ['1\\Identities',[]],
 ['1\\Keyboard Layout\\Preload',[string('1','00000409')]],
 ['1\\Printers',[]],
 ['1\\SessionInformation',[]],
 ['1\\Software\\7-Zip',[string('Path','C:\\Program Files\\7-Zip\\')]],
 ['1\\Software\\Classes',[]],
 ['1\\Software\\Clients',[]],
 ['1\\Software\\Google\\Chrome\\BLBeacon',[integer('failed_count',0),integer('state',1),string('version','49.0.2623.112')]],
 ['1\\Software\\Google\\Chrome\\BLFinchList',[]],
 ['1\\Software\\Intel',[]],
 ['1\\Software\\Microsoft\\Active Setup',[]],
 ['1\\Software\\Microsoft\\ActiveMovie',[]],
 ['1\\Software\\Microsoft\\Advanced INF Setup',[]],
 ['1\\Software\\Microsoft\\Clock',[]],
 ['1\\Software\\Microsoft\\Command Processor',[integer('CompletionChar',9),integer('DefaultColor',0)]],
 ['1\\Software\\Microsoft\\CTF',[]],
 ['1\\Software\\Microsoft\\Direct3D',[]],
 ['1\\Software\\Microsoft\\EventSystem',[]],
 ['1\\Software\\Microsoft\\Feeds',[]],
 ['1\\Software\\Microsoft\\File Manager\\Settings',[]],
 ['1\\Software\\Microsoft\\Fix it',[other('ClientId')]],
 ['1\\Software\\Microsoft\\FTP',[string('Use Web Based FTP','yes')]],
 ['1\\Software\\Microsoft\\GDIPlus',[]],
 ['1\\Software\\Microsoft\\Internet Explorer\\Main',[string('Start Page','about:blank'),string('Window Title','Microsoft Internet Explorer')]],
 ['1\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced',[integer('Hidden',2),integer('HideFileExt',1),integer('ShowSuperHidden',0)]],
 ['1\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',[]],
 ['2\\HARDWARE\\DESCRIPTION\\System',[other('Configuration Data')]],
 ['2\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion',[string('ProductName','Microsoft Windows XP'),string('CurrentVersion','5.1'),string('CurrentBuildNumber','2600'),string('CSDVersion','Service Pack 3'),string('SystemRoot','C:\\WINDOWS')]],
 ['2\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion',[string('ProgramFilesDir','C:\\Program Files'),string('CommonFilesDir','C:\\Program Files\\Common Files')]],
 ['2\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run',[]],
 ['2\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment',[string('ComSpec','%SystemRoot%\\system32\\cmd.exe'),string('OS','Windows_NT'),string('windir','%SystemRoot%')]],
 ['2\\SYSTEM\\CurrentControlSet\\Services\\Eventlog',[integer('Start',2),string('DisplayName','Event Log')]],
 ['2\\SYSTEM\\CurrentControlSet\\Services\\Themes',[integer('Start',2),string('DisplayName','Themes')]],
 ['3\\.DEFAULT\\Console',consoleValues],
 ['3\\.DEFAULT\\Control Panel\\Desktop',desktop],
 ['3\\.DEFAULT\\Control Panel\\Keyboard',keyboard],
 ['3\\.DEFAULT\\Control Panel\\Mouse',mouse],
 ['3\\.DEFAULT\\Environment',[string('TEMP','%USERPROFILE%\\Local Settings\\Temp')]],
 ['4\\Software\\Fonts',[string('LogPixels','96')]],
 ['4\\System\\CurrentControlSet\\Control\\VIDEO',[]]
];

// Every ancestor exists, but the UI only renders descendants when expanded.
const keys=new Map(REGISTRY_ROOTS.map(root=>[root.path.toLowerCase(),{path:root.path,values:[]}]));
for(const [wire,values] of entries){
 const parts=[REGISTRY_ROOTS[Number(wire[0])].path,...wire.slice(2).split('\\')];
 for(let length=2;length<=parts.length;length++){
  const path=parts.slice(0,length).join('\\'),id=path.toLowerCase();
  if(!keys.has(id))keys.set(id,{path,values:[]});
 }
 keys.get(parts.join('\\').toLowerCase()).values=values.map(value=>({...value}));
}
export const REGISTRY_SEED=Object.freeze([...keys.values()].map(key=>Object.freeze({path:key.path,values:Object.freeze(key.values.map(value=>Object.freeze(value)))})));
