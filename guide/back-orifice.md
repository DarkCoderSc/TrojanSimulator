# Back Orifice 1.20

Back Orifice 1.20 recreates Cult of the Dead Cow’s 1998 graphical and console clients. Both clients talk to the same virtual server on the Windows desktop you see. The project is playable in alpha. Try the graphical client first to see the server answer.

## Send a command to your desktop

1. Open the simulator and choose **Back Orifice 1.20**, marked **Alpha**. If a saved desktop opens first, use **Start → Switch project** to reach the chooser. Click the account picture on the Windows welcome screen and dismiss the alpha notice. [Open Back Orifice](https://trojansimulator.com/projects/back-orifice/1.20/)
2. Double-click **BOGUI.EXE**. **Ping host** is already selected. Leave the address at `127.0.0.1`, the port at `31337` and the password empty. Click **SEND**. The output shows `!PONG!1.20!` followed by the virtual XP computer’s name.
3. Select **Process list** and click **SEND** again. Find **BOSERVE.EXE** in the reply. That’s the program on the XP desktop that answered your ping.
4. Open **Start → All Programs → Command Prompt** and enter `ipconfig`. Copy the number beside **IP Address** into BOGUI’s target field and send **Ping host** again. The same computer name appears. Select **System info** and click **SEND** to read about that desktop.

## Other desktop shortcuts

Double-click **BOCLIENT.EXE** to try the text client. Enter `help` at its prompt to see the command groups. **BO.txt** opens a short guide to the simulated clients in read-only Notepad. **BOCONFIG.EXE** displays an availability notice in this alpha.

[Desktop controls and saving](desktop.md) · [Back to the README](../README.md)
