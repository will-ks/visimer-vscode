# Visimer for VSCode

Edit Mermaid diagrams visually in VSCode. Open a `.mmd` or `.mermaid` file and get the
[Visimer](https://github.com/inkeep/visimer) WYSIWYG canvas next to the Mermaid source —
edits on the canvas rewrite the source, edits in the source update the canvas, with one
undo stack across both.

Note: This is fully vibe coded.

## Features

- **Visual editing**: select, edit labels in place, drag to connect, drag to reorder,
  shape/type/color popovers, add/delete nodes — 22 Mermaid diagram types
- **Side-by-side**: rendered canvas + Mermaid source pane (`@visimer/codemirror` with
  syntax highlighting and entity highlights), one unified undo stack (⌘Z anywhere)
- **Live light/dark**: VSCode theme switches flip the editor chrome automatically; the
  Mermaid diagram theme itself is untouched
- **Native file behavior**: edits land in the document as normal VSCode edits — dirty
  state, Ctrl+S, and file watchers work as usual; broken syntax mid-keystroke never
  blanks the canvas
- Pan/zoom on the canvas (drag to pan, ctrl/⌘+wheel to zoom, corner zoom controls)

## Install

Download the latest `.vsix` from [Releases](https://github.com/will-ks/visimer-vscode/releases), then:

```bash
code --install-extension visimer-vscode-<version>.vsix
```

or in VSCode: Extensions panel → `···` → **Install from VSIX…**.

New releases are built automatically: bump the version in `package.json`, commit, then
`git tag v<version> && git push --tags` — CI attaches the packaged vsix to the release.

## Install / run (development)

```bash
npm install
npm run compile      # build dist/extension.js + media/main.js
```

Then **F5** in VSCode ("Run Visimer Extension") to launch an Extension Development Host.

## Use

- Open any `.mmd` / `.mermaid` file — Visimer opens by default
- Right-click the file tab → **Reopen With → Text Editor** for plain text
- Or run **Visimer: Open Visual Editor** from the command palette on an open file
- Toolbar: `+ New…` first (boilerplate for each diagram type, with a confirm dialog before replacing), Select / Connect tools, per-diagram-type add buttons, Delete, Undo, Redo

## Package a VSIX

```bash
npm run package      # vsce package --no-dependencies (bundles via esbuild first)
```

## How it works

A text custom editor (`CustomTextEditorProvider`) hosts a webview bundling
`@visimer/core`, `@visimer/dom`, `@visimer/codemirror`, and `mermaid@^11` into a single
offline-capable IIFE (esbuild inlines mermaid's dynamic diagram imports). The extension
host mirrors the document and the webview:

- webview changes → one full-range `WorkspaceEdit` (one undo step per gesture)
- external document changes → `editor.setCode(text, 'external')`
- echo guards on both sides prevent feedback loops

## Notes & limitations

- Mermaid is pinned to `^11` — the version range visimer supports (npm's v12 not yet)
- Diagram theme is mermaid's `default`; not switched on VSCode theme change (by design)
- No settings UI or marketplace icon yet
