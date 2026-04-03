export type WebviewMessageType =
  | "sendMessage"
  | "approveAction"
  | "rejectAction"
  | "createPr"
  | "reviewPr"
  | "scanVulnerabilities"
  | "generateCommit"
  | "stopAgent"
  | "requestState";

export interface WebviewMessage {
  type: WebviewMessageType;
  laneId: string;
  payload?: unknown;
}

export type ExtensionMessageType =
  | "agentMessage"
  | "stateUpdate"
  | "approvalRequest"
  | "prCreated"
  | "reviewResult"
  | "scanResult"
  | "error";

export interface ExtensionMessage {
  type: ExtensionMessageType;
  payload: unknown;
}
