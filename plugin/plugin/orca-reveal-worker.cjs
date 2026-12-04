// Reveal a paired terminal on this desktop even when the remote GUI reports success.
const { realpathSync } = require('node:fs');
const path = require('node:path');
// Orca's client can keep timers or sockets alive, so exit as soon as the answer is written.
const finish = (navigated, code = 0) => process.stdout.write(JSON.stringify({ navigated }), () => process.exit(code));
// Last resort if the plugin is gone and nobody enforces its timeout.
setTimeout(() => process.exit(1), 20000).unref();
(async () => {
  const [cliPath, environmentId, worktreeId, tabId, leafId] = process.argv.slice(2);
  const out = path.join(path.dirname(path.dirname(realpathSync(cliPath))), 'app.asar.unpacked/out');
  const { RuntimeClient } = require(path.join(out, 'cli/runtime/client.js'));
  // Same format as Orca's toRuntimeExecutionHostId, whose module path moves between releases.
  const executionHostId = `runtime:${encodeURIComponent(environmentId)}`;
  const result = await new RuntimeClient(undefined, 10000, null, null).call('terminal.reveal', {
    worktreeId, tabId, leafId: leafId || null, executionHostId,
  });
  finish(result.result.reveal.navigated === true);
})().catch(() => finish(false, 1));
