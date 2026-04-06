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
    {#if $messages.length === 0 && !$isAgentRunning}
      <div class="onboarding">
        <div class="onboarding-icon">🤖</div>
        <h3>Agent ready</h3>
        <p>Type a task below to get started. The agent can read and edit files, run commands, and create pull requests.</p>
        <div class="onboarding-examples">
          <span class="example">"Add a login button to the header"</span>
          <span class="example">"Write tests for the auth module"</span>
          <span class="example">"Fix the crash on logout"</span>
        </div>
      </div>
    {/if}

    {#each $messages as msg (msg.id ?? msg.timestamp)}
      <div class="message {msg.role}">
        <div class="role-label">{msg.role === "user" ? "You" : msg.role === "assistant" ? "Agent" : "System"}</div>
        <div class="content">{msg.content}</div>
      </div>
    {/each}

    {#if $pendingApproval}
      <div class="status-label waiting">⏸ Waiting for your approval</div>
      <ApprovalBar request={$pendingApproval} />
    {/if}

    {#if $isAgentRunning && !$pendingApproval}
      <div class="thinking">
        <span class="dot"></span>
        <span class="dot"></span>
        <span class="dot"></span>
        <span class="thinking-label">Agent is thinking...</span>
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
      <button class="send" onclick={send} disabled={$isAgentRunning || !userInput.trim()}
        title={$isAgentRunning ? "Wait for the agent to finish" : "Send message (Enter)"}>
        Send
      </button>
      {#if $isAgentRunning}
        <button class="stop" onclick={stop} title="Stop the agent mid-task">⏹ Stop Agent</button>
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
  .onboarding { text-align: center; padding: 32px 16px; opacity: 0.8; }
  .onboarding-icon { font-size: 36px; margin-bottom: 12px; }
  .onboarding h3 { margin: 0 0 8px; font-size: 15px; }
  .onboarding p { margin: 0 0 16px; font-size: 13px; opacity: 0.75; line-height: 1.5; }
  .onboarding-examples { display: flex; flex-direction: column; gap: 6px; align-items: center; }
  .example { font-size: 12px; background: var(--vscode-textCodeBlock-background); padding: 4px 10px; border-radius: 12px; opacity: 0.8; font-style: italic; }
  .status-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; padding: 4px 8px; margin: 4px 0; border-radius: 4px; }
  .waiting { color: var(--vscode-editorWarning-foreground); background: var(--vscode-editorWarning-background, rgba(255,200,0,0.1)); }
  .thinking { display: flex; align-items: center; gap: 4px; padding: 8px; }
  .thinking-label { font-size: 12px; opacity: 0.6; margin-left: 4px; font-style: italic; }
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
