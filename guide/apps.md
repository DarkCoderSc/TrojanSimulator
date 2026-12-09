# The Windows applications

Open **Start → All Programs** to find the everyday Windows applications. Each historical project has a separate desktop. Within a project, Notepad, Explorer and the other applications all see the same virtual files.

## Write a note and find it again

1. Choose **Start → All Programs → Notepad** and type a sentence.
2. Choose **File → Save As…**. The location is the simulated **Desktop**. Enter `hello.txt` and click **Save**.
3. Close Notepad. Double-click **hello.txt** on the desktop, add another line, and choose **File → Save**. You can reopen and edit text files you created this way. The supplied reference documents open read-only.

<img src="images/notepad-save.jpg" width="700" alt="Notepad with a short note and Save As open to the virtual Desktop, with hello.txt in the File name field">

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
| **Windows Picture and Fax Viewer** | Double-click a supported picture in a folder to open it in its own window. Captures saved by a simulated application can also open here. |
| **Media Player** | Double-click a supported simulated desktop AVI to play its recorded frames. |
| **WordPad** | Open **NetBus.rtf** on the NetBus desktop to see the manual’s original headings, alignment and lists. |
| **Calculator** | Try the standard keypad, memory buttons and arithmetic. |
| **Task Manager** | Open a program, then find its window or process. Inspect startup entries to see what the simulated desktop launches at login. |
| **Command Prompt** | Type `HELP` to see the simulated commands. Try `dir` to list virtual files or `tasklist` to see the running processes. `HELP NC` explains how the simulated netcat exchanges text or files between two prompt windows. |
| **About.exe** and **license.txt** | Open the Start menu for the project credits, music, artwork and use notice. |

Open **Calculator**, then double-click **taskmgr.exe** on the desktop. On **Applications**, find Calculator by its window title. On **Processes**, press **C** to jump to process names beginning with that letter and look for `calc.exe`. The **Performance** tab shows the modeled machine's activity. **Startup** lists programs registered to start with Windows.

<img src="images/task-manager.jpg" width="460" alt="Task Manager in the Crystal Clear theme, showing Applications, Processes, Performance and Startup tabs and the virtual process list">

## Try a Windows dialog

To try the desktop’s dialogs, type `debug` in **Command Prompt**. In **Component Tester**, choose an icon and button set, then click **Show dialog**. The button you press appears under **Last response**. **Show balloon** previews the selected notification icon above the system tray.

Under **Progress bar**, set the minimum, maximum, increment and interval in milliseconds, then click **Start**. For example, a range from 0 to 100 with an increment of 10 and an interval of 250 ms fills in 2.5 seconds. **Stop** holds the current value for inspection. Starting again begins at the minimum.

<img src="images/component-tester.jpg" width="342" alt="Component Tester with a message icon picker, dialog buttons, a tray balloon and a running progress bar">

## Internet Explorer

Open **Internet Explorer** from All Programs. Its **Available services** page lists the sites, proxy and FTP services currently reachable on that project’s simulated network. The list can be empty on a fresh desktop. Click a service to visit it, or use **Home** on the Favorites bar to return. Previously visited addresses appear in the address dropdown.

![The simulated Internet Explorer home page listing the SubSeven Logger service](images/internet-explorer.jpg)

[See the NetBus manual in WordPad](netbus.md#explore-the-three-files) · [Desktop guide](desktop.md) · [How files and services fit together](how-it-works.md) · [Back to the README](../README.md)
