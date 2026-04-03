import * as vscode from "vscode";
import type { Lane } from "../../lanes/types";
import type { AgentMessage } from "../../agents/types";
import type { ExtensionMessage } from "./message-handler";

export function postToWebview(panel: vscode.WebviewPanel, message: ExtensionMessage): void {
  panel.webview.postMessage(message);
}

export function sendStateUpdate(
  panel: vscode.WebviewPanel,
  lane: Lane,
  messages: AgentMessage[]
): void {
  postToWebview(panel, {
    type: "stateUpdate",
    payload: { lane, messages },
  });
}
