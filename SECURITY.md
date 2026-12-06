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
- The Visual Studio extension only accepts a server that answers with the VisualDeck handshake, and
  it only runs Visual Studio commands that the plugin sends. Any local process running as the same
  user could connect to the port, but such a process could already control Visual Studio directly.
