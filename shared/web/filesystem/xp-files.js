// Inert metadata: root names/sizes from historical File Manager references.
// The source TREE listing contains directories only; these are simulated files,
// never recovered executable bytes. The pagefile size is representative.
export const XP_FOLDERS=['RECYCLER','System Volume Information'].map(name=>({path:'C:\\'+name,kind:'directory',source:'xp-simulation'}));
export const XP_FILES=[
 ['AUTOEXEC.BAT',0,''],['boot.ini',212,'[boot loader]\ntimeout=30\ndefault=multi(0)disk(0)rdisk(0)partition(1)\\WINDOWS\n[operating systems]\nmulti(0)disk(0)rdisk(0)partition(1)\\WINDOWS="Microsoft Windows XP Professional" /fastdetect\n'],
 ['Bootfont.bin',4952],['CONFIG.SYS',0,''],['IO.SYS',0],['MSDOS.SYS',0],['NTDETECT.COM',47564],['ntldr',252240],['pagefile.sys',2145386496]
].map(([name,size,content])=>({path:'C:\\'+name,kind:'file',size,content,source:'xp-simulation',readOnly:true}));
