# VisualDeck

[![CI](https://github.com/remostirnimann/VisualDeck/actions/workflows/ci.yml/badge.svg)](https://github.com/remostirnimann/VisualDeck/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/remostirnimann/VisualDeck)](https://github.com/remostirnimann/VisualDeck/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-%E2%98%95-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/remosti)

Control **Visual Studio** and **VS Code** from an **Elgato Stream Deck**: run, step, stop, restart, build, format,
comment and more, with the live debug state shown on the deck.

There is no keyboard emulation. An extension runs the commands inside the IDE, so keyboard focus,
shortcut mappings and two-step shortcuts like `Ctrl+K, Ctrl+D` don't matter. The
[protocol](docs/protocol.md) is open, so extensions for other IDEs can use the same keys.

![Stream Deck XL while stopped at a breakpoint](docs/images/deck-overview.svg)

## Features

- **24 actions** for debugging, building and editing. Keys adapt to the current state: *Run* turns
  into *Continue*, unavailable keys are dimmed, a bar shows running (green) or paused (orange), and
  the build key shows the last result.
- **Multiple instances, mixed as you like.** Commands go to the Visual Studio or VS Code window you
  used last. An instance that stops at a breakpoint or exception becomes the target automatically.
- **Instance switcher.** Shows every open window with its working folder, solution, branch
  and debug state. Press a key to bring that instance to the front.
- **Debug overview.** Current method, line, file and exception, plus the variables of the current
  code line, right on the deck. Changed values are highlighted, and pressing a key copies the value.
- **Stream Deck+ dials** with presets (Debug, Navigation, Errors, Tabs, Zoom or your own commands)
  and touch-strip views for the instance switcher and the debug overview.
- **Any command** of Visual Studio or VS Code on a key, e.g. `Edit.GoToDefinition` or `editor.action.rename`.
  One key can hold a command for each.

### Instance switcher

![Instance switcher keys and dial](docs/images/instances.svg)

Put several **VS Instance** keys into a Stream Deck folder; they number themselves by position.
The title is the working folder, so several clones or worktrees of the same repository are easy to
tell apart; the solution and the branch are below it. If two folders have the same name, the parent
folder is shown as well. VS Code windows carry the name of the IDE. The current target has a blue frame.

Gitflow prefixes are shown as a colour instead of text: `feature/` green, `bugfix/` orange,
`hotfix/` red, `release/` blue and `support/` turquoise. Other branches are purple.

### Long press: overview on the keys

Hold a key or dial for half a second (or long-touch the touch strip above the dial) and all visible
VisualDeck keys temporarily show an overview. No extra page or folder is needed.

| Hold | Overview | Closes |
| --- | --- | --- |
| *Status* key or *VS Instances* dial | All instances; press one to bring it to the front | After a choice, with *Back*, or after 10 seconds |
| *Debug location* key or *Debug overview* dial | Location and variables; press a variable to copy its value | With *Back*, by pressing the location, or when debugging ends |

Holding the dial again closes the overview, too. Keys of other plugins stay as they are. The keys and
dials in the table react to a short press on release; all other keys still react immediately.

### Debug overview

![Debug overview keys and dial](docs/images/debug.svg)

- **Debug: Location** shows class, method, line and file, or the exception type and message.
  Pressing it jumps to the current statement in the IDE.
- **Debug: Variable** shows name, value and type. Several keys number themselves. Variables used in
  the current or previous code line come first (blue dot), then the other locals. Values that
  changed since the last stop in the same method are orange. Pressing a key copies the value.

> Visual Studio's *Autos* window isn't available through automation. VisualDeck approximates it
> from the identifiers in the current and previous code line, which comes very close.

### Languages

VisualDeck speaks English, German, Spanish, French, Italian, Dutch, Polish, Portuguese, Turkish and Japanese.
It follows the language of the Stream Deck software. That software does not offer Italian, Dutch, Polish,
Portuguese and Turkish; if it is set to English, the keys and settings use the display language of Windows
instead, while the names in the action list stay English. The settings in Visual Studio and VS Code follow the
language of the IDE. Terms such as *Step Over* and *Build* are not translated.

The translations were not made by native speakers. Corrections are welcome: `src/locales.ts` (keys and dials),
`scripts/locales` (action list) and `com.visualdeck.vs.sdPlugin/ui/locales` (settings pages), all in
`src/streamdeck-plugin`. `npm run check-texts` shows whether everything fits and is complete.

### Visual Studio and VS Code compared

| | Visual Studio | VS Code |
|---|---|---|
| Debugging, breakpoints, debug overview | yes | yes, independent of the language; tested with Node.js |
| Build and build result | solution | default build task of the folder; tasks that run in the background are ignored |
| Rebuild, Hot Reload | yes | no equivalent, keys are dimmed |
| Step Into / Over without debugging | starts debugging | dimmed |
| Bring a window to the front | yes | windows with an open folder |
| WSL, SSH | – | yes, shown as *VS Code WSL* and *VS Code SSH*; install the extension locally on Windows as usual |

## Requirements

- Windows 10/11
- Stream Deck software 7.1 or later (any Stream Deck model; dials need a Stream Deck+)
- Visual Studio 2022 17.14 or later, or Visual Studio 2026 (Community, Professional or Enterprise),
  and/or VS Code 1.90 or later

## Installation

1. Download the Stream Deck plugin and the extension for your IDE from the [latest release](https://github.com/remostirnimann/VisualDeck/releases/latest).
2. Double-click `VisualDeck-<version>.streamDeckPlugin` to install the Stream Deck plugin.
3. **Visual Studio:** close it and double-click `VisualDeck.VisualStudio-<version>.vsix`.
   **VS Code:** in the *Extensions* view choose **… › Install from VSIX…** and select
   `VisualDeck.VSCode-<version>.vsix`. Don't double-click this file, that would open the Visual Studio installer.
4. Drag the actions from the **VisualDeck** category onto your Stream Deck.
   The *Status* key shows your solution or folder as soon as the IDE is connected.

Settings in Visual Studio: **Tools › Options › VisualDeck** (enabled, host, port).
Settings in VS Code: `visualdeck.enabled` and `visualdeck.port`.

## How it works

```
Stream Deck ──► Stream Deck plugin (Node.js/TypeScript)      TCP server on 127.0.0.1:39217
                         ▲  newline-delimited JSON
                         ├── Visual Studio extension (C#)       ──► DTE.ExecuteCommand
                         ├── VS Code extension (TypeScript)     ──► vscode.commands.executeCommand
                         └── your IDE: see docs/protocol.md
                (every window connects; commands go to the one focused last)
```

The connection only listens on the loopback interface. The plugin greets each client with a
`welcome` message, and the extension only talks to a server that answers this way.

Windows only lets the program you are working with change the foreground window. The Visual Studio
extension handles this itself; for all other IDEs the plugin passes on the permission, using the Windows API
through [koffi](https://koffi.dev).

| Folder | Contents |
|---|---|
| `src/VisualDeck.VisualStudio` | Visual Studio extension, loads in the background on startup |
| `src/vscode-extension` | VS Code extension |
| `src/streamdeck-plugin` | Stream Deck plugin (`@elgato/streamdeck` v3, Node.js 24) |
| `src/streamdeck-plugin/src/catalog.ts` | **All keys and dial presets.** Add new actions here. |
| `docs/images` | Images in this README, rendered from the real key code (`npm run docs`) |

### Protocol

The protocol is small, documented in [docs/protocol.md](docs/protocol.md) and open to extensions for other IDEs
such as JetBrains, Eclipse or NetBeans. Contributions are welcome.

## Building from source

Requirements: Node.js 22.18 or later, Visual Studio 2022/2026 (for MSBuild). The *Visual Studio
extension development* workload is not needed; the VS SDK comes from NuGet.

```powershell
# Stream Deck plugin
cd src/streamdeck-plugin
npm install
npm run build        # typecheck, generate manifest.json and icons, bundle to bin/plugin.js, copy koffi
npm run link         # register the plugin with the Stream Deck software (once)
npm run restart      # reload after changes
npm run pack         # create dist/com.visualdeck.vs.streamDeckPlugin
npm run docs         # re-render docs/images
npm run check-texts  # check length and completeness of the translations
```

```powershell
# Visual Studio extension
& "C:\Program Files\Microsoft Visual Studio\18\Community\MSBuild\Current\Bin\MSBuild.exe" `
  src\VisualDeck.VisualStudio\VisualDeck.VisualStudio.csproj -restore -t:Rebuild -p:Configuration=Release -nodeReuse:false
# Output: src\VisualDeck.VisualStudio\bin\Release\net48\VisualDeck.VisualStudio.vsix
```

```powershell
# VS Code extension
cd src/vscode-extension
npm install
npm run build
npm run pack         # create dist/visualdeck-vscode.vsix
```

`-nodeReuse:false` keeps MSBuild worker processes from lingering and blocking the VSIX installer.

### Testing without a Stream Deck

`scripts/test-panels.ts` acts as the plugin, logs the instance list and debug data, and writes
`.test/preview.html` with all rendered keys and dial views. It reads commands like
`run step-over`, `activate <id>` or `copy <text>` from stdin.

`scripts/test-hub.ts` runs build, step into, format, step over and stop in a running Visual Studio:

```powershell
cd src/streamdeck-plugin
npx esbuild scripts/test-hub.ts --bundle --platform=node --format=esm --outfile=.test/test-hub.mjs
node .test/test-hub.mjs
```

`scripts/test-vscode.ts` does the same with VS Code; its header describes the folder it needs.

## Releases

Every push to `main` and every pull request builds all packages (see the *CI* workflow; the
packages are attached to the run as artifacts). To publish a release, push a version tag:

```powershell
git tag v0.3.0
git push origin v0.3.0
```

The *Release* workflow stamps the version into all packages, builds them and creates a GitHub
release with the `.streamDeckPlugin` and both `.vsix` files attached. To set the version in the repository as
well, run `node scripts/set-version.mjs 0.3.0`.

## Support

VisualDeck is free and open source. If it saves you time, you can
[buy me a coffee](https://buymeacoffee.com/remosti) ☕

<a href="https://buymeacoffee.com/remosti"><img src="https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=%E2%98%95&slug=remosti&button_colour=FFDD00&font_colour=000000&font_family=Inter&outline_colour=000000&coffee_colour=ffffff" alt="Buy me a coffee" height="45"></a>

## License

[MIT](LICENSE). The Stream Deck plugin contains [koffi](https://koffi.dev) (MIT).

Not affiliated with Elgato or Microsoft. Stream Deck is a trademark of Corsair Memory, Inc.;
Visual Studio and Visual Studio Code are trademarks of Microsoft Corporation.
