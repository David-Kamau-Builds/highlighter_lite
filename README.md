# Highlighter Lite

> Lightweight, persistent code highlighting with notes for VS Code.

## Features

- 🎨 **12 semantic colors** — Critical, Important, Warning, Note, Reference, Review, Optimization, Security, Documentation, Question, Archive, Test
- 📝 **Notes on highlights** — attach a short note to any highlight for context
- 📂 **Sidebar overview** — see all highlights across your workspace, grouped by file
- ⌨️ **Keyboard shortcuts** — fast access to all core operations
- 💾 **Persistent storage** — highlights survive restarts, stored in `.vscode/highlights.json`
- 🔒 **Private by default** — `highlights.json` is auto-added to `.gitignore`

---

## Usage

1. Select code in any file
2. Press `Ctrl+Alt+H` (macOS: `Cmd+Alt+H`)
3. Choose a color from the quick-pick menu
4. Optionally add a note with `Ctrl+Alt+N`

---

## Commands

| Command | Shortcut | Description |
|---|---|---|
| Highlight Selection | `Ctrl+Alt+H` | Apply a highlight to the selection |
| Add/Edit Note | `Ctrl+Alt+N` | Add or edit a note on the highlight at cursor |
| Remove Highlight | `Ctrl+Alt+R` | Remove highlight under cursor |
| Next Highlight | `Ctrl+Alt+]` | Jump to next highlight |
| Previous Highlight | `Ctrl+Alt+[` | Jump to previous highlight |
| Toggle Visibility | *(sidebar button)* | Show/hide all highlights |
| Clear All Highlights | *(sidebar button)* | Remove all highlights (with confirmation) |

All commands are also available in:
- The **right-click context menu** (editor)
- The **Command Palette** (`Ctrl+Shift+P` → `Highlighter: ...`)

---

## Color Palette

| Emoji | Label | Color |
|---|---|---|
| 🔴 | Critical | `#FF4444` |
| 🟠 | Important | `#FF8C42` |
| 🟡 | Warning | `#FFD966` |
| 🟢 | Note | `#2ECC71` |
| 🔵 | Reference | `#3498DB` |
| 🟣 | Review | `#9B59B6` |
| 🩵 | Optimization | `#1ABC9C` |
| 🟥 | Security | `#C0392B` |
| 🔷 | Documentation | `#5DADE2` |
| 🔮 | Question | `#BB8FCE` |
| ⬜ | Archive | `#95A5A6` |
| 🟩 | Test | `#27AE60` |

---

## Configuration

| Setting | Default | Description |
|---|---|---|
| `highlighter.opacity` | `0.2` | Background opacity (0.05–1.0) |
| `highlighter.showGutter` | `false` | Show colored dots in gutter |
| `highlighter.maxHighlights` | `1000` | Max highlights per workspace |

---

## Storage

Highlights are saved to `.vscode/highlights.json` in your workspace. This file is automatically added to `.gitignore` so it stays personal.

Structure:
```json
{
  "version": 1,
  "highlights": [
    {
      "id": "uuid",
      "fileUri": "file:///path/to/file.ts",
      "startLine": 10,
      "startChar": 0,
      "endLine": 10,
      "endChar": 42,
      "colorId": "reference",
      "note": "Look into this later",
      "createdAt": 1708000000000
    }
  ]
}
```

---

## License

MIT
