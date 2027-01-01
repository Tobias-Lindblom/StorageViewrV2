import { spawnSync } from 'node:child_process';
import { accessSync, constants, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNpm } from './npm-command.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hookDirectory = '.githooks';
const hookPath = '.githooks/pre-push';

function git(args, allowedStatuses = [0]) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true });
  if (result.error?.code === 'ENOENT') throw new Error('Git saknas på PATH. Starta om terminalen efter installation.');
  if (!allowedStatuses.includes(result.status)) throw new Error(`Git kunde inte slutföra ${args[0]}.`);
  return result;
}

function samePath(first, second) {
  return process.platform === 'win32' ? resolve(first).toLowerCase() === resolve(second).toLowerCase() : resolve(first) === resolve(second);
}

function activeHookDirectory() {
  return git(['rev-parse', '--path-format=absolute', '--git-path', 'hooks']).stdout.trimEnd();
}

function verifyHookFile() {
  const file = join(root, hookPath);
  const entry = git(['ls-files', '--stage', '--', hookPath]).stdout.trimEnd();
  if (!/^100755 [a-f0-9]+ 0\t\.githooks\/pre-push$/u.test(entry) || !lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Den versionshanterade .githooks/pre-push saknas eller har fel Git-filrättighet. Kontrollera utcheckningen (100755 krävs).');
  }
  try {
    accessSync(file, constants.X_OK);
  } catch {
    throw new Error('Hookfilen är inte körbar. Kontrollera filrättigheten för .githooks/pre-push.');
  }
  if (readFileSync(file, 'utf8').includes('\r') || git(['diff', '--quiet', '--', hookPath], [0, 1]).status !== 0) {
    throw new Error('Hookfilen avviker från versionen i index eller har fel radslut. Kontrollera .githooks/pre-push (LF krävs).');
  }
}

function status() {
  if (!samePath(activeHookDirectory(), join(root, hookDirectory))) {
    throw new Error('Projektets pre-push-hook är inte aktiv. Kör npm run hooks:install (npm.cmd run hooks:install i PowerShell).');
  }
  verifyHookFile();
  console.log('Aktiv och körbar hook · .githooks/pre-push');
}

function install() {
  const active = activeHookDirectory();
  if (samePath(active, join(root, hookDirectory))) return status();

  const setting = git(['config', '--get', 'core.hooksPath'], [0, 1]);
  if (setting.status === 0) {
    throw new Error('En annan hooksPath är redan vald. Kör git config --show-origin --show-scope --get-all core.hooksPath och samordna hookarna innan du kör installationen igen.');
  }

  let entries;
  try {
    entries = readdirSync(active, { withFileTypes: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Gits befintliga hookkatalog gick inte att läsa. Kontrollera katalogen innan installation.');
    entries = [];
  }
  if (entries.some((entry) => !entry.isDirectory() && !entry.name.endsWith('.sample'))) {
    throw new Error('Det finns egna hooks i Gits standardkatalog. Granska och samordna dem med .githooks innan du byter sökväg. Sökvägen visas med git rev-parse --git-path hooks.');
  }

  verifyHookFile();
  try {
    git(['config', '--local', 'core.hooksPath', hookDirectory]);
  } catch {
    throw new Error('Hooken kunde inte aktiveras i repots lokala Git-konfiguration. Kontrollera att konfigurationen är skrivbar och försök igen.');
  }
  status();
}

function branchUpdates(input) {
  const format = git(['rev-parse', '--show-object-format']).stdout.trim();
  const length = format === 'sha1' ? 40 : format === 'sha256' ? 64 : 0;
  if (!length) throw new Error('Git rapporterade ett okänt objektformat.');

  const objectId = new RegExp(`^[a-f0-9]{${length}}$`, 'u');
  const zero = '0'.repeat(length);
  const lines = input.split(/\r?\n/u);
  if (lines.at(-1) === '') lines.pop();
  const commits = new Set();
  for (const line of lines) {
    const fields = line.split(' ');
    const [source, localId, target, remoteId] = fields;
    if (fields.length !== 4 || !source || !objectId.test(localId) || !objectId.test(remoteId) ||
        !(target.startsWith('refs/heads/') || target.startsWith('refs/tags/')) ||
        git(['check-ref-format', target], [0, 1]).status !== 0) {
      throw new Error('Git lämnade en okänd eller oläsbar referens för push. Kontrollera vilka referenser du skickar.');
    }
    if (localId === zero) {
      if (source !== '(delete)' || remoteId === zero) throw new Error('Git lämnade en ogiltig begäran om borttagning.');
      continue;
    }
    if (source === '(delete)' || git(['rev-parse', '--verify', '--end-of-options', source], [0, 128]).stdout.trim() !== localId) {
      throw new Error('En lokal referens matchar inte objektet som Git vill skicka. Kontrollera referensen och försök igen.');
    }
    if (target.startsWith('refs/heads/')) commits.add(localId);
  }
  return commits;
}

function checkWorktree(head) {
  if (git(['rev-parse', '--verify', 'HEAD']).stdout.trim() !== head) {
    throw new Error('HEAD ändrades under kontrollen. Kontrollera arbetskopian och kör git push igen.');
  }
  if (git(['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=none']).stdout) {
    throw new Error('Arbetskatalogen eller index innehåller lokala ändringar. Kontrollera git status och kör push från en ren arbetskopia.');
  }
}

async function prePush() {
  const input = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(0));
  const commits = branchUpdates(input);
  if (!commits.size) {
    console.log('Pre-push · ingen gren skapas eller uppdateras.');
    return 0;
  }

  const head = git(['rev-parse', '--verify', 'HEAD']).stdout.trim();
  if (commits.size !== 1 || !commits.has(head)) {
    throw new Error('Alla grenar som skapas eller uppdateras måste skicka aktuell HEAD. Checka ut rätt commit och kör push igen.');
  }
  checkWorktree(head);
  console.log(`Pre-push · verifierar ${head.slice(0, 12)} med npm run verify.`);
  const code = await runNpm(['run', 'verify']);
  if (code !== 0) {
    console.error('Push avbruten. Rätta felet och kör git push igen.');
    return code;
  }
  checkWorktree(head);
  console.log('Pre-push · verifieringen godkänd.');
  return 0;
}

const action = process.argv[2];
try {
  if (!samePath(git(['rev-parse', '--show-toplevel']).stdout.trimEnd(), root)) throw new Error('Kör kommandot i StorageViewr V2:s Git-klon.');
  if (action === 'install') install();
  else if (action === 'status') status();
  else if (action === 'pre-push') process.exitCode = await prePush();
  else throw new Error('Välj npm run hooks:install eller npm run hooks:status.');
} catch (error) {
  console.error(`${action === 'pre-push' ? 'Push avbruten. ' : ''}${error.message}`);
  process.exitCode = 1;
}
