# VisualDeck protocol

Any IDE or editor can work with the VisualDeck keys. It needs an extension that connects to the Stream Deck
plugin and speaks the protocol below. The plugin needs no changes for it. The extensions for
[Visual Studio](../src/VisualDeck.VisualStudio) and [VS Code](../src/vscode-extension) are two examples; the one
for VS Code is the better template, because it uses the neutral action names.

## Connection

- The plugin listens on TCP `127.0.0.1:39217`. The extension is the client. Make the port configurable.
- Messages are JSON objects in UTF-8, one per line, separated by `\n`.
- The plugin greets with `{"type":"welcome","app":"visualdeck","protocol":1}`. **Wait for this line and close the
  connection if anything else arrives**, because another program could use the port.
- Open **one connection per window**, even if several windows share a process.
- If the connection fails or ends, try again every few seconds. The plugin only runs while the Stream Deck software does.
- Ignore unknown fields and message types. New ones may be added without a new protocol version.

## Extension → plugin

### `hello`

Send it once after the greeting. A window is listed only after its `hello`.

```json
{"type":"hello","app":"vscode","name":"VS Code","id":"vscode-1234","pid":1234,"version":"1.110.1"}
```

| Field | Meaning |
|---|---|
| `app` | Short id of the IDE in lower case. It also selects the custom commands of a key (see below). Without it the client is treated as Visual Studio. |
| `name` | Display name, shown in the instance switcher |
| `id` | Unique per window, and stable while the window is open. Default: `<app>-<pid>` |
| `version` | IDE version, only for the log |

### `state`

Send the complete state after `hello` and after every change. Only `debug` and `build` are required.

```json
{"type":"state","debug":"design","build":"idle","solution":"shop","root":"C:\\work\\shop-1","repo":"shop","branch":"feature/cart","actions":["start","build","format"]}
```

| Field | Meaning |
|---|---|
| `debug` | `design` (not debugging), `run` or `break` (stopped) |
| `build` | `idle`, `building`, `succeeded` or `failed` (result of the last build) |
| `solution` | Name of the open solution, project or workspace |
| `root` | Working folder: Git root, otherwise the project folder. Its name is the title of the instance. |
| `repo`, `branch` | Git repository name and branch |
| `configuration`, `startup` | Build configuration (`Debug\|x64`) and what is being debugged |
| `actions` | **Actions that can be run right now.** All other keys are dimmed. Leave it out if the IDE cannot tell; the keys then follow the debug and build state. |

### `focus`

`{"type":"focus","lastActive":1798631000000}`: the window got the focus, as Unix time in milliseconds. Send it on
every activation, and after `hello` with the time of the last one. Keys act on the window with the latest focus.
A window that changes to `break` becomes the target as well.

### `debugInfo`

Send it after every stop, and when the user selects another stack frame. Send `{"type":"debugInfo","cleared":true}`
when debugging ends.

```json
{"type":"debugInfo","reason":"breakpoint","function":"Cart.Total","fullFunction":"Shop.Cart.Total","file":"Cart.cs","line":42,
 "vars":[{"name":"sum","value":"12.5","type":"decimal","auto":true}]}
```

| Field | Meaning |
|---|---|
| `reason` | `breakpoint`, `step`, `exception`, `unhandled`, `pause` or `break` |
| `function`, `fullFunction` | Short name for display, and full name (used to detect a change of method) |
| `file`, `line` | File name without path, and 1-based line |
| `thread`, `process` | Names, optional |
| `exception` | `{"type":"…","message":"…"}`, only for exceptions |
| `vars` | At most about 24, most important first. `auto` marks variables used in the current or previous line. Shorten long values (about 160 characters). |

### `result`

`{"type":"result","id":7,"ok":true}` or `{"type":"result","id":7,"ok":false,"error":"…"}`. Answer **every** message
that has an `id` within 10 seconds, otherwise the key shows a warning. Do not wait for long operations such as a
build; answer as soon as they have been started.

## Plugin → extension

| Message | Task |
|---|---|
| `{"type":"exec","id":1,"action":"step-over","focusEditor":false}` | Run a neutral action (list below) |
| `{"type":"exec","id":2,"command":"editor.action.rename","args":"","focusEditor":true}` | Run a command of the IDE by its own name, from a *VS Command* key or a custom dial |
| `{"type":"activate","id":3}` | Bring this window to the front. Windows normally blocks this for programs in the background; the plugin passes on the permission right before it sends the message, so do it immediately. |
| `{"type":"copy","id":4,"text":"12.5"}` | Copy the text to the clipboard |

With `focusEditor`, move the focus from tool windows to the editor first. Answer with `ok: false` if something is
unknown or not possible at the moment.

Visual Studio is the exception: the plugin sends it Visual Studio command names in `command` instead of `action`.

### Actions

| Group | Actions |
|---|---|
| Debug | `start`, `continue`, `pause`, `start-without-debugging`, `step-into`, `step-over`, `step-out`, `stop`, `restart`, `hot-reload`, `toggle-breakpoint`, `show-location` |
| Build | `build`, `rebuild`, `cancel-build` |
| Editor | `format`, `toggle-comment`, `comment`, `uncomment`, `save-all`, `zoom-in`, `zoom-out`, `zoom-reset` |
| Navigation | `navigate-back`, `navigate-forward`, `go-to-definition`, `next-error`, `previous-error`, `next-tab`, `previous-tab` |

- `continue` should start debugging if nothing is running. A dial has only one command for both cases.
- `show-location` opens the file at the statement where the debugger stopped.
- None of the actions is mandatory. Leave out what the IDE has no equivalent for.

## Remote windows

The plugin only accepts connections from the same computer. If your IDE can work on WSL, SSH or container
targets, run the extension on the local side and:

- add the kind of target to `name`, e.g. `VS Code SSH`,
- send `root`, `repo` and `branch` of the remote folder,
- check that debug events reach the local side. In VS Code, for example, the messages of a remote debug adapter
  do not, so the extension follows the selected stack frame instead.

## Custom commands in the settings of a key

Command names differ between IDEs, so the *VS Command* key and the custom dial store one per IDE: `command` for
Visual Studio and `command.<app>` for all others (likewise `args.<app>`, `cw.<app>`, `ccw.<app>`, `push.<app>`,
`touch.<app>`). To offer input fields for a new IDE, add them to `command.html` and `dial.html` in
[`src/streamdeck-plugin/com.visualdeck.vs.sdPlugin/ui`](../src/streamdeck-plugin/com.visualdeck.vs.sdPlugin/ui).

## Testing without a Stream Deck

Quit the Stream Deck software (or use another port), then run the plugin side on its own. It logs what your
extension sends and renders the keys to `.test/preview.html`:

```powershell
cd src/streamdeck-plugin
npm install
npx esbuild scripts/test-panels.ts --bundle --platform=node --format=esm --outfile=.test/test-panels.mjs
$env:VISUALDECK_PORT = "39218"   # optional
node .test/test-panels.mjs 600
```

Type `run step-over`, `exec <command>`, `activate <id>` or `copy <text>` to send messages.

Extensions for other IDEs are welcome, in this repository as a pull request or in your own.
