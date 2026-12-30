import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const nextCli = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url));
const [mode, ...args] = process.argv.slice(2);
const server = spawn(process.execPath, [nextCli, mode, '--hostname', '127.0.0.1', ...args], {
  stdio: 'inherit',
  env: { ...process.env, STORAGEVIEWR_DEMO: '1', NEXT_TELEMETRY_DISABLED: '1' },
});

server.on('exit', (code) => { process.exitCode = code ?? 1; });
