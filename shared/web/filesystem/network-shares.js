// A small fictional LAN for the network browser. Every path stays in memory.
// No SMB connection, credential validation, or operating-system mount occurs.
export const NETWORK_SHARES=Object.freeze([
 {path:'\\\\TROJAN-PC\\SharedDocs',host:'TROJAN-PC',name:'SharedDocs',kind:'disk',description:'Shared documents for the Trojan Simulator team'},
 {path:'\\\\TROJAN-PC\\Projects',host:'TROJAN-PC',name:'Projects',kind:'disk',description:'The weekend LAN party project'},
 {path:'\\\\TROJAN-PC\\Printer',host:'TROJAN-PC',name:'Printer',kind:'printer',description:'Trojan Simulator printer'},
 {path:'\\\\LIVINGROOM\\Photos',host:'LIVINGROOM',name:'Photos',kind:'disk',description:'Postcards and photographs'},
 {path:'\\\\LIVINGROOM\\Music',host:'LIVINGROOM',name:'Music',kind:'disk',description:'Notes for the chiptune collection'},
].map(share=>Object.freeze(share)));
const file=(path,content)=>({path,kind:'file',content,size:new TextEncoder().encode(content).length,source:'network-share'});
const folder=path=>({path,kind:'directory',source:'network-share'});
export const NETWORK_FILES=Object.freeze([
 ...NETWORK_SHARES.filter(s=>s.kind==='disk').map(s=>folder(s.path)),
 file('\\\\TROJAN-PC\\SharedDocs\\Welcome.txt','Welcome to the MSHOME workgroup!\r\n\r\nSharedDocs contains the Trojan Simulator team documents.\r\nProjects has the plan for our next LAN party.\r\nLIVINGROOM shares the holiday photo album.\r\n\r\nMap any disk share to a free drive letter, or explore its UNC path directly.\r\n'),
 file('\\\\TROJAN-PC\\SharedDocs\\Team notes.txt','Monday notes\r\n- Label the backup CD-Rs.\r\n- Bring spare network cables for Saturday.\r\n- Save the final invitation in Projects.\r\n\r\nAll files in this network are fictional.\r\n'),
 folder('\\\\TROJAN-PC\\SharedDocs\\History'),
 file('\\\\TROJAN-PC\\SharedDocs\\History\\Readme.txt','History index\r\n2001 - first home network\r\n2002 - the spare PC joins MSHOME\r\n2003 - the first LAN party\r\n'),
 file('\\\\TROJAN-PC\\Projects\\LAN party.txt','LAN PARTY - Saturday, 18:00\r\n\r\nBring your PC, a power strip, and your best Quake map.\r\nTROJAN-PC hosts the shared documents.\r\nLIVINGROOM is in charge of the photo album.\r\n'),
 folder('\\\\TROJAN-PC\\Projects\\Invitations'),
 file('\\\\TROJAN-PC\\Projects\\Invitations\\Invitation.txt','You are invited!\r\n\r\nAn evening of old games, chiptunes and pizza.\r\nPlease arrive before the network-cable treasure hunt begins.\r\n'),
 file('\\\\LIVINGROOM\\Photos\\Photo notes.txt','Holiday album\r\nNight ride: the drive home after the LAN party.\r\nAutumn postcard: a greeting from the countryside.\r\n'),
 {path:'\\\\LIVINGROOM\\Photos\\Night ride.jpg',kind:'file',size:38412,source:'network-share',image:'/shared/documents/assets/night-ride.svg'},
 {path:'\\\\LIVINGROOM\\Photos\\Autumn postcard.jpg',kind:'file',size:29140,source:'network-share',image:'/shared/documents/assets/postcard.svg'},
 file('\\\\LIVINGROOM\\Music\\Playlist.txt','Saturday soundtrack\r\n1. Intro tune\r\n2. A four-channel adventure\r\n3. One more round\r\n\r\nOpen ModPlug Player on the desktop to hear the local chiptune collection.\r\n')
].map(entry=>Object.freeze(entry)));
