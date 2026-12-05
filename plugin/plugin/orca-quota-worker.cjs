// Run Orca's version-matched client in isolation, without importing its application code into Studio.
const { realpathSync, existsSync } = require('node:fs');
const path = require('node:path');
// Orca's client can keep timers or sockets alive, so exit as soon as the answer is written.
const finish = (payload, code = 0) => process.stdout.write(JSON.stringify(payload), () => process.exit(code));
// Last resort if the plugin is gone and nobody enforces its timeout.
setTimeout(() => process.exit(1), 20000).unref();

(async () => {
  const [cliPath, environment = ''] = process.argv.slice(2);
  const resources = path.dirname(path.dirname(realpathSync(cliPath)));
  const clientPath = path.join(resources, 'app.asar.unpacked/out/cli/runtime/client.js');
  if (!existsSync(clientPath)) throw new Error('incompatible');
  // Like Orca's CLI, read paired environments inline; the store's worker-thread entry is not shipped.
  const placement = path.join(resources, 'app.asar.unpacked/out/shared/remote-runtime/host-store/runtime-environment-store-execution.js');
  if (existsSync(placement)) require(placement).useInlineEnvironmentStoreForCli?.();
  const { RuntimeClient } = require(clientPath);
  const response = await new RuntimeClient(undefined, 10000, null, environment || null)
    .call('accounts.list', { refreshUsage: false });
  const { normalizeQuotas } = await import('./quota-state.js');
  finish({ ok: true, quotas: normalizeQuotas(response.result) });
})().catch(() => {
  finish({ ok: false, error: '无法读取 Orca 额度，请确认 Orca 已运行且版本兼容' }, 1);
});
