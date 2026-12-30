# Security policy

## Supported versions

Only the [latest release](https://github.com/remostirnimann/VisualDeck/releases/latest) receives
security fixes.

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Report them privately through
[GitHub's private vulnerability reporting](https://github.com/remostirnimann/VisualDeck/security/advisories/new)
instead. You will get an answer within a week.

## Security model

- The Stream Deck plugin listens on **127.0.0.1 only** (port 39217); it is not reachable from the
  network.
- The extensions for Visual Studio and VS Code only accept a server that answers with the VisualDeck
  handshake, and they only run commands that the plugin sends. In a WSL or SSH window of VS Code these
  commands act on the remote side, as if they were run from the command palette. Any local process running
  as the same user could connect to the port, but such a process could already control the IDE directly.
- The VS Code settings `visualdeck.enabled` and `visualdeck.port` cannot be changed by a workspace.
- When a key brings a VS Code window to the front, the plugin passes on the Windows permission to do so
  (`AllowSetForegroundWindow`) for any process. It ends with the next user input. The plugin calls the
  Windows API through the native module [koffi](https://koffi.dev), which is part of the package.
