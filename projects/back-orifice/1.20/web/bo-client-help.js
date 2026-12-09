// The original console wrapped these logical lines at its current screen width.
const menu = [
  "Back Orifice Client v1.20 help:  (Type help command for more help)",
  " BO commands:",
  "  host  ping  pinglist  status  passwd  quit  sweep  sweeplist",
  " File commands: ",
  "  dir  del  copy  ren  find  freeze  melt  view  tcpsend  tcprecv",
  " Directory commands: ",
  "  cd  rd  md",
  " System commands: ",
  "  info  passes  dialog  keylog  reboot  httpon  httpoff  lockup",
  " Network commands: ",
  "  netview  netconnect  netdisconnect  netlist  resolve  sharelist  shareadd  sharedel",
  " Plugin commands: ",
  "  pluginexec pluginkill pluginlist",
  " Process commands: ",
  "  proclist  prockill  procspawn",
  " Registry commands: ",
  "  regmakekey  regdelkey  regdelval  reglistkeys  reglistvals  regsetval",
  " Multimedia commands:  ",
  "  listcaps  capframe  capavi  capscreen  sound  ",
  " Redir commands:",
  "  redirlist rediradd  redirdel",
  " Console application commands: ",
  "  applist  appadd  appdel",
];

const topics = {
  host: [
    " HOST - Sets the target host and port",
    " usage:    host ip port",
    " example:  host 127.0.0.1 31337",
  ],
  ping: [
    " PING - Pings the current host",
  ],
  pinglist: [
    " PINGLIST - Pings a lits of ip addresses in a text file",
    " usage:    pinglist localfilename",
    " example:  pinglist c:\\bo\\bohosts",
  ],
  status: [
    " STATUS - Displays current software status",
  ],
  passwd: [
    " PASSWD - Sets the encryption password for client",
    " usage:    passwd newpassword",
  ],
  quit: [
    " QUIT - Exits the Back Orifice client",
  ],
  sweep: [
    " SWEEP - Sweeps a subnet with ping packets",
    " usage:    sweep subnet",
    " example:  sweep 127.0.0",
  ],
  sweeplist: [
    " SWEEPLIST - Sweeps a list of subnets in a text file",
    " usage:    sweeplist localfilename",
    " example:  sweeplist c:\\bo\\dialups",
  ],
  dir: [
    " DIR - Display remote files with wildcards",
    " usage:    dir filespec",
    " example:  dir c:\\windows\\*.txt",
    " note:  If filespec is not provided, a list of the current remote directory is provided",
  ],
  del: [
    " DEL - Delete a file ",
    " usage:    del filename",
    " example:  del c:\\windows\\temp\\copy.txt",
  ],
  copy: [
    " COPY - Copy a file",
    " usage:    copy sourcefilename targetfilename",
    " example:  copy c:\\windows\\temp\\note.txt c:\\windows\\temp\\copy.txt",
  ],
  ren: [
    " REN - Renames a file or directory",
    " usage:    ren oldfilename newfilename",
    " example:  ren c:\\windows\\fonts c:\\windows\\f",
  ],
  find: [
    " FIND - Search a directory tree for filespec",
    " usage:    find filespec root",
    " example:  find *.avi c:\\",
  ],
  freeze: [
    " FREEZE - Compresses a file",
    " usage:    freeze sourcefilename targetfilename",
    " example:  freeze c:\\windows\\temp\\cap.bmp c:\\windows\\temp\\c",
  ],
  melt: [
    " MELT - Decompresses a file",
    " usage:    melt sourcefilename targetfilename",
    " example:  melt c:\\windows\\temp\\t c:\\windows\\desktop.bmp",
  ],
  view: [
    " VIEW - Views a textfile",
    " usage:    view filename",
    " example:  view c:\\windows\\system.ini",
  ],
  tcpsend: [
    " TCPSEND - Connects the server to an ip and sends a file",
    " usage:    tcpsend filename targetip:port",
    " example:  tcpsend c:\\windows\\temp\\note.txt 127.0.0.1:8080",
  ],
  tcprecv: [
    " TCPRECV - Connects the server to an ip and receives a file",
    " usage:    tcprecv filename targetip:port",
    " example:  tcprecv c:\\windows\\temp\\copy.txt 127.0.0.1:8080",
  ],
  cd: [
    " CD - Changes current host directory",
    " usage:    cd newdirectory",
    " example:  cd d:\\david\\p0rn0\\movies",
  ],
  rd: [
    " RD - Removes a directory",
    " usage:    rd directoryname",
    " example:  rd c:\\windows\\fonts",
  ],
  md: [
    " MD - Makes a directory",
    " usage:    md directoryname",
    " example:  md c:\\windows\\temp\\t",
  ],
  info: [
    " INFO - Displays remote system info",
  ],
  passes: [
    " PASSES - Displays remote cached passwords",
  ],
  dialog: [
    " DIALOG - Displays a dialog box",
    " usage:    dialog dialogtext titletext",
    " example:  dialog \"Get back to work you lazy bum!\" \"A message from the management:\"",
  ],
  keylog: [
    " KEYLOG - Logs keystrokes to file",
    " usage:    keylog logfilename",
    " example:  keylog c:\\windows\\temp\\t\\l",
    " note:  Use 'keylog stop' to end keyboard logging",
  ],
  reboot: [
    " REBOOT - Reboots the remote host",
  ],
  httpon: [
    " HTTPON - Enables the http server",
    " usage:    httpon port root",
    " example1: httpon 80 c:\\www",
    " example2: httpon 9999",
    " note:  If no root is supplied, all drives are accessable via http",
  ],
  httpoff: [
    " HTTPOFF - Dissables the http server",
  ],
  lockup: [
    " LOCKUP - Locks up the remote machine",
  ],
  netview: [
    " NETVIEW - Display resources available on the network",
  ],
  netconnect: [
    " NETCONNECT - Connect to a network resource",
    " usage:    netconnect netresource password",
    " example:  netconnect \\\\LIVINGROOM\\Photos",
  ],
  netdisconnect: [
    " NETDISCONNECT - Disconnects from a network resource",
    " usage:    netdisconnect netresource",
    " example:  netdisconnect \\\\LIVINGROOM\\Photos",
  ],
  netlist: [
    " NETLIST - List current incomming and outgoing network connections",
  ],
  resolve: [
    " RESOLVE - Resolves the ip of a hostname from the remote host",
    " usage:    resolve servername",
    " example:  resolve server2",
  ],
  sharelist: [
    " SHARELIST - Lists exports",
  ],
  shareadd: [
    " SHAREADD - Adds an export",
    " usage:    shareadd sharename localdirectory,password,remark",
    " example:  shareadd Notes \"C:\\Windows\\Temp,,Practice notes\"",
  ],
  sharedel: [
    " SHAREDEL - Delete an export",
    " usage:    sharedel sharename",
    " example:  sharedel drvc",
  ],
  pluginexec: [
    " PLUGINEXEC - Execute a plugin",
    " usage:    pluginexec dllname:pluginname pluginargs",
    " example:  pluginexec Arcade lights",
  ],
  pluginkill: [
    " PLUGINKILL - Tells a plugin to terminate",
    " usage:    pluginkill pluginid",
    " example:  pluginkill 0",
  ],
  pluginlist: [
    " PLUGINLIST - Lists active plugins",
  ],
  proclist: [
    " PROCLIST - Lists the running processes",
  ],
  prockill: [
    " PROCKILL - Kills a running process",
    " usage:    prockill processid",
    " example:  prockill 4294651219",
    " note:  processid's are listed by PROCLIST",
  ],
  procspawn: [
    " PROCSPAWN - Spawns a process",
    " usage:    procspawn exename arguments",
    " example:  procspawn calc.exe",
  ],
  regmakekey: [
    " REGMAKEKEY - Creates a key in the registry",
    " usage:    regmakekey keyname",
    " example:  regmakekey HKEY_LOCAL_MACHINE\\SOFTWARE\\MyWare",
  ],
  regdelkey: [
    " REGDELKEY - Deletes a key from the registry",
    " usage:    regdelkey keyname",
    " example:  regdelkey HKEY_LOCAL_MACHINE\\SOFTWARE\\MyWare",
  ],
  regdelval: [
    " REGDELVAL - Deletes a value from a key",
    " usage:    regdelval valuename",
    " example:  regdelval HKEY_LOCAL_MACHINE\\SOFTWARE\\MyWare\\DemoValue",
  ],
  reglistkeys: [
    " REGLISTKEYS - Lists the subkeys of a key",
    " usage:    reglistkeys keyname",
    " example:  reglistkeys HKEY_LOCAL_MACHINE\\SOFTWARE",
  ],
  reglistvals: [
    " REGLISTVALS - Lists the values of a key",
    " usage:    reglistvals keyname",
    " example:  reglistvals HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\CurrentVersion\\Network",
  ],
  regsetval: [
    " REGSETVAL - Sets the value of a key, creating it if it did not already exist",
    " usage:    regsetval valuename type,value",
    " example1: regsetval HKEY_LOCAL_MACHINE\\SOFTWARE\\BinaryValue B,08090A0B0C0D0E0F10",
    " example2: regsetval HKEY_LOCAL_MACHINE\\SOFTWARE\\DwordValue D,54321",
    " example3: regsetval HLEY_LOCAL_MACHINE\\SOFTWARE\\StringValue \"S,This is a string value\"",
    " note:  Binary values (type B) are specified in two digit hex values, Dword values (type D) in decimal",
  ],
  listcaps: [
    " LISTCAPS - Lists the video capture devices",
  ],
  capframe: [
    " CAPFRAME - Captures a frame from a video capture device to a bitmap",
    " usage:    capframe bitmapfilename device,width,height,bitplanes",
    " example:  capframe c:\\windows\\temp\\cap.bmp 0,320,200,16",
    " note:  If all or part of or part of the device info is not provided default is 0,640,480,16",
  ],
  capavi: [
    " CAPAVI - Captures video from a video capture device to an AVI",
    " usage:    capavi avifilename seconds,device,width,height,bitplanes",
    " example:  capavi c:\\windows\\desktop\\you.avi 10,0,160,120,16",
    " note:  If all or part of or part of the device info is not provided default is 0,320,240,16",
  ],
  capscreen: [
    " CAPSCREEN - Captures an image of the current screen to a bitmap",
    " usage:    capscreen bitmapfilename",
    " example:  capscreen c:\\windows\\temp\\c.bmp",
  ],
  sound: [
    " SOUND - Plays a wav file",
    " usage:    sound wavfilename",
    " example:  sound c:\\windows\\youare0wned.wav",
  ],
  redirlist: [
    " REDIRLIST - Lists the current port redirections",
  ],
  rediradd: [
    " REDIRADD - Adds a port redirection",
    " usage:    rediradd inputport outputip:port,udp",
    " example:  rediradd 8081 127.0.0.1:800",
    " note:  If no output port is provided the input port is used.",
  ],
  redirdel: [
    " REDIRDEL - Deletes a port redirection",
    " usage:    redirdel redirnumber",
    " example:  redirdel 0",
  ],
  applist: [
    " APPLIST - Lists listening console applications",
  ],
  appadd: [
    " APPADD - Spawns a console application on a tcp port",
    " usage:    appadd \"exefilename paramaters\" inport",
    " example:  appadd calc.exe 8000",
  ],
  appdel: [
    " APPDEL - Removes a console application from the redirected console apps",
    " usage:    appdel appid",
    " example:  appdel 0",
  ],
};

export const clientCommandNames = Object.freeze(Object.keys(topics));

export function clientHelp(topic = '') {
  const name = String(topic);
  if (!name) return [...menu];
  const key = name.toLowerCase();
  if (key === 'shell') return [' SHELL - Opens a command shell'];
  return Object.hasOwn(topics, key) ? [...topics[key]] : [`No help for '${name}'`];
}
