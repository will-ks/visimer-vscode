import * as vscode from 'vscode'
import { BOILERPLATE_BY_ID } from './boilerplates'

type WebviewMessage =
  | { type: 'ready' }
  | { type: 'change'; text?: unknown }
  | { type: 'new'; typeId?: unknown }

export class VisimerEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = 'visimer.editor'

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.window.registerCustomEditorProvider(
      VisimerEditorProvider.viewType,
      new VisimerEditorProvider(context),
      { supportsMultipleEditorsPerDocument: false },
    )
  }

  constructor(private readonly context: vscode.ExtensionContext) {}

  public resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken,
  ): void {
    const webview = webviewPanel.webview
    webview.options = { enableScripts: true }
    webview.html = this.getHtml(webview)

    // Echo guard: the document text as of our last apply or push. Any change
    // event that still matches it is our own edit coming back — ignore it.
    let lastKnown = document.getText()

    const pushIfExternal = () => {
      const text = document.getText()
      if (text === lastKnown) return
      lastKnown = text
      void webview.postMessage({ type: 'update', text })
    }

    const docListener = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString()) pushIfExternal()
    })

    const isDark = (t: vscode.ColorTheme) =>
      t.kind === vscode.ColorThemeKind.Dark || t.kind === vscode.ColorThemeKind.HighContrast

    const themeListener = vscode.window.onDidChangeActiveColorTheme((t) => {
      void webview.postMessage({ type: 'theme', dark: isDark(t) })
    })
    webviewPanel.onDidDispose(() => {
      docListener.dispose()
      themeListener.dispose()
    })

    const applyFromWebview = (text: string) => {
      const edit = new vscode.WorkspaceEdit()
      const end = document.positionAt(document.getText().length)
      edit.replace(document.uri, new vscode.Range(new vscode.Position(0, 0), end), text)
      lastKnown = text
      return vscode.workspace.applyEdit(edit)
    }

    webview.onDidReceiveMessage(async (msg: WebviewMessage) => {
      switch (msg.type) {
        case 'ready':
          void webview.postMessage({ type: 'init', text: document.getText(), dark: isDark(vscode.window.activeColorTheme) })
          break
        case 'change':
          if (typeof msg.text === 'string') void applyFromWebview(msg.text)
          break
        case 'new': {
          const b = BOILERPLATE_BY_ID.get(typeof msg.typeId === 'string' ? msg.typeId : '')
          if (!b) break
          const choice = await vscode.window.showWarningMessage(
            `Replace current diagram with a ${b.name} boilerplate?\n\nCurrent contents will be lost (undo via Ctrl+Z).`,
            { modal: true },
            'Replace',
          )
          if (choice === 'Replace') {
            const applied = await applyFromWebview(b.code)
            // echo guard suppresses the doc-change event (the webview didn't send
            // this text), so push the update to the canvas explicitly
            if (applied) void webview.postMessage({ type: 'update', text: b.code })
          }
          break
        }
      }
    })
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = getNonce()
    const script = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'main.js'))
    const styles = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'main.css'))
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; script-src ${webview.cspSource} 'nonce-${nonce}'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} data: blob:; font-src ${webview.cspSource};">
  <link rel="stylesheet" href="${styles}">
  <title>Visimer</title>
</head>
<body>
  <div id="toolbar"></div>
  <div id="main">
    <div id="canvas"></div>
    <div id="codepanel">
      <div class="panel-title">Mermaid source <span id="typebadge"></span></div>
      <div id="codepane"></div>
    </div>
  </div>
  <script nonce="${nonce}" src="${script}"></script>
</body>
</html>`
  }
}

function getNonce(): string {
  let text = ''
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  for (let i = 0; i < 32; i++) text += possible.charAt(Math.floor(Math.random() * possible.length))
  return text
}
