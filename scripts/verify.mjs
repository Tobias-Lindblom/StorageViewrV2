import { existsSync, readFileSync } from 'node:fs';
import { runNpm } from './npm-command.mjs';

const commands = {
  check: [['run', 'lint'], ['run', 'typecheck'], ['test']],
  'test:integration': [['run', 'test:db'], ['run', 'test:auth']],
  verify: [['run', 'check'], ['run', 'build'], ['run', 'test:e2e'], ['run', 'test:integration']],
};
const advice = {
  'test:e2e': 'Kontrollera att portarna 3100 och 3101 är lediga och att Playwright Chromium är installerat enligt README.md.',
  'test:db': 'Kontrollera mongod på PATH eller MONGOD_BIN enligt README.md.',
  'test:auth': 'Kontrollera mongod och OpenSSL enligt README.md.',
};

async function main(mode) {
  const steps = commands[mode];
  if (!steps) throw new Error('Välj npm run check, npm run test:integration eller npm run verify.');
  if (!existsSync('node_modules/.package-lock.json')) {
    throw new Error('Projektets npm-beroenden saknas. Kör npm ci (npm.cmd ci i PowerShell) från projektroten.');
  }

  // Empty values also stop Next.js from filling these variables from local .env files.
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
  for (const name of ['MONGODB_URI', 'MONGODB_DB', 'NEXTAUTH_URL', 'NEXTAUTH_SECRET', 'AUTH_URL', 'AUTH_SECRET', 'STORAGEVIEWR_DEMO']) {
    env[name] = '';
  }

  const { engines } = JSON.parse(readFileSync('package.json', 'utf8'));
  const [major, minor, patch] = process.versions.node.split('.').map(Number);
  const supported = engines.node.split(' || ').some((range) => {
    const [requiredMajor, requiredMinor, requiredPatch] = range.slice(1).split('.').map(Number);
    return major === requiredMajor && (minor > requiredMinor || (minor === requiredMinor && patch >= requiredPatch));
  });
  if (!supported) throw new Error(`Node.js ${process.versions.node} stöds inte. Välj versionen i .nvmrc eller en version inom ${engines.node}.`);

  for (const args of steps) {
    const step = args.join(' ');
    console.log(`\nKontroll · npm ${step}`);
    const code = await runNpm(args, env);
    if (code !== 0) {
      console.error(`Kontrollen stoppades i npm ${step}. ${advice[args.at(-1)] ?? 'Läs felutskriften ovan.'} Kör sedan npm run ${mode} igen.`);
      return code;
    }
  }
  return 0;
}

try {
  process.exitCode = await main(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
