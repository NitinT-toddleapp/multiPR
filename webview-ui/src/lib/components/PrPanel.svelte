<script lang="ts">
  import { currentLane } from "../stores/lane-store";
  import { reviewResult, scanResult, prInfo } from "../stores/pr-store";
  import { postMessage } from "../vscode-api";

  let loading = $state<string | null>(null);

  async function run(action: string) {
    if (!$currentLane) {
      return;
    }
    loading = action;
    postMessage(action, $currentLane.id);
    // Loading state clears when result arrives via message handler
    setTimeout(() => { loading = null; }, 30000);
  }
</script>

<div class="pr-panel">
  <h3>PR & Review</h3>

  <div class="actions">
    <button onclick={() => run("generateCommit")} disabled={!!loading}>
      {loading === "generateCommit" ? "Generating..." : "Generate Commit Message"}
    </button>
    <button onclick={() => run("reviewPr")} disabled={!!loading}>
      {loading === "reviewPr" ? "Reviewing..." : "AI Code Review"}
    </button>
    <button onclick={() => run("scanVulnerabilities")} disabled={!!loading}>
      {loading === "scanVulnerabilities" ? "Scanning..." : "Vulnerability Scan"}
    </button>
    <button class="primary" onclick={() => run("createPr")} disabled={!!loading}>
      {loading === "createPr" ? "Creating PR..." : "Create Pull Request"}
    </button>
  </div>

  {#if $prInfo}
    <div class="pr-link">
      PR <strong>#{$prInfo.number}</strong> created:
      <a href={$prInfo.url} target="_blank">{$prInfo.title}</a>
    </div>
  {/if}

  {#if $reviewResult}
    <div class="review-section">
      <h4>
        Review:
        <span class={$reviewResult.approved ? "approved" : "changes-needed"}>
          {$reviewResult.approved ? "Approved" : "Changes Requested"}
        </span>
      </h4>
      <p class="summary">{$reviewResult.summary}</p>
      {#each $reviewResult.issues as issue}
        <div class="issue {issue.severity}">
          <div class="issue-header">
            <span class="severity-badge">{issue.severity}</span>
            <span class="category">{issue.category}</span>
            <span class="location">{issue.file}{issue.line ? `:${issue.line}` : ""}</span>
          </div>
          <p>{issue.message}</p>
        </div>
      {/each}
      {#if $reviewResult.issues.length === 0}
        <p class="clean">No issues found.</p>
      {/if}
    </div>
  {/if}

  {#if $scanResult}
    <div class="scan-section">
      <h4>Security Score: <strong class="score">{$scanResult.score}/100</strong></h4>
      {#each $scanResult.vulnerabilities as vuln}
        <div class="vuln {vuln.severity}">
          <div class="vuln-header">
            <span class="severity-badge">{vuln.severity}</span>
            <span class="type">{vuln.type}</span>
          </div>
          <div class="location">{vuln.file}{vuln.line ? `:${vuln.line}` : ""}</div>
          <p>{vuln.description}</p>
          <p class="fix"><strong>Fix:</strong> {vuln.recommendation}</p>
        </div>
      {/each}
      {#if $scanResult.vulnerabilities.length === 0}
        <p class="clean">No vulnerabilities found.</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .pr-panel { padding: 12px; }
  h3 { margin-bottom: 12px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
  button {
    padding: 6px 12px; border: 1px solid var(--vscode-button-border, transparent);
    border-radius: 4px;
    background: var(--vscode-button-secondaryBackground);
    color: var(--vscode-button-secondaryForeground);
    cursor: pointer; font-size: 12px;
  }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  .primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); font-weight: 600; }
  .pr-link {
    padding: 10px; background: var(--vscode-editorWidget-background);
    border-radius: 6px; margin-bottom: 16px;
  }
  .pr-link a { color: var(--vscode-textLink-foreground); }
  h4 { margin: 12px 0 8px; }
  .approved { color: var(--vscode-testing-iconPassed); }
  .changes-needed { color: var(--vscode-errorForeground); }
  .summary { opacity: 0.8; margin-bottom: 8px; }
  .issue, .vuln {
    padding: 10px; margin: 6px 0; border-radius: 4px;
    background: var(--vscode-editor-background);
    border-left: 3px solid var(--vscode-panel-border);
  }
  .critical, .high { border-left-color: var(--vscode-errorForeground); }
  .warning, .medium { border-left-color: var(--vscode-editorWarning-foreground); }
  .suggestion, .low { border-left-color: var(--vscode-editorInfo-foreground); }
  .issue-header, .vuln-header { display: flex; gap: 8px; align-items: center; margin-bottom: 4px; }
  .severity-badge {
    font-size: 10px; font-weight: 700; text-transform: uppercase;
    padding: 1px 6px; border-radius: 3px;
    background: var(--vscode-badge-background); color: var(--vscode-badge-foreground);
  }
  .category, .type { font-size: 12px; font-weight: 600; }
  .location { font-size: 11px; opacity: 0.7; font-family: var(--vscode-editor-font-family); }
  .fix { font-size: 12px; font-style: italic; margin-top: 4px; opacity: 0.8; }
  .clean { color: var(--vscode-testing-iconPassed); }
  .score { font-size: 18px; }
</style>
