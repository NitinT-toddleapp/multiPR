<script lang="ts">
  import type { ApprovalRequest } from "../types";
  import { postMessage } from "../vscode-api";

  interface Props {
    request: ApprovalRequest;
  }

  let { request }: Props = $props();

  const ACTION_LABELS: Record<string, string> = {
    write_file: "Write file",
    read_file: "Read file",
    run_command: "Run command",
    search_files: "Search files",
    list_files: "List files",
  };

  function humanReadable(action: string, description: string): string {
    try {
      const parsed = JSON.parse(description);
      if (action === "write_file" && parsed.path) return `Writing ${parsed.path}`;
      if (action === "read_file" && parsed.path) return `Reading ${parsed.path}`;
      if (action === "run_command" && parsed.command) return `$ ${parsed.command}`;
      if (action === "search_files" && parsed.pattern) return `Searching for "${parsed.pattern}"${parsed.glob ? ` in ${parsed.glob}` : ""}`;
      if (action === "list_files" && parsed.path) return `Listing ${parsed.path}`;
    } catch { /* not JSON — show as-is */ }
    return description;
  }

  const label = $derived(ACTION_LABELS[request.action] ?? request.action);
  const summary = $derived(humanReadable(request.action, request.description));
  const isDestructive = $derived(request.action === "run_command" || request.action === "write_file");
</script>

<div class="approval-bar" class:destructive={isDestructive}>
  <div class="header">
    <span class="icon">{isDestructive ? "⚠" : "ℹ"}</span>
    <strong>Agent wants to: <code>{label}</code></strong>
  </div>
  <div class="summary">{summary}</div>
  <details>
    <summary class="raw-toggle">Show raw details</summary>
    <pre class="details">{request.description}</pre>
  </details>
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
    border: 1px solid var(--vscode-editorInfo-foreground);
    border-radius: 6px;
    padding: 12px;
    margin: 8px 0;
  }
  .approval-bar.destructive { border-color: var(--vscode-editorWarning-foreground); }
  .header { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
  .icon { font-size: 16px; }
  code { background: var(--vscode-textCodeBlock-background); padding: 1px 4px; border-radius: 3px; }
  .summary { font-size: 13px; font-family: var(--vscode-editor-font-family, monospace); padding: 6px 8px; background: var(--vscode-textCodeBlock-background); border-radius: 4px; margin-bottom: 6px; }
  .raw-toggle { font-size: 11px; opacity: 0.6; cursor: pointer; margin-bottom: 4px; }
  .details {
    font-size: 12px;
    max-height: 120px;
    overflow: auto;
    margin: 4px 0 8px;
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
