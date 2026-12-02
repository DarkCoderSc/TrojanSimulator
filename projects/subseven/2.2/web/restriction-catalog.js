// Original EditServer allowed-feature catalog from predefined.cfg (70 groups).
// Commands only describe permissions inside the fictional, offline simulator.
export const ORIGINAL_RESTRICTION_FEATURES = Object.freeze([
  {
    "label": "server options - update server",
    "commands": [
      "UPDATESERVER",
      "UPDATESERVERFROMWEB"
    ]
  },
  {
    "label": "server options - restart server",
    "commands": [
      "RESTARTSERVER"
    ]
  },
  {
    "label": "server options - close server",
    "commands": [
      "CLOSESERVER"
    ]
  },
  {
    "label": "server options - remove server",
    "commands": [
      "REMOVESERVER"
    ]
  },
  {
    "label": "server options - change passwords",
    "commands": [
      "CHANGEPASS"
    ]
  },
  {
    "label": "server options - change victim name",
    "commands": [
      "CHANGEVNAME"
    ]
  },
  {
    "label": "server options - change port",
    "commands": [
      "CHANGEPORT"
    ]
  },
  {
    "label": "all notifications",
    "commands": [
      "SENDEMAILNOTIFICATION",
      "SENDEMAIL",
      "SENDIRCNOTIFICATION",
      "STOPIRCNOTIFICATION",
      "SENDCGINOTIFICATION",
      "SENDICQPAGER",
      "STATICIPNOTIFICATION"
    ]
  },
  {
    "label": "file manager - rename files",
    "commands": [
      "RENAME"
    ]
  },
  {
    "label": "file manager - run files",
    "commands": [
      "RUN"
    ]
  },
  {
    "label": "file manager - download files",
    "commands": [
      "DOWNLOADFILE"
    ]
  },
  {
    "label": "file manager - play wav files",
    "commands": [
      "PLAYWAV"
    ]
  },
  {
    "label": "file manager - change wallpaper",
    "commands": [
      "WALLPAPER"
    ]
  },
  {
    "label": "file manager - make folders",
    "commands": [
      "MKDIR"
    ]
  },
  {
    "label": "file manager - delete files",
    "commands": [
      "DELETEFILE"
    ]
  },
  {
    "label": "file manager - delete folders",
    "commands": [
      "DELETEFOLDER"
    ]
  },
  {
    "label": "file manager - list drives",
    "commands": [
      "REFRESHDRIVES"
    ]
  },
  {
    "label": "file manager - list files",
    "commands": [
      "REFRESHFILES",
      "REFRESHFOLDER"
    ]
  },
  {
    "label": "file manager - resume files",
    "commands": [
      "RESUMEFILE"
    ]
  },
  {
    "label": "find files",
    "commands": [
      "FINDFILES"
    ]
  },
  {
    "label": "windows manager",
    "commands": [
      "REFRESHWINDOWS",
      "CLOSEWINDOW",
      "FOCUSWINDOW",
      "ENABLEWINDOW",
      "DISABLEWINDOW",
      "DISABLECLOSE",
      "HIDEWINDOW",
      "SHOWWINDOW",
      "SETWINDOWTEXT"
    ]
  },
  {
    "label": "plugins",
    "commands": [
      "LOADPLUGIN",
      "LISTPLUGINS",
      "UNLOADPLUGIN",
      "DOWNLOADPLUGINFROMWEB",
      "GETDOWNLOADSTATUS"
    ]
  },
  {
    "label": "donwloading files from web",
    "commands": [
      "DOWNLOADFILEFROMWEB",
      "GETDOWNLOADSTATUS"
    ]
  },
  {
    "label": "message box",
    "commands": [
      "MESSAGEBOX"
    ]
  },
  {
    "label": "registry - read from registry",
    "commands": [
      "GETREGKEY"
    ]
  },
  {
    "label": "registry - write to registry",
    "commands": [
      "SETREGKEY"
    ]
  },
  {
    "label": "get pc info",
    "commands": [
      "GETPCINFO"
    ]
  },
  {
    "label": "get connection type",
    "commands": [
      "GETCONNECTION"
    ]
  },
  {
    "label": "advanced - app redirect",
    "commands": [
      "STARTAPPREDIRECT",
      "STOPAPPREDIRECT"
    ]
  },
  {
    "label": "advanced - netstat",
    "commands": [
      "NETSTAT"
    ]
  },
  {
    "label": "advanced - port redirect",
    "commands": [
      "SETPORTREDIRECT",
      "REMOVEPORTREDIRECT",
      "GETPORTREDIRECT"
    ]
  },
  {
    "label": "advanced - ftp server",
    "commands": [
      "ENABLEFTPSERVER",
      "DISABLEFTPSERVER"
    ]
  },
  {
    "label": "advanced - process manager",
    "commands": [
      "REFRESHPROCESSES",
      "KILLPROCESS"
    ]
  },
  {
    "label": "advanced - registry editor",
    "commands": [
      "GETREGISTRYVALUES",
      "GETREGISTRYKEYINFO",
      "CREATEREGISTRYVALUE",
      "CREATEREGISTRYKEY",
      "DELETEREGISTRYKEY",
      "DELETEREGISTRYVALUE",
      "SEARCHREGISTRY"
    ]
  },
  {
    "label": "advanced - network browser",
    "commands": [
      "GETNETWORKCONNECTIONS",
      "MAPNETWORKDRIVE",
      "DISCONNECTNETWORKDRIVE"
    ]
  },
  {
    "label": "capture - screen capture",
    "commands": [
      "SCREENCAPTURE",
      "FULLSCREENCAPTURE"
    ]
  },
  {
    "label": "capture - mouse clicks",
    "commands": [
      "MOUSECLICK"
    ]
  },
  {
    "label": "capture - webcam capture",
    "commands": [
      "WEBCAMCAPTURE"
    ]
  },
  {
    "label": "fun1 - matrix",
    "commands": [
      "STARTMATRIX",
      "ADDTOMATRIX",
      "GETMATRIXDATA",
      "STOPMATRIX"
    ]
  },
  {
    "label": "fun1 - flip screen",
    "commands": [
      "FLIPSCREEN"
    ]
  },
  {
    "label": "fun1 - show picture",
    "commands": [
      "SHOWPICTURE"
    ]
  },
  {
    "label": "fun1 - clipboard manager",
    "commands": [
      "GETCLIPBOARDTEXT",
      "SETCLIPBOARDTEXT",
      "CLEARCLIPBOARD"
    ]
  },
  {
    "label": "fun1 - print text",
    "commands": [
      "PRINTTEXT"
    ]
  },
  {
    "label": "fun1 - text2speech",
    "commands": [
      "TEXT2SPEECH"
    ]
  },
  {
    "label": "fun1 - tic-tac-toe",
    "commands": [
      "TTTINITIATE",
      "TTTWAITFORCLICK",
      "TTTDOCLICK",
      "TTTDRAWLINE",
      "TTTCLOSE"
    ]
  },
  {
    "label": "fun2 - open browser",
    "commands": [
      "OPENBROWSER"
    ]
  },
  {
    "label": "fun 2 - change resolution",
    "commands": [
      "GETRESOLUTIONS",
      "CHANGERESOLUTION"
    ]
  },
  {
    "label": "fun 2 - change windows colors",
    "commands": [
      "CHANGEWINDOWSCOLORS",
      "RESTOREWINDOWSCOLORS"
    ]
  },
  {
    "label": "fun 2 - restart computer",
    "commands": [
      "RESTARTCOMPUTER"
    ]
  },
  {
    "label": "fun 2 - mouse",
    "commands": [
      "REVERSEMOUSEBUTTONS",
      "RESTOREMOUSEBUTTONS",
      "HIDEMOUSE",
      "SHOWMOUSE",
      "SETMOUSETRAIL",
      "CONTROLMOUSE"
    ]
  },
  {
    "label": "fun 2 - sound settings",
    "commands": [
      "GETVOLUMESETTINGS",
      "SETVOLUMESETTINGS"
    ]
  },
  {
    "label": "fun 2 - time/date settings",
    "commands": [
      "GETTIMEANDDATE",
      "SETTIME",
      "SETDATE"
    ]
  },
  {
    "label": "fun 2 - extra fun",
    "commands": [
      "SETDESKTOP",
      "SETSTARTBUTTON",
      "SETTASKBAR",
      "SETCDROM",
      "SETSPEAKER",
      "SETMONITOR",
      "SETCTRLALTDEL",
      "SETCLOCK"
    ]
  },
  {
    "label": "fun 2 - keyboard lights",
    "commands": [
      "SETSCROLLLOCK",
      "SETCAPSLOCK",
      "SETNUMLOCK"
    ]
  },
  {
    "label": "takeover - icq takeover",
    "commands": [
      "GETUINS",
      "TAKEOVERUIN",
      "DOWNLOADUIN"
    ]
  },
  {
    "label": "keys - keylogger",
    "commands": [
      "STARTKEYLOGGER",
      "STOPKEYLOGGER",
      "GETNEWKEYS"
    ]
  },
  {
    "label": "keys - logged keys",
    "commands": [
      "GETLOGGEDKEYS",
      "DELETELOGGEDKEYS"
    ]
  },
  {
    "label": "keys - disable/replace keys",
    "commands": [
      "DISABLEKEYS",
      "REPLACEKEYS"
    ]
  },
  {
    "label": "keys - spies",
    "commands": [
      "STARTSPY",
      "STOPSPY",
      "GETSPY"
    ]
  },
  {
    "label": "keys - send keys",
    "commands": [
      "TYPEKEYS"
    ]
  },
  {
    "label": "keys - keylogger e-mail report",
    "commands": [
      "EMAILPRESSEDKEYS"
    ]
  },
  {
    "label": "more pc info",
    "commands": [
      "GETMOREPCINFO"
    ]
  },
  {
    "label": "passwords - cached",
    "commands": [
      "GETCACHEDPASSWORDS"
    ]
  },
  {
    "label": "passwords - screen saver",
    "commands": [
      "GETSCREENSAVERPASSWORD"
    ]
  },
  {
    "label": "passwords - RAS",
    "commands": [
      "GETRASPASSWORDS"
    ]
  },
  {
    "label": "passwords - ICQ",
    "commands": [
      "GETICQPASSWORDS"
    ]
  },
  {
    "label": "passwords - AIM",
    "commands": [
      "GETAIMPASSWORDS"
    ]
  },
  {
    "label": "passwords - recorded",
    "commands": [
      "GETRECORDEDPASSWORDS",
      "CLEARRECORDEDPASSWORDS"
    ]
  },
  {
    "label": "passwords - e-mailing passwords",
    "commands": [
      "EMAILPASSWORDSTO",
      "EMAILRECORDEDPASSWORDSTO"
    ]
  },
  {
    "label": "sniffer - packet sniffer",
    "commands": [
      "GETADAPTERS",
      "STARTSNIFFER",
      "STOPSNIFFER"
    ]
  }
].map(feature => Object.freeze({ ...feature, commands: Object.freeze(feature.commands) })));

// Additional original commands present in commands.cfg/pages.cfg/menu.cfg or the
// server dispatcher, plus the simulated browser-location request. These group
// labels are simulator additions, not original UI.
export const SUPPLEMENTAL_RESTRICTION_FEATURES = Object.freeze([
  {
    "label": "home info - browser location (simulation)",
    "commands": [
      "GETHOMEINFO"
    ]
  },
  {
    "label": "scanner - remote scanner",
    "commands": [
      "STARTSCAN",
      "STOPSCAN"
    ]
  },
  {
    "label": "sound - record microphone",
    "commands": [
      "RECORDMIC"
    ]
  },
  {
    "label": "fun - realistic matrix",
    "commands": [
      "RMREMOTE",
      "RMOPEN",
      "RMCLOSE",
      "RMDISPLAY"
    ]
  },
  {
    "label": "passwords - ICQ password stealer",
    "commands": [
      "STEALICQPASS"
    ]
  },
  {
    "label": "file manager - upload files",
    "commands": [
      "UPLOAD"
    ]
  },
  {
    "label": "server options - connection commands",
    "commands": [
      "CLEARONCONNECTCOMMANDS",
      "ADDONCONNECTCOMMAND",
      "GETONCONNECTCOMMANDS"
    ]
  }
].map(feature => Object.freeze({ ...feature, commands: Object.freeze(feature.commands) })));

export const RESTRICTION_FEATURES = Object.freeze([...ORIGINAL_RESTRICTION_FEATURES, ...SUPPLEMENTAL_RESTRICTION_FEATURES]);
export const COMMAND_NAMES = Object.freeze([...new Set(RESTRICTION_FEATURES.flatMap(feature => feature.commands))].sort());
