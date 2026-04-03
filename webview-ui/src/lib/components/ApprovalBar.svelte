<script lang="ts">
  import type { ApprovalRequest } from "../types";
  import { postMessage } from "../vscode-api";

  interface Props {
    request: ApprovalRequest;
  }

  let { request }: Props = $props();
</script>

<div class="approval-bar">
  <div class="header">
    <span class="icon">⚠</span>
    <strong>Agent wants to: <code>{request.action}</code></strong>
  </div>
  <pre class="details">{request.description}</pre>
  <div class="buttons">
    <button class="approve" onclick={() => postMessage("approveAction", request.laneId)}>
      Approve
    </button>
    <button class="reject" onclick={() => postMessage("rejectAction", request.laneId)}>
      Reject
    </button>
  </div>
</div>

<style>
  .approval-bar {
    background: var(--vscode-editorWidget-background);
    border: 1px solid var(--vscode-editorWarning-foreground);
    border-radius: 6px;
    padding: 12px;
    margin: 8px 0;
  }
  .header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .icon { font-size: 16px; }
  code { background: var(--vscode-textCodeBlock-background); padding: 1px 4px; border-radius: 3px; }
  .details {
    font-size: 12px;
    max-height: 150px;
    overflow: auto;
    margin: 8px 0;
    background: var(--vscode-textCodeBlock-background);
    padding: 8px;
    border-radius: 4px;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .buttons { display: flex; gap: 8px; }
  button {
    padding: 5px 16px;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-weight: 600;
    font-size: 13px;
  }
  .approve { background: var(--vscode-testing-iconPassed); color: white; }
  .reject { background: var(--vscode-errorForeground); color: white; }
</style>
