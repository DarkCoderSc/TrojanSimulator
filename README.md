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

## Roadmap

The long-term goal is to recreate the **experience of using the computer around these programs**, from the messenger conversation that started a story to the security alert that ended it.

- [ ] Reconstruct more legendary remote-access trojans from the late 1990s and 2000s, with their original clients, tools and quirks.
- [ ] Build working simulations of an Outlook mail client, MSN Messenger, ICQ and IRC, with local conversations and mailboxes.
- [ ] Link those applications into playable scenarios. A fictional ICQ file transfer, MSN conversation or malicious email attachment could begin a story you can follow across the desktop.
- [ ] Add historical viruses, worms and hoaxes, more prank and just-for-fun programs, and influential hacking utilities beyond remote-access tools.
- [ ] Recreate the defensive side of the era, including the startling Avast infection alert, Spybot – Search & Destroy and Ad-Aware.

## Copyright & Trademark

Trojan Simulator is an independent, noncommercial project made for education, historical preservation and entertainment. Third-party works and trademarks belong to their respective authors and rights holders, whether the simulator uses the originals, recreates them in code or upscales the artwork. Inclusion implies neither endorsement nor permission for further use. Each work remains subject to its own license terms and applicable law.

The Windows and Windows XP names, the Windows logo, and the original XP icons and interface artwork belong to **Microsoft**. **Charles O’Rear** photographed *Bliss*, the Windows XP wallpaper. The web player draws on **Olivier Lapicque’s ModPlug Player** and the classic artwork preserved in **Volkan Orhan’s** V2 source tree. It plays MOD and XM music with the **OpenMPT Project’s libopenmpt** decoder, bundled with **chiptune3**. The Crystal Clear theme uses assets from **CrystalXP.net**’s BricoPack, with visual design by **dlb** and Crystal icons by **Everaldo Coelho**.

If you hold rights to something used here, or represent someone who does, please tell me where it appears and whether you would like a credit corrected or the material removed. I’ll review your request and correct, replace or remove the material as appropriate. [Contact DarkCoderSc on X](https://x.com/darkcodersc)

[Simulator rights notice](shared/web/license.txt) · [Component credits and licenses](licenses/) · [Crystal Clear credits and terms](shared/web/windows-xp/crystal-clear/LICENSE.txt)
