# The Windows applications

Both project desktops include the same everyday programs. Open **Start → All Programs** for applications without a desktop shortcut. Files created in one application are available to the others on that same virtual desktop.

## Music and sound

**ModPlug Player** plays the bundled tracker music. A module stores note patterns, instruments and samples that the player mixes during playback. Open the player, click **Play** if needed, and open **Playlist** to search for another tune. In **Setup** you can show the spectrum, switch between stereo and mono, and toggle the taskbar controls.

![ModPlug Player playing a module with its two spectrum displays and transport controls](images/modplug.jpg)

**Sound Recorder** opens and plays virtual WAV files. To make one, open **Sound Recorder**, click the red Record button, choose whether to grant the browser microphone access, then click Stop and **File → Save As**. Choose a location on the virtual disk and give the WAV a name. The waveform responds to recording and playback. If you decline microphone access or have no input device, the recorder indicates that it is recording silence. Save before closing the browser tab.

![Sound Recorder with the File menu open, showing New, Open, Save, Save As and Quit](images/sound-recorder.jpg)

## Files and tools

| Application | What to try |
| --- | --- |
| **My Computer** | Browse the virtual C: drive and inspect the separate read-only D: backup. |
| **My Documents** | Open the supplied fictional notes and pictures or find something you saved during the session. |
| **My Network Places** | Explore the shares configured on the simulated network. |
| **Notepad** | Open a plain-text file, change a line and save it to the virtual disk. |
| **WordPad** | Open **NetBus.rtf** on the NetBus desktop to see the manual’s original headings, alignment and lists. |
| **Calculator** | Try the standard keypad, memory buttons and arithmetic. |
| **Task Manager** | Open a program, then find its window or process. Inspect startup entries to see what the simulated desktop launches at login. |
| **Command Prompt** | Type `HELP` to see the available commands. Open Calculator, then run `tasklist /FI "IMAGENAME eq calc.exe"` to find its process ID. Use that number in `taskkill /PID 1234` to close it. |
| **About.exe** | Read the project credits and explore its music and artwork. |

[See the manual in WordPad](netbus.md#explore-the-three-files)

## Internet Explorer

Open **Internet Explorer** from All Programs. Its **Available services** page lists the sites, proxy and FTP services currently reachable on that project’s simulated network. The list can be empty on a fresh desktop. Click a service to visit it, or use **Home** on the Favorites bar to return. Previously visited addresses appear in the address dropdown.

![The simulated Internet Explorer home page listing the SubSeven Logger service](images/internet-explorer.jpg)

[Desktop guide](desktop.md) · [How files and services fit together](how-it-works.md) · [Back to the README](../README.md)
