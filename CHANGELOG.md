# Changelog

## Unreleased

- Long press on the Status key or the instances dial shows all instances on the visible VisualDeck
  keys; press one to bring it to the front.
- Long press on the debug location key or the debug dial shows location and variables the same way.

## 0.3.2

- The plugin now exits when the connection to Stream Deck is lost. Before, it could keep running and
  block the port, so that a newly started plugin could not reach Visual Studio.

## 0.3.1

- Instance switcher: the title is now the working folder instead of the solution, so several clones
  or worktrees of one repository can be told apart. Branch names use two lines.
- Gitflow prefixes (`feature/`, `bugfix/`, `hotfix/`, `release/`, `support/`) are shown as a colour
  instead of text.

## 0.3.0

- Stream Deck SDK 3 (`@elgato/streamdeck` 3.x); the plugin now runs on Node.js 24.
- **Requires Stream Deck 7.1 or later** (was 6.5).

## 0.2.0

- Instance switcher: keys and a Stream Deck+ dial that list every connected Visual Studio with
  solution, repository, branch and debug state; pressing one brings it to the front.
- Debug overview: location, exception and variables (current line first) on keys and a dial.
- An instance that stops at a breakpoint or exception becomes the command target.
- Supports Visual Studio Community, Professional and Enterprise.

## 0.1.0

- First version: debugging, build and editor keys, dial presets, status key, any VS command.
