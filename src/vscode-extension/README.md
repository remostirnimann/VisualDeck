# VisualDeck for VS Code

Control VS Code from an **Elgato Stream Deck**: run, step, stop, build, format, comment and more, with the live
debug state, an instance switcher and the current variables on the keys. There is no keyboard emulation.

This extension needs the **VisualDeck plugin** for the Stream Deck software. Get it from the
[latest release](https://github.com/remostirnimann/VisualDeck/releases/latest); the
[project page](https://github.com/remostirnimann/VisualDeck#readme) has the documentation.

- **Build** runs the default build task of the folder.
- **Debugging** does not depend on the language; it is tested with Node.js.
- **WSL and SSH** windows work, too. The extension runs on your own computer; nothing has to be installed on the
  other side.
- *Rebuild* and *Hot Reload* have no general equivalent in VS Code, so these keys are dimmed.
- Settings: `visualdeck.enabled` and `visualdeck.port`.

The extension only connects to the plugin on your own computer (`127.0.0.1`). It sends no telemetry.
