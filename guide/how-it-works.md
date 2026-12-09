# How the simulation works

The chooser opens a whole Windows desktop for the project you pick. A **project** is the historical program and its version. The **desktop** is its virtual computer, with windows, disks and applications of its own. If you are new to the simulator, the [illustrated first five minutes](desktop.md) takes you from the chooser to a working application.

## One desktop, several views

Consider a NetBus screen dump. The simulator captures its desktop, displays the result in NetBus and creates a numbered PNG on the virtual desktop. Explorer can see that file. A file-manager window opened earlier can show its older listing until you refresh it. The same principle connects the other programs. A simulated process appears in Task Manager, and an available virtual web service appears in Internet Explorer.

The projects have separate desktops. A program you start on NetBus’s machine does not start on SubSeven’s machine. Music playback uses a locally bundled decoder in the browser. Optional camera, microphone and location features use browser permissions after you choose them.

To see this separation yourself, [make a note in Notepad](apps.md#write-a-note-and-find-it-again), return to the chooser, and open another project. Return to your original desktop to find the note again.

## Where a session lives

Window positions, preferences and virtual machine state are saved in browser storage. Recordings and captured images use IndexedDB. Reopen the same project in the same browser profile at the same origin to resume. Changing the port changes the origin. Private browsing and clearing site data can discard a session. Use fictional information in the simulator, especially in password fields.

For a fresh start, select **Reset Environment** in the simulator and read the confirmation. To put the machine through its startup sequence while keeping its disk, choose **Reboot**.

## Run or build a local copy

The normal launcher builds the package and opens the viewer. Use Bash on macOS, Linux or WSL with Python 3.9 or later.

```sh
./start.sh
```

The launcher opens the chooser at `http://127.0.0.1:8788/` on a first visit. Choose SubSeven, NetBus or the [Back Orifice 1.20 alpha](back-orifice.md). With a saved desktop open, use **Start → Switch Project** to see all available cards.

To select a port and open your own browser, run the following command and visit `http://127.0.0.1:8790/`. Leave the terminal open while you explore. Press **Ctrl+C** there to stop the reader.

```sh
./start.sh --no-browser --port 8790
```

These commands prepare and verify the static files locally.

```sh
python3 tools/build_static.py
python3 tools/build_static.py --check
./start.sh --check
```

The build produces `dist/`, including the public catalog, local assets and entry pages for SubSeven 2.2, NetBus 1.70 and the Back Orifice 1.20 alpha. Serve `dist/` at the root of an HTTP or HTTPS origin for the public edition. A static host must serve the real nested files, WebAssembly MIME type and the response headers supplied with the package. The GitHub guides belong with the source. Session data stays in the browser.

## Where things live

| If you are looking for… | Open this part of the repository |
| --- | --- |
| The launch page, chooser and project cards | [Launcher](../web/) |
| The common Windows desktop, themes, Bonus programs and applications | [Shared desktop](../shared/web/) |
| A particular historical program | [Projects](../projects/). Each family has a version folder, such as [SubSeven 2.2](../projects/subseven/2.2/) or [NetBus 1.70](../projects/netbus/1.70/). Inside it, `project.json` describes the version and `web/` contains its desktop-specific code and assets. |
| Which projects ship together | [Public project registry](../projects.json). It lists the versions included in the static build. A local reader can also present separately installed projects in the chooser. |
| The source assets selected for the website | [Runtime inventory](../runtime-sources.json). The build uses this list to assemble the site in `dist/`. |
| A music, icon, typeface or theme credit | [Copyright & Trademark](../README.md#copyright--trademark) and [component notices](../licenses/) |
| A walkthrough with pictures | [Desktop](desktop.md), [applications](apps.md), [projects](../README.md#choose-something-to-explore) or [Bonus programs](bonuses.md) |

[Desktop walkthrough](desktop.md) · [Applications](apps.md) · [Back to the README](../README.md)
