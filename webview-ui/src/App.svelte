<script lang="ts">
  import { onMount } from "svelte";
  import LaneDashboard from "./lib/components/LaneDashboard.svelte";
  import { currentLane } from "./lib/stores/lane-store";
  import { messages, pendingApproval, isAgentRunning } from "./lib/stores/agent-store";
  import { reviewResult, scanResult, prInfo } from "./lib/stores/pr-store";
  import { postMessage } from "./lib/vscode-api";
  import "./styles/global.css";

  onMount(() => {
    const appEl = document.getElementById("app");
    const laneId = appEl?.dataset.laneId ?? "";

    window.addEventListener("message", (event) => {
      const msg = event.data;
      switch (msg.type) {
        case "stateUpdate":
          currentLane.set(msg.payload.lane);
          messages.set(msg.payload.messages ?? []);
          isAgentRunning.set(
            msg.payload.lane?.status === "agent-running" ||
            msg.payload.lane?.status === "needs-attention"
          );
          break;

        case "agentMessage":
          messages.update((msgs) => [
            ...msgs,
            {
              id: crypto.randomUUID(),
              role: msg.payload.role,
              content: msg.payload.content,
              timestamp: Date.now(),
            },
          ]);
          if (msg.payload.role === "assistant") {
            isAgentRunning.set(false);
          }
          break;

        case "approvalRequest":
          pendingApproval.set(msg.payload);
          isAgentRunning.set(false);
          break;

        case "prCreated":
          prInfo.set({ number: msg.payload.number, url: msg.payload.url, title: msg.payload.title });
          pendingApproval.set(null);
          break;

        case "reviewResult":
          reviewResult.set(msg.payload);
          break;

        case "scanResult":
          scanResult.set(msg.payload);
          break;

        case "error":
          messages.update((msgs) => [
            ...msgs,
            {
              id: crypto.randomUUID(),
              role: "system" as const,
              content: `Error: ${msg.payload.message}`,
              timestamp: Date.now(),
            },
          ]);
          isAgentRunning.set(false);
          break;
      }
    });

    if (laneId) {
      postMessage("requestState", laneId);
    }
  });
</script>

<LaneDashboard />
