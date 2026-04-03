<script lang="ts">
  import { currentLane } from "../stores/lane-store";
</script>

<div class="file-changes">
  <h3>Working Directory</h3>
  {#if $currentLane}
    <div class="info">
      <div class="row">
        <span class="label">Branch</span>
        <code>{$currentLane.branchName}</code>
      </div>
      <div class="row">
        <span class="label">Path</span>
        <code class="path">{$currentLane.worktreePath}</code>
      </div>
      {#if $currentLane.description}
        <div class="row">
          <span class="label">Goal</span>
          <span>{$currentLane.description}</span>
        </div>
      {/if}
    </div>
    <p class="hint">Changes made by the agent are isolated to this worktree. Use the PR tab to review and ship when ready.</p>
  {/if}
</div>

<style>
  .file-changes { padding: 12px; }
  h3 { margin-bottom: 12px; }
  .info { background: var(--vscode-editorWidget-background); border-radius: 6px; padding: 12px; margin-bottom: 12px; }
  .row { display: flex; gap: 12px; margin: 6px 0; align-items: flex-start; }
  .label { font-size: 11px; font-weight: 700; text-transform: uppercase; opacity: 0.6; width: 60px; flex-shrink: 0; padding-top: 2px; }
  code { font-family: var(--vscode-editor-font-family); font-size: 12px; }
  .path { word-break: break-all; }
  .hint { font-size: 12px; opacity: 0.6; font-style: italic; }
</style>
