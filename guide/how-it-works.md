# How the simulation works

The virtual desktop, project client and shared applications all run inside the browser. The local Python reader’s job is to serve the static package. It does not need an account, database or connection to another machine.

## One desktop, several views

Consider a NetBus screen dump. The simulator captures its desktop, displays the result in NetBus and creates a numbered PNG on the virtual desktop. Explorer can see that file. A file-manager window opened earlier can show its older listing until you refresh it. The same principle connects the other programs. A simulated process appears in Task Manager, and an available virtual web service appears in Internet Explorer.

The projects have separate desktops. A program you start on NetBus’s machine does not start on SubSeven’s machine. Music playback uses a locally bundled decoder in the browser. Optional camera, microphone and location features use browser permissions after you choose them.

## Where a session lives

Window positions, preferences and virtual machine state are saved in browser storage. Recordings and captured images use IndexedDB. Reopen the same project in the same browser profile at the same origin to resume. Changing the port changes the origin. Private browsing and clearing site data can discard a session. Use fictional information in the simulator, especially in password fields.

For a fresh start, select **Reset Environment** in the simulator and read the confirmation. To put the machine through its startup sequence while keeping its disk, choose **Reboot**.

## Run or build a local copy

The normal launcher builds the package and opens the viewer. Use Bash on macOS, Linux or WSL with Python 3.9 or later.

```sh
./start.sh
```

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

The build produces `dist/`, including the project catalog, local assets and both project entry pages. Serve that directory at the root of an HTTP or HTTPS origin. A static host must serve the real nested files, WebAssembly MIME type and the response headers supplied with the package. The GitHub guides belong with the source. Session data stays in the browser.

[Desktop walkthrough](desktop.md) · [Applications](apps.md) · [Back to the README](../README.md)
