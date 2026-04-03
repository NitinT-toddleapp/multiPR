import * as vscode from "vscode";

let channel: vscode.OutputChannel | undefined;

export function initLogger(outputChannel: vscode.OutputChannel): void {
  channel = outputChannel;
}

export function log(message: string): void {
  const timestamp = new Date().toISOString();
  channel?.appendLine(`[${timestamp}] ${message}`);
}

export function logError(message: string, error?: unknown): void {
  const errMsg = error instanceof Error ? error.message : String(error ?? "");
  log(`ERROR: ${message}${errMsg ? ` - ${errMsg}` : ""}`);
}
