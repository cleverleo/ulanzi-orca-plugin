// Open a worktree in the local Orca window. Native chat sessions have no
// terminal handle, so `terminal switch` cannot reach them.
const { realpathSync } = require('node:fs');
const path = require('node:path');
// Orca's client can keep timers or sockets alive, so exit as soon as the answer is written.
const finish = (navigated, code = 0) => process.stdout.write(JSON.stringify({ navigated }), () => process.exit(code));
// Last resort if the plugin is gone and nobody enforces its timeout.
setTimeout(() => process.exit(1), 20000).unref();
(async () => {
  const [cliPath, worktreeId] = process.argv.slice(2);
  const out = path.join(path.dirname(path.dirname(realpathSync(cliPath))), 'app.asar.unpacked/out');
  const { RuntimeClient } = require(path.join(out, 'cli/runtime/client.js'));
  const result = await new RuntimeClient(undefined, 10000, null, null).call('worktree.activate', {
    worktree: `id:${worktreeId}`, navigation: 'host',
  });
  finish(result.result.activated === true);
})().catch(() => finish(false, 1));
