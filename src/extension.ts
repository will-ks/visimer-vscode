import * as vscode from 'vscode'
import { VisimerEditorProvider } from './textEditor'

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(VisimerEditorProvider.register(context))
  context.subscriptions.push(
    vscode.commands.registerCommand('visimer.openEditor', async () => {
      const active = vscode.window.activeTextEditor
      if (!active) {
        void vscode.window.showErrorMessage('Visimer: open a .mmd or .mermaid file first.')
        return
      }
      await vscode.commands.executeCommand('vscode.openWith', active.document.uri, VisimerEditorProvider.viewType)
    }),
  )
}

export function deactivate(): void {}
