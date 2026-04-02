import * as vscode from "vscode";

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel("Claude Multi-PR");
  outputChannel.appendLine("Claude Multi-PR extension activating...");
  outputChannel.appendLine("Claude Multi-PR extension activated.");
}

export function deactivate(): void {}
