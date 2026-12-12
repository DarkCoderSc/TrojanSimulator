# Trojan Simulator

Trojan Simulator recreates the remote-access trojans, utilities and pranks of the dial-up era in your browser. Its goal is to preserve what it was like to use them on a Windows PC. In SubSeven, for example, you can send a message from the client and watch the dialog appear on the virtual desktop. Open Task Manager and you can see which programs are running.

![SubSeven 2.2 connected to the virtual Windows XP computer, with PC Info open and ModPlug playing a tracker tune](guide/images/trojan-simulator.jpg)

## Getting started

<a href="https://trojansimulator.com/"><img src="guide/images/launch-simulator.svg" width="314" height="58" alt="Launch Trojan Simulator in your browser"></a>

1. **Choose a project.** On the startup page, choose **SubSeven 2.2**, **NetBus 1.70** or **Back Orifice 1.20**. Each card shows the original program’s version and release year. The red **Alpha** ribbon on Back Orifice marks a playable reconstruction with some features still in development.
2. **Enter the desktop.** Click the account picture on the Windows welcome screen. Double-click an icon to open a program, or use **Start → All Programs**. To try the SubSeven client pictured above, follow the [first connection walkthrough](guide/subseven.md#make-your-first-connection).
3. **Switch projects.** Click the **Trojan Simulator** logo above the desktop or choose **Start → Switch project** to return to all project cards. For a quick switch, click the project name beside the logo. Its menu lists the desktops you can resume, with a check mark beside the one you’re viewing.

**What does Active Session mean?** The simulator saves your desktop automatically in this browser. Once a project has a save, its card shows a pulse icon and **Active Session**. Select that card to return to your virtual files and open windows. Several cards can carry the badge because each project has its own save. Returning to the home page in the same browser profile normally reopens the desktop you last used.

**Running a local copy?** From the project directory on macOS, Linux or WSL, run `./start.sh` with Bash and Python 3.9 or later. It opens the simulator at `http://127.0.0.1:8788/`. [Local setup](guide/how-it-works.md#run-or-build-a-local-copy) · [Illustrated desktop walkthrough](guide/desktop.md)

## Choose something to explore

| Experience | What to try |
| --- | --- |
| [SubSeven 2.2](guide/subseven.md) | Create a simulated server in Edit Server, connect the client and read the virtual PC’s system information. Explore plugins and S.I.N. notifications. |
| [NetBus 1.70](guide/netbus.md) | Launch the virtual Patch server, connect the classic client, and send a message box that reports which button you pressed. Read the bundled manual in WordPad. |
| [Back Orifice 1.20](guide/back-orifice.md) (alpha) | Open the graphical client and send **Ping host** for a reply from the simulated machine. Open the console client to explore its text commands. |
| [Bonus programs](guide/bonuses.md) | Open the Bonus folder on the virtual desktop. The illustrated guide shows how to launch each program and recover afterward. |
| [Desktop applications](guide/apps.md) | Play tracker music, edit a document, record a WAV, inspect running programs or browse the virtual services in Internet Explorer. |
| [How it works](guide/how-it-works.md) | Follow a virtual file from one application to another, learn where saves live and build the static site locally. |

## What touches your computer

The historical programs, processes, disks and network services run as browser models. Desktop captures use the simulated screen. A microphone, webcam or location feature can request the corresponding browser permission when you choose to use it. Music playback and recordings use the browser’s audio system. Your virtual files, recordings and settings stay in storage belonging to the current browser profile and site. A private window or another port can give you a different desktop.

Double-click **Winamp** on the desktop or open it from **Start → All Programs**. Crystal Clear also puts Winamp beside ModPlug on RocketDock. If you’ve customized your dock, drag the desktop shortcut onto it to add Winamp without changing the rest of your layout. Choose **View player** to explore the classic controls without signing in. Streaming requires Spotify Premium. Reloading the page or reopening Winamp in the same tab keeps you connected. Press **Play** to resume. To clear the connection, open the top-left Winamp menu and choose **Disconnect**.

Winamp starts with [Good Old Days (TS)](https://open.spotify.com/playlist/14FRrufq4zUGi8v5SmQkCD) and shuffle turned on. Choose **Settings** in the top-left Winamp menu, or click the playlist name or **List Opts**. All three open **Simulator settings → Player**. Paste a Spotify playlist link or URI. **Save** appears inside the field when you edit it. Click it or press Enter to verify the playlist and use it across all projects in this browser. Once you’ve chosen a different playlist, **Use default** restores the original. Close settings with **×** or Escape.

Click **SK** and choose **Winamp Classic** or **Winamp5 Classified**. A check mark shows the current skin. The browser remembers your choice across projects. Click **PL** or press **Alt+E** to show or hide the playlist. Click the spectrum display to cycle through visualizations. The lightning bolt opens **About Winamp**.

Drag any empty area of the player to move it. The playlist starts attached. Drag its title bar, an empty area or the bottom-right grip to move it separately. Bring its edge close to the player to snap them back together. Double-click either title bar or click the button next to its **X** to collapse just that panel into a strip. Repeat to expand it.

## Roadmap

The long-term goal is to recreate the **experience of using the computer around these programs**, from the messenger conversation that started a story to the security alert that ended it.

- [ ] Reconstruct more legendary remote-access trojans from the late 1990s and 2000s, with their original clients, tools and quirks.
- [ ] Build working simulations of an Outlook mail client, MSN Messenger, ICQ and IRC, with local conversations and mailboxes.
- [ ] Link those applications into playable scenarios. A fictional ICQ file transfer, MSN conversation or malicious email attachment could begin a story you can follow across the desktop.
- [ ] Add historical viruses, worms and hoaxes, more prank and just-for-fun programs, and influential hacking utilities beyond remote-access tools.
- [ ] Recreate the defensive side of the era, including the startling Avast infection alert, Spybot – Search & Destroy and Ad-Aware.

## Copyright & Trademark

Trojan Simulator is an independent, noncommercial project made for education, historical preservation and entertainment. Third-party works and trademarks belong to their respective authors and rights holders, whether the simulator uses the originals, recreates them in code or upscales the artwork. Inclusion implies neither endorsement nor permission for further use. Each work remains subject to its own license terms and applicable law.

The Windows and Windows XP names, the Windows logo, and the original XP icons and interface artwork belong to **Microsoft**. **Charles O’Rear** photographed *Bliss*, the Windows XP wallpaper. The ModPlug simulation draws on **Olivier Lapicque’s ModPlug Player** and the classic artwork preserved in **Volkan Orhan’s** V2 source tree. It plays MOD and XM music with the **OpenMPT Project’s libopenmpt** decoder, bundled with **chiptune3**. The Crystal Clear theme uses assets from **CrystalXP.net**’s BricoPack, with visual design by **dlb** and Crystal icons by **Everaldo Coelho**.

**Justin Frankel** created **Winamp** at **Nullsoft**. The simulator uses the Winamp application icon and original [Base 2.91 and Winamp5 Classified artwork](licenses/winamp/NOTICE.txt) with controls and a simulated spectrum implemented in web code. **Sven Kistner** designed Classified. **Zarko Jovic** and **GuidoD** created the classic version, with edits by **Wildrose-Wally**. Music streams through **Spotify** using the listener’s account. The project includes no recordings from the playlist.

If you hold rights to something used here, or represent someone who does, please tell me where it appears and whether you would like a credit corrected or the material removed. I’ll review your request and correct, replace or remove the material as appropriate. [Contact DarkCoderSc on X](https://x.com/darkcodersc)

[Simulator rights notice](shared/web/license.txt) · [Component credits and licenses](licenses/) · [Crystal Clear credits and terms](shared/web/windows-xp/crystal-clear/LICENSE.txt)
