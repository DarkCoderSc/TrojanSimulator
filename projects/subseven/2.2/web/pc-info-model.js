import {DESKTOP_ACCOUNT} from '../../../../shared/desktop-account.js';
import {PROFILE_PATH} from '../../../../shared/filesystem/model.js';

// Report layouts recovered from the server and s7moreinfo plugin. All machine
// properties come from the simulated account, clock, and display.
export const PC_IDENTITY=Object.freeze({get computer(){return DESKTOP_ACCOUNT.machineName;},get user(){return DESKTOP_ACCOUNT.name;},owner:'Phrozen'});
// Browser geolocation supplies coordinates, not a postal address. Keep the
// result transient: callers display this text without logging or saving it.
export function homeLocationStatus(position){
 const {latitude,longitude,accuracy}=position?.coords||{};
 if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<0)return null;
 return `location: lat ${latitude.toFixed(4)}°, lon ${longitude.toFixed(4)}° (±${Math.ceil(accuracy)} m)`;
}
export function homeLocationError(error){
 return ({1:'location permission denied.',2:'browser location is unavailable.',3:'location request timed out.'})[error?.code]||'browser location is unavailable.';
}

const integer=(value,fallback,min,max)=>Number.isFinite(value)?Math.max(min,Math.min(max,Math.trunc(value))):fallback;
export function reportDisplay(value={}){return {width:integer(value.width,1024,320,8192),height:integer(value.height,768,240,8192),bits:[8,16,24,32].includes(value.bits)?value.bits:32};}
export function basicPCInfo(options={}){
 const display=reportDisplay(options.display);
 return ['- PC Info -','windows folder: C:\\WINDOWS','system folder: C:\\WINDOWS\\system32',
  'computer name: '+PC_IDENTITY.computer,'user name: '+PC_IDENTITY.user,'platform: Windows NT 5.1.2600 Service Pack 3',
  'windows key:','computer owner: '+PC_IDENTITY.owner,'company:','CPU vendor: AuthenticAMD','CPU speed: 2000',
  'resolution: '+display.width+'x'+display.height,'bpp: '+display.bits].join('\r\n');
}
const pad=value=>String(value).padStart(2,'0');
const stamp=date=>pad(date.getDate())+'/'+pad(date.getMonth()+1)+'/'+date.getFullYear()+' '+pad(date.getHours())+':'+pad(date.getMinutes())+':'+pad(date.getSeconds());
export function morePCInfo({now=new Date(2003,7,24,12),uptimeMs=0,display}={}){
 const when=now instanceof Date&&Number.isFinite(now.getTime())?now:new Date(2003,7,24,12);
 const uptime=integer(uptimeMs,0,0,365*86400000),seconds=Math.floor(uptime/1000),mode=reportDisplay(display),boot=new Date(when.getTime()-uptime);
 const {computer,user,owner}=PC_IDENTITY;
 return `MiTeC System Info 3.1 - Copyright © 1997-99 MichaL MutL

Workstation
-----------
Name: ${computer}
User: ${user}
BIOS name: AT/AT COMPATIBLE
BIOS Copyright: Phoenix Technologies LTD
BIOS Date: 09/21/05
BIOS Extended info:
Last Boot: ${stamp(boot)}
System Up Time: ${Math.floor(seconds/3600)} Hours, ${Math.floor(seconds/60)%60} Minutes, ${seconds%60} Seconds.

Operating System
----------------
Platform: Windows NT
Version: Multiprocessor Free 5.1.2600
CSD: Service Pack 3
Serial Number: 00000-000-0000000-00000
Registered User: ${owner}
Registered Organization:
Time Zone: Local time

Windows Folder: C:\\WINDOWS
System Folder: C:\\WINDOWS\\system32
Temp Folder: ${PROFILE_PATH}\\Local Settings\\Temp\\

Environment:
=C:=C:\\
ALLUSERSPROFILE=C:\\Documents and Settings\\All Users
APPDATA=${PROFILE_PATH}\\Application Data
CommonProgramFiles=C:\\Program Files\\Common Files
COMPUTERNAME=${computer}
ComSpec=C:\\WINDOWS\\system32\\cmd.exe
HOMEDRIVE=C:
HOMEPATH=${PROFILE_PATH.slice(2)}
LOGONSERVER=\\\\${computer}
NUMBER_OF_PROCESSORS=2
OS=Windows_NT
Path=C:\\WINDOWS\\system32;C:\\WINDOWS;C:\\WINDOWS\\System32\\Wbem
PATHEXT=.COM;.EXE;.BAT;.CMD;.VBS;.VBE;.JS;.JSE;.WSF;.WSH
PROCESSOR_ARCHITECTURE=x86
PROCESSOR_IDENTIFIER=x86 Family 15 Model 35 Stepping 2, AuthenticAMD
ProgramFiles=C:\\Program Files
SESSIONNAME=Console
SystemDrive=C:
SystemRoot=C:\\WINDOWS
TEMP=${PROFILE_PATH}\\Local Settings\\Temp
TMP=${PROFILE_PATH}\\Local Settings\\Temp
USERDOMAIN=${computer}
USERNAME=${user}

CPU
---
CPU: 2 x AMD Athlon 64 X2 - 2000 MHz
Submodel: Primary
Model ID: Family 15  Model 35  Stepping 2  Level 15

CPU Features:
FXSAVE/FXRSTOR instruction: Yes
MMX extension: Yes
36bit Page Size Extension: Yes
Page Attribute Table: Yes
CMOVcc (+FCMOVcc/F(U)COMI(P) opcodes: Yes
Machine Check Architecture: Yes
Page Global Extension: Yes
Memory Type Range Registers: Yes
SYSENTER/SYSEXIT extension: Yes
Processor contains an enabled APIC: Yes
CMPXCHG8B instruction: Yes
Machine Check Exception: Yes
Physical Address Extension: Yes
Model Specific Registers: Yes
Time Stamp Counter: Yes
Page Size Extension: Yes
Debugging Extension: Yes
Virtual Mode Extension: Yes
Built-In FPU: Yes

Memory
------
Physical Memory Total: 2 147 483 648 B
Physical Memory Free: 1 483 243 520 B
Page File Total: 4 294 967 296 B
Page File Free: 3 701 473 280 B
Virtual Memory Total: 2 147 352 576 B
Virtual Memory Free: 2 086 109 184 B

Allocation Granularity: 65 536 B
Application Addres Range: 00010000 - 7FFEFFFF
Page Size: 4 096 B

Display
-------
[1] VMware SVGA II

BIOS:
Technology: Raster Display
Metrics: ${mode.width} x ${mode.height} - ${mode.bits} bit
Pixel Width: 36
Pixel Height: 36
Pixel Diagonal: 51

Curve Capabilities:
Circles: Yes
Pie Wedges: Yes
Chords: Yes
Ellipses: Yes
Wide Borders: Yes
Styled Borders: Yes
Wide and Styled Borders: Yes
Interiors: Yes
Rounded Rectangles: Yes

Line Capabilities:
Polylines: Yes
Markers: Yes
Wide Lines: Yes
Styled Lines: Yes
Interiors: Yes

Polygonal Capabilities:
Alternate Fill Polygons: Yes
Rectangles: Yes
Winding Fill Polygons: Yes
Single Scanlines: Yes
Interiors: Yes

Raster Capabilities:
Requires Banding: No
Can Transer Bitmaps: Yes
Supports Bitmaps > 64K: Yes
Supports SetDIBits and GetDIBits: Yes
Supports SetDIBitsToDevice: Yes
Can Perform Floodfills: Yes
Palette Based: No
Supports StretchBlt: Yes
Supports StretchDIBits: Yes

Text Capabilities:
Capable of Character Output Precision: Yes
Capable of Stroke Output Precision: Yes
Supports Underlines: Yes
Supports Strikeouts: Yes
Supports Raster Fonts: Yes
Supports Vector Fonts: Yes
Cannot Scroll Using Blts: No

Advanced Power Management
-------------------------
AC Power Status: OnLine
Battrey Charge Status: No Battery

Media
-----
Devices:
Creative AudioPCI (ES1371,ES1373) (WDM)
Audio Codecs
Video Codecs
Legacy Audio Drivers
Media Control Devices
Microsoft Kernel System Audio Device

Sound devices:
Creative Sound Blaster PCI v5.5
Creative Sound Blaster MPU-401 v5.5
Microsoft GS Wavetable SW Synth v5.5

Network
-------
Adapters:
VMware Accelerated AMD PCNet Adapter
RAS Async Adapter
Packet Scheduler Miniport
WAN Miniport (IP)
WAN Miniport (PPTP)

IP Address: 127.0.0.1

Devices
-------
Monitors:
Plug and Play Monitor

Keyboard: Standard 101/102-Key or Microsoft Natural PS/2 Keyboard
Mouse: VMware USB Pointing Device

Printers:
None

Modems:
None

Ports:
Communications Port (COM1)

SCSI adapters:
VMware VMSCSI Controller

System devices:
Microsoft ACPI-Compliant System
PCI bus
System speaker
System CMOS/real time clock
Direct memory access controller
Programmable interrupt controller
Motherboard resources
VMware VMCI Bus Device

USB:
Standard Universal PCI to USB Host Controller
Standard Enhanced PCI to USB Host Controller
USB Root Hub

Engines
-------
Open Database Connectivity not found
Borland Database Engine not found

DirectX
-------
Installed version: 4.09.00.0904

Direct3D:
Microsoft Direct3D Hardware acceleration through Direct3D HAL
Microsoft Direct3D RGB Software Emulation

DirectPlay:
Internet TCP/IP Connection For DirectPlay
IPX Connection For DirectPlay

DirectMusic:
Microsoft Software Synthesizer

Drives
------
C: [SYSTEM] - Fixed
UNC: ${PROFILE_PATH}\\Desktop
Serial Number: 2002-0022
Capacity: 64 424 509 440 bytes
Free space: 56 525 111 296 bytes
Bytes/sector: 512
Sector/cluster: 8
Free clusters: 13 800 076
Total clusters: 15 728 640
  File Flags:
Case Is Preserved: Yes
Case Sensitive: No
Unicode Stored On Disk: Yes
Persistent Acls: Yes
File Compression: Yes
Volume Is Compressed: No
Long Filenames: Yes
Encrypted File System Support: Yes
Object IDs Support: Yes
Reparse Points Support: Yes
Sparse Files Support: Yes
Disk Quotas Support: Yes`.replaceAll('\n','\r\n');
}
