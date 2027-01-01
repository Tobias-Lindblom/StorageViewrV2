import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const gitEnvironment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/iu.test(name)));

async function fixture(t) {
  const parent = await realpath(tmpdir());
  const prefix = 'storageviewr-hooks-';
  const directory = await mkdtemp(join(parent, prefix));
  t.after(async () => {
    const target = await realpath(directory);
    assert.equal(dirname(target), parent);
    assert.ok(basename(target).startsWith(prefix));
    await rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  const source = join(directory, 'source');
  const work = join(directory, 'work');
  const remote = join(directory, 'receiver.git');
  const marker = join(directory, 'verify.log');
  const globalConfig = join(directory, 'scratch-gitconfig');
  const env = { ...gitEnvironment, GIT_CONFIG_GLOBAL: globalConfig, GIT_CONFIG_NOSYSTEM: '1',
    GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0', HOOK_TEST_MARKER: marker };

  function run(file, args, { cwd = work, extraEnv, input, status = 0 } = {}) {
    const result = spawnSync(file, args, { cwd, env: { ...env, ...extraEnv }, input,
      encoding: 'utf8', windowsHide: true, timeout: 30000 });
    const output = result.stdout + result.stderr;
    assert.equal(result.status, status, result.error?.message ?? output);
    return output.trimEnd();
  }

  const git = (args, options) => run('git', args, options);
  const npm = (script, options) => run(process.execPath, [process.env.npm_execpath, 'run', script], options);
  const push = (refs, options) => git(['push', remote, ...refs], options);
  const ref = (name, status = 0) => git(['--git-dir', remote, 'rev-parse', '--verify', '--quiet', name], { status });

  await mkdir(join(source, '.githooks'), { recursive: true });
  await mkdir(join(source, 'scripts'));
  for (const file of ['.gitattributes', '.githooks/pre-push', 'scripts/git-hooks.mjs', 'scripts/npm-command.mjs']) {
    await copyFile(join(root, file), join(source, file));
  }
  await writeFile(join(source, 'note.txt'), 'ursprunglig\n');
  await writeFile(join(source, 'package.json'), JSON.stringify({
    name: 'storageviewr-hook-fixture', private: true, scripts: {
      'hooks:install': 'node scripts/git-hooks.mjs install',
      'hooks:status': 'node scripts/git-hooks.mjs status',
      'hooks:pre-push': 'node scripts/git-hooks.mjs pre-push',
      verify: 'node scripts/mock-verify.mjs',
    },
  }));
  await writeFile(join(source, 'scripts', 'mock-verify.mjs'), String.raw`
import { appendFileSync, writeFileSync } from 'node:fs';
appendFileSync(process.env.HOOK_TEST_MARKER, 'verify\n');
if (process.env.HOOK_TEST_DIRTY === '1') writeFileSync('generated-check.txt', 'från verifieringen');
if (process.env.HOOK_TEST_FAIL === '1') process.exitCode = 1;
`);

  git(['init', '--initial-branch=main'], { cwd: source });
  git(['config', 'user.name', 'StorageViewr lokal test'], { cwd: source });
  git(['config', 'user.email', 'local-test@example.invalid'], { cwd: source });
  git(['add', '.'], { cwd: source });
  git(['add', '--chmod=+x', '.githooks/pre-push'], { cwd: source });
  git(['commit', '-m', 'Lokal testgrund'], { cwd: source });
  git(['init', '--bare', '--initial-branch=main', remote], { cwd: directory });
  git(['clone', '--no-local', source, work], { cwd: directory });
  git(['remote', 'set-url', 'origin', remote]);
  assert.equal(resolve(git(['remote', 'get-url', '--push', 'origin'])), resolve(remote));
  git(['config', 'user.name', 'StorageViewr lokal test']);
  git(['config', 'user.email', 'local-test@example.invalid']);

  return { work, directory, globalConfig, git, npm, push, ref,
    async runs() { return (await readFile(marker, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return '';
    })).split('\n').filter(Boolean).length; },
  };
}

test('en ny klon kräver installation och egna eller ärvda hooks bevaras', async (t) => {
  const { work, directory, globalConfig, git, npm } = await fixture(t);
  assert.match(npm('hooks:status', { status: 1 }), /inte aktiv/u);

  const previous = join(work, '.git', 'hooks', 'pre-commit');
  await writeFile(previous, '#!/bin/sh\nexit 0\n');
  await chmod(previous, 0o755);
  assert.match(npm('hooks:install', { status: 1 }), /egna hooks/u);
  assert.equal(await readFile(previous, 'utf8'), '#!/bin/sh\nexit 0\n');
  assert.equal(git(['config', '--local', '--get', 'core.hooksPath'], { status: 1 }), '');
  await rm(previous);

  const inherited = join(directory, 'inherited-hooks');
  git(['config', '--file', globalConfig, 'core.hooksPath', inherited]);
  assert.match(npm('hooks:install', { status: 1 }), /annan hooksPath/u);
  assert.equal(git(['config', '--get', 'core.hooksPath']), inherited);
  assert.equal(git(['config', '--local', '--get', 'core.hooksPath'], { status: 1 }), '');
  git(['config', '--file', globalConfig, '--unset', 'core.hooksPath']);

  npm('hooks:install');
  npm('hooks:install');
  assert.equal(git(['config', '--local', '--get-all', 'core.hooksPath']), '.githooks');
  assert.match(npm('hooks:status'), /Aktiv och körbar hook/u);
  assert.match(git(['ls-files', '--stage', '.githooks/pre-push']), /^100755 /u);
});

test('lokal push verifierar grenändringar en gång och hanterar taggar och borttagning', async (t) => {
  const { work, git, npm, push, ref, runs } = await fixture(t);
  npm('hooks:install');
  const head = git(['rev-parse', 'HEAD']);
  assert.equal(ref('refs/heads/main', 1), '');
  push(['main']);
  assert.equal(ref('refs/heads/main'), head);
  assert.equal(await runs(), 1);

  push(['HEAD:refs/heads/alpha', 'HEAD:refs/heads/beta']);
  assert.equal(ref('refs/heads/alpha'), head);
  assert.equal(ref('refs/heads/beta'), head);
  assert.equal(await runs(), 2);

  git(['tag', '-a', 'local-tag', '-m', 'Lokal tagg']);
  const note = join(work, 'note.txt');
  await writeFile(note, 'lokal ändring\n');
  push(['tag', 'local-tag']);
  assert.equal(ref('refs/tags/local-tag'), git(['rev-parse', 'refs/tags/local-tag']));
  push([':refs/heads/alpha']);
  assert.equal(ref('refs/heads/alpha', 1), '');
  assert.equal(await runs(), 2);
  assert.equal(await readFile(note, 'utf8'), 'lokal ändring\n');
  await writeFile(note, 'ursprunglig\n');

  const mixed = [':refs/heads/beta', 'HEAD:refs/heads/gamma'];
  push(mixed, { status: 1, extraEnv: { HOOK_TEST_FAIL: '1' } });
  assert.equal(ref('refs/heads/beta'), head);
  assert.equal(ref('refs/heads/gamma', 1), '');
  push(mixed);
  assert.equal(ref('refs/heads/beta', 1), '');
  assert.equal(ref('refs/heads/gamma'), head);
  assert.equal(await runs(), 4);
});

test('avvikande commit, smutsigt index och ändringar under verifieringen stoppar push', async (t) => {
  const { work, git, npm, push, ref, runs } = await fixture(t);
  npm('hooks:install');
  push(['main']);
  const initial = ref('refs/heads/main');
  git(['commit', '--allow-empty', '-m', 'Ny lokal commit']);
  const current = git(['rev-parse', 'HEAD']);
  assert.notEqual(current, initial);

  assert.match(push(['HEAD~1:refs/heads/old'], { status: 1 }), /aktuell HEAD/u);
  assert.equal(ref('refs/heads/old', 1), '');
  const note = join(work, 'note.txt');
  await writeFile(note, 'stegad ändring\n');
  git(['add', 'note.txt']);
  assert.match(push(['main'], { status: 1 }), /lokala ändringar/u);
  assert.equal(await readFile(note, 'utf8'), 'stegad ändring\n');
  await writeFile(note, 'ursprunglig\n');
  git(['add', 'note.txt']);
  const untracked = join(work, 'ny.txt');
  await writeFile(untracked, 'ospårad ändring');
  assert.match(push(['main'], { status: 1 }), /lokala ändringar/u);
  assert.equal(await readFile(untracked, 'utf8'), 'ospårad ändring');
  await rm(untracked);
  assert.equal(await runs(), 1);
  assert.equal(ref('refs/heads/main'), initial);

  assert.match(push(['main'], { status: 1, extraEnv: { HOOK_TEST_DIRTY: '1' } }), /lokala ändringar/u);
  assert.equal(await readFile(join(work, 'generated-check.txt'), 'utf8'), 'från verifieringen');
  assert.equal(ref('refs/heads/main'), initial);
  assert.equal(await runs(), 2);
});

test('okända referenser och trasig indata stoppar hooken före verifiering', async (t) => {
  const { npm, push, ref, runs } = await fixture(t);
  npm('hooks:install');
  assert.match(push(['HEAD:refs/notes/probe'], { status: 1 }), /okänd eller oläsbar referens/u);
  assert.equal(ref('refs/notes/probe', 1), '');
  assert.match(npm('hooks:pre-push', { status: 1, input: 'trasig rad\n' }), /okänd eller oläsbar referens/u);
  assert.equal(await runs(), 0);
});
