# SubSeven 2.2

The chooser lists SubSeven 2.2 under **2001**, the year of this version. The project gives you three tools on one virtual desktop. **Edit Server** creates a simulated server file, **SubSeven** is the client, and **S.I.N.** displays simulated server notifications. This walkthrough uses the defaults.

## Make your first connection

1. Double-click **EditServer.exe** and choose **run in normal mode**.

   <img src="images/subseven-editor-start.jpg" width="262" alt="SubSeven's mode selector with run in normal mode as the second button">

2. Click **save as…**, keep the suggested name **server.exe**, and choose **Save**.

   <img src="images/subseven-editor.jpg" width="620" alt="EditServer in normal mode with server settings and the save as button at the bottom left">
3. Double-click the new **server.exe** on the simulated desktop. In the simulated Windows Security Alert, click **Unblock**.
4. Open **sub7.exe**. Leave the destination at `127.0.0.1` and port at `27374`, then click **connect**. The status bar shows **connected** and the button changes to **disconnect**.
5. Expand **connection** in the tree and choose **pc info**. The separate window describes the virtual Windows machine.

![SubSeven’s connection tree and the PC Info window showing the virtual computer’s system folder and machine name](images/subseven.jpg)

## Three things to try next

- **Compare two views of a file.** Open a folder in the client file manager and in the desktop’s Explorer. The client lists a snapshot. Refresh it after making a change elsewhere.
- **Watch a plugin load.** The default server includes its plugins. In the client’s plugin manager, unload `s7moreinfo.dll` from the current instance, then choose **connection → more pc info**. Watch the simulated transfer and installation complete before the information opens. Restarting that virtual server restores its embedded plugins.
- **Try a notification.** Open **sin.exe** and enable listening on its virtual port. The scenario control becomes available when the listener is ready. Receiving a simulated notification adds an entry to S.I.N. that you can double-click to connect.

If the client stays disconnected, check that you launched the new desktop file, allowed the simulated firewall prompt, and entered the port saved by Edit Server. Saving the file and running it are separate steps.

[Desktop guide](desktop.md) · [How files and services fit together](how-it-works.md) · [Back to the README](../README.md)
