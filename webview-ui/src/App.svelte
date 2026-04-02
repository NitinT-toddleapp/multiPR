<script lang="ts">
  let message = $state("Claude Multi-PR Agent - Ready");
</script>

<main>
  <h2>{message}</h2>
  <p>Select a branch lane from the sidebar to get started.</p>
</main>

<style>
  main {
    padding: 1rem;
    color: var(--vscode-foreground);
    font-family: var(--vscode-font-family);
  }
</style>
