<script lang="ts">
  import { currentLane } from "../stores/lane-store";
  import StatusBadge from "./StatusBadge.svelte";
  import AgentChat from "./AgentChat.svelte";
  import PrPanel from "./PrPanel.svelte";
  import FileChanges from "./FileChanges.svelte";

  let activeTab = $state<"chat" | "pr" | "files">("chat");
</script>

{#if $currentLane}
  <div class="dashboard">
    <header>
      <div class="title-row">
        <h2>{$currentLane.branchName}</h2>
        <StatusBadge status={$currentLane.status} />
      </div>
      {#if $currentLane.description}
        <p class="description">{$currentLane.description}</p>
      {/if}
    </header>

    <nav>
      <button class:active={activeTab === "chat"} onclick={() => activeTab = "chat"}>
        Agent Chat
      </button>
      <button class:active={activeTab === "pr"} onclick={() => activeTab = "pr"}>
        PR & Review
      </button>
      <button class:active={activeTab === "files"} onclick={() => activeTab = "files"}>
        Info
      </button>
    </nav>

    <div class="content">
      {#if activeTab === "chat"}
        <AgentChat />
      {:else if activeTab === "pr"}
        <PrPanel />
      {:else}
        <FileChanges />
      {/if}
    </div>
  </div>
{:else}
  <div class="empty">
    <div class="empty-icon">⑂</div>
    <h2>No lane selected</h2>
    <p>Click the <strong>+</strong> button in the sidebar to create a new branch lane.</p>
  </div>
{/if}

<style>
  .dashboard { display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
  header {
    padding: 12px 16px;
    border-bottom: 1px solid var(--vscode-panel-border);
    flex-shrink: 0;
  }
  .title-row { display: flex; align-items: center; gap: 10px; }
  h2 { margin: 0; font-size: 15px; font-weight: 600; }
  .description { margin: 4px 0 0; font-size: 12px; opacity: 0.7; }
  nav {
    display: flex;
    border-bottom: 1px solid var(--vscode-panel-border);
    flex-shrink: 0;
  }
  nav button {
    padding: 8px 16px; border: none; background: none;
    color: var(--vscode-tab-inactiveForeground);
    cursor: pointer; font-size: 13px;
    border-bottom: 2px solid transparent;
    transition: color 0.1s;
  }
  nav button:hover { color: var(--vscode-foreground); }
  nav button.active {
    color: var(--vscode-tab-activeForeground);
    border-bottom-color: var(--vscode-focusBorder);
  }
  .content { flex: 1; overflow: auto; min-height: 0; }
  .empty {
    display: flex; flex-direction: column; align-items: center;
    justify-content: center; height: 100vh; opacity: 0.6; gap: 8px;
    text-align: center; padding: 24px;
  }
  .empty-icon { font-size: 48px; }
  .empty h2 { margin: 0; }
  .empty p { font-size: 13px; }
</style>
