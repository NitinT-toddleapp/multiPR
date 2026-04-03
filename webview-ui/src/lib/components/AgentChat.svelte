<script lang="ts">
  import { messages, pendingApproval, isAgentRunning } from "../stores/agent-store";
  import { currentLane } from "../stores/lane-store";
  import ApprovalBar from "./ApprovalBar.svelte";
  import { postMessage } from "../vscode-api";
  import { tick } from "svelte";

  let userInput = $state("");
  let messagesEl: HTMLDivElement | undefined = $state();

  $effect(() => {
    if ($messages.length > 0) {
      tick().then(() => {
        messagesEl?.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" });
      });
    }
  });

  function send() {
    if (!userInput.trim() || !$currentLane || $isAgentRunning) {
      return;
    }
    postMessage("sendMessage", $currentLane.id, userInput.trim());
    userInput = "";
  }

  function stop() {
    if ($currentLane) {
      postMessage("stopAgent", $currentLane.id);
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }
</script>

<div class="chat">
  <div class="messages" bind:this={messagesEl}>
    {#each $messages as msg (msg.id ?? msg.timestamp)}
      <div class="message {msg.role}">
        <div class="role-label">{msg.role}</div>
        <div class="content">{msg.content}</div>
      </div>
    {/each}

    {#if $pendingApproval}
      <ApprovalBar request={$pendingApproval} />
    {/if}

    {#if $isAgentRunning && !$pendingApproval}
      <div class="thinking">
        <span class="dot"></span>
        <span class="dot"></span>
        <span class="dot"></span>
      </div>
    {/if}
  </div>

  <div class="input-area">
    <textarea
      bind:value={userInput}
      onkeydown={handleKeydown}
      placeholder="Tell the agent what to build..."
      rows={3}
      disabled={$isAgentRunning && !$pendingApproval}
    ></textarea>
    <div class="actions">
      <button class="send" onclick={send} disabled={$isAgentRunning || !userInput.trim()}>
        Send
      </button>
      {#if $isAgentRunning}
        <button class="stop" onclick={stop}>Stop</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .chat { display: flex; flex-direction: column; height: 100%; min-height: 0; }
  .messages { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
  .message { padding: 10px 12px; border-radius: 6px; }
  .user { background: var(--vscode-input-background); border-left: 3px solid var(--vscode-focusBorder); }
  .assistant { background: var(--vscode-editor-background); }
  .system { background: var(--vscode-editorWidget-background); font-style: italic; opacity: 0.8; }
  .role-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.6; margin-bottom: 4px; }
  .content { white-space: pre-wrap; word-break: break-word; line-height: 1.5; }
  .thinking { display: flex; gap: 4px; padding: 8px; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--vscode-foreground); opacity: 0.4; animation: pulse 1.2s ease-in-out infinite; }
  .dot:nth-child(2) { animation-delay: 0.2s; }
  .dot:nth-child(3) { animation-delay: 0.4s; }
  @keyframes pulse { 0%, 80%, 100% { opacity: 0.4; } 40% { opacity: 1; } }
  .input-area { border-top: 1px solid var(--vscode-panel-border); padding: 10px; flex-shrink: 0; }
  textarea {
    width: 100%; resize: none; box-sizing: border-box;
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    border: 1px solid var(--vscode-input-border, transparent);
    border-radius: 4px; padding: 8px;
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    outline: none;
  }
  textarea:focus { border-color: var(--vscode-focusBorder); }
  .actions { display: flex; gap: 8px; margin-top: 8px; justify-content: flex-end; }
  button {
    padding: 5px 16px; border: none; border-radius: 4px;
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
    cursor: pointer; font-weight: 600; font-size: 13px;
  }
  button:disabled { opacity: 0.4; cursor: not-allowed; }
  .stop { background: var(--vscode-errorForeground); }
</style>
