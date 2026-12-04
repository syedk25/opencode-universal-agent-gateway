toggel service

```Shell
ocbridge
```

| Command              | Action                             |
| -------------------- | ---------------------------------- |
| `ocbridge`         | Start if stopped; stop if running  |
| `ocbridge start`   | Start both services                |
| `ocbridge stop`    | Stop both services                 |
| `ocbridge restart` | Restart both                       |
| `ocbridge status`  | Check health and status            |
| `ocbridge logs`    | View live logs                     |
| `ocbridge enable`  | Enable automatic login startup     |
| `ocbridge disable` | Stop and disable automatic startup |

> Automatic startup at login will remain enabled unless you explicitly run `<span>ocbridge disable</span>`.

# Folder Structure;

**OpenCode-Bridge/**

**bin/**

V1, V2, V2.1, server startup script and manager command

**config/**

Private server password and environment configuration

**systemd/**

OpenCode and bridge service definitions

**state/**

Persistent conversation session mappings

**archive/**

Downloaded original source files

**backups/**

Previous configurations and state backups

**README.md**


### **Expected behaviour**

**Run**

Foreground

```
ocbridge
```

Starts both services and displays their live logs.

**Exit**

Automatic cleanup

Press `<span>Ctrl + C</span>` or close the terminal. The script attempts to stop both services.

**Other commands**

| Command                           | Action              |
| --------------------------------- | ------------------- |
| `<span>ocbridge</span>`         | Start and monitor   |
| `<span>ocbridge start</span>`   | Start and monitor   |
| `<span>ocbridge stop</span>`    | Stop both           |
| `<span>ocbridge restart</span>` | Restart and monitor |
| `<span>ocbridge status</span>`  | Check status        |
| `<span>ocbridge logs</span>`    | Monitor logs        |


### **Expected behaviour**

**Run**

Foreground

```
ocbridge
```

Starts both services and displays their live logs.

**Exit**

Automatic cleanup

Press `<span>Ctrl + C</span>` or close the terminal. The script attempts to stop both services.

**Other commands**

| Command                           | Action              |
| --------------------------------- | ------------------- |
| `<span>ocbridge</span>`         | Start and monitor   |
| `<span>ocbridge start</span>`   | Start and monitor   |
| `<span>ocbridge stop</span>`    | Stop both           |
| `<span>ocbridge restart</span>` | Restart and monitor |
| `<span>ocbridge status</span>`  | Check status        |
| `<span>ocbridge logs</span>`    | Monitor logs        |
