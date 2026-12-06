import mermaid from 'mermaid'
import {
  MermaidWysiwygEditor,
  PARTICIPANT_TYPES,
  type ShapeId,
  type ParticipantType,
} from '@visimer/core'
import { MermaidCanvasView, type Tool } from '@visimer/dom'
import { MermaidCodeMirror } from '@visimer/codemirror'
import { EditorView } from '@codemirror/view'
import { BOILERPLATES } from '../boilerplates'

interface VsCodeApi {
  postMessage(msg: unknown): void
}
declare function acquireVsCodeApi(): VsCodeApi

const vscode = acquireVsCodeApi()
const post = (msg: unknown) => vscode.postMessage(msg)

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T

let editor: MermaidWysiwygEditor | null = null
let view: MermaidCanvasView | null = null
let codePane: MermaidCodeMirror | null = null
let offChange: (() => void) | null = null
let lastTypeId: string | undefined

const SHAPES: Array<{ id: ShapeId; label: string }> = [
  { id: 'rect', label: 'Rectangle' },
  { id: 'round', label: 'Rounded' },
  { id: 'stadium', label: 'Stadium' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'circle', label: 'Circle' },
  { id: 'cylinder', label: 'Cylinder' },
  { id: 'subroutine', label: 'Subroutine' },
]

// one boilerplate list is shared with the extension host (see src/boilerplates.ts)

// ---------- toolbar ----------

function setTool(tool: Tool) {
  view?.setTool(tool)
  updateToolButtons()
}

function updateToolButtons() {
  if (!editor || !view) return
  const toolbar = $('#toolbar')
  toolbar.querySelectorAll<HTMLButtonElement>('button.tool').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === view!.currentTool)
  })
  const undoBtn = toolbar.querySelector<HTMLButtonElement>('#btn-undo')
  const redoBtn = toolbar.querySelector<HTMLButtonElement>('#btn-redo')
  if (undoBtn) undoBtn.disabled = !editor.canUndo
  if (redoBtn) redoBtn.disabled = !editor.canRedo
}

function buildToolbar() {
  if (!editor || !view) return
  const toolbar = $('#toolbar')
  toolbar.innerHTML = ''
  const ed = editor
  const vw = view
  const editable = ed.result.typeInfo?.capability === 'edit'
  toolbar.classList.toggle('disabled', !editable)

  const badge = $('#typebadge')
  if (badge) badge.textContent = ed.result.typeInfo?.id ?? '?'

  const btn = (label: string, title: string, onClick: () => void, cls = '') => {
    const b = document.createElement('button')
    b.textContent = label
    b.title = title
    b.className = cls
    b.addEventListener('click', onClick)
    toolbar.appendChild(b)
    return b
  }

  const newSel = document.createElement('select')
  newSel.className = 'new'
  newSel.title = 'Replace contents with a boilerplate diagram'
  newSel.innerHTML =
    `<option value="">+ New…</option>` +
    BOILERPLATES.map((b) => `<option value="${b.id}">${b.name}</option>`).join('')
  newSel.addEventListener('change', () => {
    const typeId = newSel.value
    newSel.value = ''
    if (typeId) post({ type: 'new', typeId })
  })
  toolbar.appendChild(newSel)

  const selectBtn = btn('Select', 'Select tool (click entities, Shift-click for multi)', () => setTool('select'), 'tool')
  selectBtn.dataset.tool = 'select'
  const connectBtn = btn(
    'Connect',
    'Connect tool: drag between nodes/participants (or Alt-drag anytime)',
    () => setTool('connect'),
    'tool',
  )
  connectBtn.dataset.tool = 'connect'

  const typeId = ed.result.typeInfo?.id
  const directionSel = (ops: { get: () => string | undefined; set: (d: string) => void; opts: string[] }) => {
    const sel = document.createElement('select')
    sel.title = 'Layout direction'
    sel.innerHTML = optsHtml(ops.opts)
    const cur = ops.get()
    if (cur) sel.value = cur
    sel.addEventListener('change', () => ops.set(sel.value))
    toolbar.appendChild(sel)
  }
  const optsHtml = (opts: string[]) => opts.map((d) => `<option value="${d}">${d}</option>`).join('')

  if (ed.result.lineItems) {
    btn('+ Item', 'Add an item line', () => {
      const created = ed.dispatch({ type: 'li.addItem' })?.created?.[0]
      if (created) setTimeout(() => vw.editEntityLabel(created), 350)
    })
  } else if (typeId === 'gantt') {
    btn('+ Task', 'Add a task to the last section', () => {
      const created = ed.dispatch({ type: 'gantt.addTask' })?.created?.[0]
      if (created) setTimeout(() => vw.editEntityLabel(created), 350)
    })
  } else if (typeId === 'pie') {
    btn('+ Slice', 'Add a slice', () => {
      const created = ed.dispatch({ type: 'pie.addSlice' })?.created?.[0]
      if (created) setTimeout(() => vw.editEntityLabel(created), 350)
    })
  } else if (typeId === 'er') {
    btn('+ Entity', 'Add an entity', () => {
      const created = ed.dispatch({ type: 'er.addEntity' })?.created?.[0]
      if (created) setTimeout(() => vw.editEntityLabel(created), 350)
    })
  } else if (typeId === 'class') {
    btn('+ Class', 'Add a class', () => {
      const created = ed.dispatch({ type: 'cl.addClass' })?.created?.[0]
      if (created) setTimeout(() => vw.editEntityLabel(created), 350)
    })
    directionSel({
      get: () => {
        const d = ed.result.classGraph?.direction?.value
        return d ? (d === 'TD' ? 'TB' : d) : undefined
      },
      set: (d) => ed.dispatch({ type: 'cl.setDirection', direction: d }),
      opts: ['TB', 'LR', 'BT', 'RL'],
    })
  } else if (typeId === 'state') {
    btn('+ State', 'Add a state', () => {
      const created = ed.dispatch({ type: 'st.addState', label: 'New state' })?.created?.[0]
      if (created) setTimeout(() => vw.editEntityLabel(created), 350)
    })
    directionSel({
      get: () => {
        const d = ed.result.state?.direction?.value
        return d ? (d === 'TD' ? 'TB' : d) : undefined
      },
      set: (d) => ed.dispatch({ type: 'st.setDirection', direction: d }),
      opts: ['TB', 'LR', 'BT', 'RL'],
    })
  } else if (typeId === 'sequence') {
    const addSel = document.createElement('select')
    addSel.title = 'Add a participant'
    addSel.innerHTML = `<option value="">+ Participant…</option>` + PARTICIPANT_TYPES.map((t) => `<option value="${t}">${t}</option>`).join('')
    addSel.addEventListener('change', () => {
      if (addSel.value) ed.dispatch({ type: 'seq.addParticipant', ptype: addSel.value as ParticipantType })
      addSel.value = ''
    })
    toolbar.appendChild(addSel)

    const autoBtn = btn('# Autonumber', 'Toggle mermaid autonumber', () =>
      ed.dispatch({ type: 'seq.toggleAutonumber' }),
    )
    autoBtn.classList.toggle('active', ed.result.sequence?.autonumber.enabled ?? false)
  } else {
    const addSel = document.createElement('select')
    addSel.title = 'Add a node'
    addSel.innerHTML = `<option value="">+ Add node…</option>` + SHAPES.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')
    addSel.addEventListener('change', () => {
      if (addSel.value) vw.addNode(addSel.value as ShapeId)
      addSel.value = ''
    })
    toolbar.appendChild(addSel)

    directionSel({
      get: () => {
        const d = ed.result.flowchart?.direction
        return d ? (d === 'TB' ? 'TD' : d) : undefined
      },
      set: (d) => ed.dispatch({ type: 'setDirection', direction: d }),
      opts: ['TD', 'LR', 'BT', 'RL'],
    })
  }

  btn('Delete', 'Delete selection (Del)', () => ed.deleteEntities(ed.selection))
  btn('Undo', 'Undo (Ctrl+Z)', () => ed.undo()).id = 'btn-undo'
  btn('Redo', 'Redo (Ctrl+Shift+Z)', () => ed.redo()).id = 'btn-redo'

  updateToolButtons()
}

// ---------- code pane theme (follows VSCode colors via CSS vars) ----------

function codeTheme() {
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: 'var(--mw-editor-bg)',
        color: 'var(--mw-editor-fg)',
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: 'var(--vscode-editor-font-family, monospace)',
        fontSize: 'var(--vscode-editor-font-size, 13px)',
      },
      '.cm-content': { caretColor: 'var(--mw-editor-fg)' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--mw-editor-fg)' },
      '.cm-gutters': {
        backgroundColor: 'var(--mw-editor-bg)',
        color: 'var(--mw-chrome-dim)',
        border: 'none',
      },
      '.cm-activeLine': { backgroundColor: 'var(--mw-line-highlight)' },
      '.cm-activeLineGutter': { backgroundColor: 'var(--mw-line-highlight)' },
      '&.cm-focused': { outline: 'none' },
      '.cm-selectionBackground': { backgroundColor: 'var(--mw-selection) !important' },
      '&.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--mw-selection) !important' },
    },
    { dark: document.body.classList.contains('vscode-dark') },
  )
}

// ---------- lifecycle ----------

function destroyAll() {
  offChange?.()
  offChange = null
  codePane?.destroy()
  codePane = null
  view?.destroy()
  view = null
  editor = null
}

// visimer dark/light chrome — driven by a body class set from the extension
// host, so it never depends on --vscode-* variable update semantics.
// Mermaid's default theme is built for light backgrounds (dark strokes), so
// the diagram theme pairs with the mode too; explicit %%{init:...}%%
// directives in the source still win (mermaid directives override config).
function applyTheme(dark: boolean) {
  document.body.classList.toggle('vscode-dark', dark)
  document.body.classList.toggle('vscode-light', !dark)
  view?.setMermaidConfig({ theme: dark ? 'dark' : 'default' })
}

function init(text: string, dark: boolean) {
  destroyAll()
  applyTheme(dark)

  // No mermaid theme override: diagrams render in mermaid's default theme;
  // VSCode light/dark only affects editor chrome via CSS variables.
  editor = new MermaidWysiwygEditor({ code: text })
  view = new MermaidCanvasView({
    editor,
    container: $('#canvas'),
    mermaid,
    mermaidConfig: { securityLevel: 'loose', theme: dark ? 'dark' : 'default' },
    panZoom: true,
  })
  codePane = new MermaidCodeMirror($('#codepane'), editor, [codeTheme()])
  lastTypeId = editor.result.typeInfo?.id

  offChange =
    editor.on('change', ({ code, origin }) => {
      updateToolButtons()
      const typeId = editor?.result.typeInfo?.id
      if (typeId !== lastTypeId) {
        lastTypeId = typeId
        buildToolbar() // pasted/externally-set diagram of a different type
      }
      if (origin === 'external') return // echoed our own doc write — don't loop
      post({ type: 'change', text: code })
    }) ?? null
  editor.on('selectionChange', () => updateToolButtons())

  buildToolbar()
}

window.addEventListener('message', (e: MessageEvent) => {
  const msg = e.data as { type?: string; text?: unknown; dark?: unknown }
  if (msg?.type === 'init' && typeof msg.text === 'string') init(msg.text, msg.dark === true)
  else if (msg?.type === 'update' && typeof msg.text === 'string') editor?.setCode(msg.text, 'external')
  else if (msg?.type === 'theme') applyTheme(msg.dark === true)
})

post({ type: 'ready' })
