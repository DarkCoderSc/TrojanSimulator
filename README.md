# Trojan Simulator

<a href="https://trojansimulator.com/"><img src="guide/images/launch-simulator.svg" width="314" height="58" alt="Launch Trojan Simulator in your browser"></a>

Open the Start menu, put a tracker tune on ModPlug Player and double-click the SubSeven icon. The machine on the other end of the connection lives in the same browser tab. Open a message box in the client and it appears on the desktop. Launch a program and you can find it in Task Manager.

**Trojan Simulator** is DarkCoderSc’s interactive reconstruction of the Windows utilities, pranks and remote-access trojans people remember from the dial-up era. It is for anyone curious about computer history, anyone teaching it, and anyone who remembers what an unexpected Windows shutdown countdown felt like. The beta includes **SubSeven 2.2**, **NetBus 1.70** and **five bonus simulations**.

![A connected SubSeven client and ModPlug Player playing a tracker tune on the simulated Windows desktop](guide/images/trojan-simulator.jpg)

## Start here

If the simulator is already open in your browser, begin at step 2. A local copy runs without installing any Python packages.

1. From the project directory on macOS, Linux or WSL, run the launcher below. It uses Bash and Python 3.9 or later and opens your browser at `http://127.0.0.1:8788/`.
2. Click the account picture on the welcome screen. Double-click a desktop icon to open it. **Start → All Programs** includes the shared Windows applications.
3. For a first visit, open **ModPlug Player**, then try the short NetBus walkthrough. You can switch projects using the project name at the top left. Each desktop remembers its own session.

```sh
./start.sh
```

[Desktop controls, saving and recovery](guide/desktop.md) · [First NetBus connection](guide/netbus.md) · [First SubSeven connection](guide/subseven.md)

## Choose something to explore

| Experience | What to try |
| --- | --- |
| [SubSeven 2.2](guide/subseven.md) | Create a simulated server in Edit Server, connect the client and read the virtual PC’s system information. Explore plugins and S.I.N. notifications. |
| [NetBus 1.70](guide/netbus.md) | Launch the virtual Patch server, connect the classic client, and send a message box that reports which button you pressed. Read the bundled manual in WordPad. |
| [Bonus programs](guide/bonuses.md) | See Blaster’s shutdown timer, the Format 1.0 prank, WannaCry’s decryptor, Twitch Booster’s cascading dialogs and the dancing hamster in bla.htm. A recovery button stays within reach. |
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

## Credits and rights

Open **Start → About.exe** for the project credits or **Start → license.txt** for the use notice. Both entries sit below **GitHub** on the right side of the Start menu. The music, fonts, artwork, sounds and historical interfaces have separate attribution and licensing histories. The project’s use notice and the component notices describe their scope. Several materials still have unresolved public redistribution rights.

[Project notice](shared/web/license.txt) · [Component notices and provenance](licenses/)
