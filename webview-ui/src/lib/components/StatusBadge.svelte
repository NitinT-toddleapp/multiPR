<script lang="ts">
  import type { LaneStatus } from "../types";

  interface Props {
    status: LaneStatus;
  }

  let { status }: Props = $props();

  const labels: Record<LaneStatus, string> = {
    idle: "Idle",
    "agent-running": "Running",
    "needs-attention": "Attention",
    "pr-ready": "PR Ready",
    error: "Error",
  };
</script>

<span class="badge {status.replace('-', '_')}">{labels[status]}</span>

<style>
  .badge {
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .idle { background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .agent_running { background: var(--vscode-progressBar-background); color: white; }
  .needs_attention { background: var(--vscode-editorWarning-foreground); color: black; }
  .pr_ready { background: var(--vscode-testing-iconPassed); color: white; }
  .error { background: var(--vscode-errorForeground); color: white; }
</style>
