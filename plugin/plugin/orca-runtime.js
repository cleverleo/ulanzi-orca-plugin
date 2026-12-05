import { execFile } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execute = promisify(execFile);
const children = new Set();
// The plugin exits when Studio closes its socket; take running workers with it
// instead of leaving them orphaned under launchd.
process.once('exit', () => { for (const child of children) child.kill('SIGKILL'); });

function tracked(file, args, options) {
  const pending = execute(file, args, options);
  children.add(pending.child);
  pending.child.once('exit', () => children.delete(pending.child));
  return pending;
}

// Orca's internal client needs Orca's own Node version (1.4.288 requires Node 22+),
// so workers run inside Orca's Electron as plain Node instead of Studio's runtime.
export function orcaRuntime(cliPath) {
  try {
    const contents = path.dirname(path.dirname(path.dirname(realpathSync(cliPath))));
    const electron = path.join(contents, 'MacOS', 'Orca');
    if (existsSync(electron)) return { file: electron, env: { ELECTRON_RUN_AS_NODE: '1' } };
  } catch { /* Fall back to the current runtime below. */ }
  return { file: process.execPath, env: {} };
}

export function orcaWorkerEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  // A plugin query must not inherit the launching agent's project/runtime routing.
  for (const key of Object.keys(env)) if (key.startsWith('ORCA_')) delete env[key];
  delete env.NODE_OPTIONS;
  return env;
}

export function runOrcaWorker(script, cliPath, args, { run = tracked, timeout = 12000, maxBuffer = 65536 } = {}) {
  const runtime = orcaRuntime(cliPath);
  return run(runtime.file, [fileURLToPath(new URL(script, import.meta.url)), cliPath, ...args], {
    env: orcaWorkerEnv(runtime.env), timeout, killSignal: 'SIGKILL', maxBuffer, windowsHide: true,
  });
}
