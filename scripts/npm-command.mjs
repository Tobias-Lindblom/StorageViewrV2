import { spawn } from 'node:child_process';
import { once } from 'node:events';

export async function runNpm(args, env = process.env) {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Starta kommandot med npm run (npm.cmd run i PowerShell).');

  // npm_execpath points to npm's JavaScript CLI, including on Windows.
  const child = spawn(process.execPath, [npm, ...args], { env, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
  const [code] = await once(child, 'close');
  return code ?? 1;
}
