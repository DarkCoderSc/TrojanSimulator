import {defaultPlugins,normalizePlugins} from './project-package.js';
import {restrictionCommand} from './restriction-model.js';

// Eleven descriptions are literal strings recovered without executing the archived
// DLLs. The two remaining packed files use descriptive simulator labels.
export const PLUGIN_DESCRIPTIONS=Object.freeze({
 'icqpwsteal.dll':'ICQ password stealer',
 'matrix.dll':'Realistic Matrix',
 'recmic.dll':'Microphone Recorder v.1.1 Coded by PreP',
 's7advanced.dll':'SubSeven advanced v.1.0',
 's7capture.dll':'SubSeven Capture Plugin v.1.2',
 's7fun1.dll':'SubSeven fun1 plugin v.1.0',
 's7fun2.dll':'SubSeven fun2 plugin v.1.0',
 's7keys.dll':'SubSeven Keys/Spies Plugin v.1.0',
 's7moreinfo.dll':'SubSeven MorePCInfo Plugin v.1.0',
 's7passwords.dll':'SubSeven passwords v.1.0',
 's7scanner.dll':'sub7scanner v.1.0',
 's7sniffer.dll':'PacketSniffer v.1.0',
 's7takeover.dll':'SubSeven TaKeOvEr Plugin v.1.0',
});

// Original plugin command ownership, independent of whether a command currently
// has a simulated implementation. Core server and client-local actions are not
// plugin dependencies. UI macros use the same aliases as feature restrictions.
const commandPlugins=new Map(Object.entries({
 's7advanced.dll':`StartAppRedirect StopAppRedirect NetStat SetPortRedirect RemovePortRedirect GetPortRedirect
  EnableFTPServer DisableFTPServer RefreshProcesses KillProcess GetRegistryValues GetRegistryKeyInfo
  CreateRegistryValue CreateRegistryKey DeleteRegistryKey DeleteRegistryValue SearchRegistry
  GetNetworkConnections MapNetworkDrive DisconnectNetworkDrive`,
 's7capture.dll':'ScreenCapture FullScreenCapture MouseClick WebcamCapture',
 's7fun1.dll':`StartMatrix AddToMatrix GetMatrixData StopMatrix FlipScreen ShowPicture GetClipboardText
  SetClipboardText ClearClipboard PrintText Text2Speech TTTInitiate TTTWaitForClick TTTDoClick TTTDrawLine TTTClose`,
 's7fun2.dll':`OpenBrowser GetResolutions ChangeResolution ChangeWindowsColors RestoreWindowsColors ScreenSaver
  RestartComputer ReverseMouseButtons RestoreMouseButtons HideMouse ShowMouse SetMouseTrail ControlMouse
  GetVolumeSettings SetVolumeSettings GetTimeAndDate SetTime SetDate SetDesktop SetStartButton SetTaskbar
  SetCDROM SetSpeaker SetMonitor SetCtrlAltDel SetScrollLock SetCapsLock SetNumLock SetClock`,
 's7keys.dll':`StartKeyLogger StopKeyLogger GetNewKeys GetLoggedKeys DeleteLoggedKeys DisableKeys ReplaceKeys
  StartSpy StopSpy GetSpy TypeKeys EmailPressedKeys`,
 's7moreinfo.dll':'GetMorePCInfo',
 's7passwords.dll':`GetCachedPasswords GetScreenSaverPassword GetRASPasswords GetICQPasswords GetAIMPasswords
  GetRecordedPasswords ClearRecordedPasswords EmailPasswordsTo EmailRecordedPasswordsTo`,
 's7scanner.dll':'StartScan StopScan',
 's7sniffer.dll':'GetAdapters StartSniffer StopSniffer',
 's7takeover.dll':'GetUINs TakeoverUIN DownloadUIN',
 'matrix.dll':'rmremote rmopen rmclose rmdisplay',
 'icqpwsteal.dll':'stealicqpass',
 'recmic.dll':'recordmic',
}).flatMap(([plugin,commands])=>commands.trim().split(/\s+/).map(command=>[command.toUpperCase(),plugin])));

export function requiredPlugin(command){
 return typeof command==='string'?commandPlugins.get(restrictionCommand(command))||null:null;
}

export function runtimePlugins(server){
 if(!server?.running)return [];
 const source=Array.isArray(server.runtimePlugins)?server.runtimePlugins:
  Array.isArray(server.settings?.plugins)?server.settings.plugins:defaultPlugins();
 return normalizePlugins(source).map(plugin=>({...plugin,description:PLUGIN_DESCRIPTIONS[plugin.name]}));
}

export function pluginListPayload(plugins){
 return plugins.map((plugin,index)=>'['+index+'] '+plugin.name+' | '+plugin.description).join('\r\n');
}
