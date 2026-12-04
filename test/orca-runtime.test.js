import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { orcaRuntime, runOrcaWorker } from '../plugin/plugin/orca-runtime.js';

test('workers run on Orca\'s bundled runtime with a hard kill timeout and no inherited routing', async t => {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'orca-runtime-test-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const contents = path.join(root, 'Orca.app/Contents');
  await mkdir(path.join(contents, 'Resources/bin'), { recursive: true });
  await mkdir(path.join(contents, 'MacOS'), { recursive: true });
  const cli = path.join(contents, 'Resources/bin/orca');
  await writeFile(cli, '');
  await writeFile(path.join(contents, 'MacOS/Orca'), '');
  process.env.ORCA_ENVIRONMENT = 'leak';
  t.after(() => { delete process.env.ORCA_ENVIRONMENT; });
  let call;
  await runOrcaWorker('./orca-quota-worker.cjs', cli, ['remote'], { run: async (...args) => { call = args; return { stdout: '{}' }; } });
  const [file, args, options] = call;
  assert.equal(file, path.join(contents, 'MacOS/Orca'));
  assert.equal(path.basename(args[0]), 'orca-quota-worker.cjs');
  assert.deepEqual(args.slice(1), [cli, 'remote']);
  assert.equal(options.env.ELECTRON_RUN_AS_NODE, '1');
  assert.equal(options.env.ORCA_ENVIRONMENT, undefined);
  assert.equal(options.killSignal, 'SIGKILL');
});

test('falls back to the current runtime when Orca\'s app bundle is missing', () => {
  assert.deepEqual(orcaRuntime('/nonexistent/bin/orca'), { file: process.execPath, env: {} });
});

test('running workers are killed when the plugin exits and expire on their own', async t => {
  const { spawn } = await import('node:child_process');
  const { once } = await import('node:events');
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'orca-orphan-test-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const runtime = new URL('../plugin/plugin/orca-runtime.js', import.meta.url).href;
  const worker = path.join(root, 'hang.cjs');
  await writeFile(worker, 'setInterval(() => {}, 1000);');
  // The parent starts a hanging worker, reports its pid, then exits like the plugin does on close.
  const parent = spawn(process.execPath, ['--input-type=module', '-e', `
    import { runOrcaWorker } from ${JSON.stringify(runtime)};
    const pending = runOrcaWorker(${JSON.stringify(worker)}, '/nonexistent/bin/orca', [], { timeout: 60000 });
    pending.catch(() => {});
    console.log(pending.child.pid);
    setTimeout(() => process.exit(0), 200);
  `], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  parent.stdout.on('data', d => { out += d; });
  await once(parent, 'exit');
  const pid = Number(out.trim());
  assert.ok(pid > 0);
  await new Promise(r => setTimeout(r, 200));
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
});
