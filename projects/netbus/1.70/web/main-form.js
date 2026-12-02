// Authored presentation model: logical client coordinates from NetBus 1.70.
// Native resources, event addresses and executable code are not runtime data.
export const MAIN_FORM={title:'NetBus 1.70, by cf',width:464,height:269};
export const LABELS=[
 ['HostLabel','Host name/IP:',143,19,75,14,'HostBox'],
 ['DelayLabel','Function delay:',135,71,82,14,'DelayEdit'],
 ['PortLabel','Port:',386,18,26,14,'PortEdit']
];
// Name, caption, left, top, width, height, tab order, original hint.
export const BUTTONS=[
 ['AdminButton','Server admin',12,9,113,25,11,'Administrate server (change password etc).'],
 ['EjectButton','Open CD-ROM',12,39,113,25,12,'Open/close the CD-ROM.'],
 ['ImageButton','Show image',12,69,113,25,13,'Show an image (GIF/JPG supported).'],
 ['SwapButton','Swap mouse',12,98,113,25,14,'Swap the mouse buttons.'],
 ['StartAppButton','Start program',12,127,113,25,15,'Start an application.'],
 ['MessageButton','Msg manager',12,156,113,25,16,'Message dialog manager.'],
 ['ScreenButton','Screendump',12,186,113,25,17,"Screendump (don't use this on slow connections)."],
 ['UserButton','Get info',12,216,113,25,18,'Get information about host computer.'],
 ['PortRedirBtn','Port Redirect',134,98,105,25,19,'Redirect port to another host and port.'],
 ['PlayButton','Play sound',134,127,105,25,20,'Play a sound (WAV supported).'],
 ['ExitButton','Exit Windows',134,156,105,25,21,'Exit Windows immediately.'],
 ['TextButton','Send text',134,186,105,25,22,'Send keystrokes to the active application window.'],
 ['ActiveButton','Active wnds',134,216,105,25,23,'Show/kill/focus windows.'],
 ['AppRedirBtn','App Redirect',248,98,97,25,24,'Redirect console I/O to a port.'],
 ['MouseButton','Mouse pos',248,156,97,25,27,'Set mouse position.'],
 ['ListenButton','Listen',248,186,97,25,28,'Listen for keystrokes.'],
 ['SoundButton','Sound system',248,216,97,25,29,'Sound system manager.'],
 ['SvrSetupBtn','Server setup',356,98,97,25,30,'Configure a server.'],
 ['ControlButton','Control mouse',356,127,97,25,31,'Navigate the mouse.'],
 ['URLButton','Go to URL',356,156,97,25,32,'Go to an URL.'],
 ['KeyButton','Key manager',356,186,97,25,33,'Keyboard manager (key-click, disable keys).'],
 ['FileMgrButton','File manager',356,216,97,25,34,'Remote file manager (download/upload etc).'],
 ['AboutButton','About',269,42,54,20,5,'About NetBus!'],
 ['MemoButton','Memo',269,67,54,19,6,''],
 ['AddIPBtn','Add IP',329,42,49,19,7,''],
 ['DelIPBtn','Del IP',329,67,49,19,8,''],
 ['ConnectButton','Connect!',385,42,67,19,9,'Connect to the host!'],
 ['ScanButton','Scan!',385,67,67,19,10,'']
];
// Stable field IDs are also used by the shared session capture/restoration.
export const FIELDS=[
 ['HostBox','Host name/IP',224,14,155,22,0,'localhost'],
 ['PortEdit','Port',414,14,39,22,1,'12345'],
 ['IntervalBox','in interval:',143,44,81,17,2,false],
 ['IntervalEdit','Interval in seconds',225,40,33,22,3,'60'],
 ['DelayEdit','Function delay in seconds',225,66,33,22,4,'0'],
 ['MouseXEdit','Mouse X position',254,129,41,21,25,'0'],
 ['MouseYEdit','Mouse Y position',298,129,41,21,26,'0']
];
