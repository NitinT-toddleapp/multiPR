import * as vscode from "vscode";

export function createSession(
  token: string,
  account: { id: string; label: string }
): vscode.AuthenticationSession {
  return {
    id: crypto.randomUUID(),
    accessToken: token,
    account,
    scopes: ["claude-api"],
  };
}
