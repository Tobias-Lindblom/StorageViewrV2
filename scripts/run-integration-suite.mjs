import { resolve } from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

const tests = run({ files: [resolve(process.argv[2])], timeout: 20000 });
let passedCase = false;

tests.on('test:pass', ({ name, file, details, skip, todo }) => {
  // Node emits a successful file-level test when a file registers no cases.
  if (name !== file && details.type === 'test' && !skip && !todo) passedCase = true;
});

tests.on('test:summary', ({ file, success }) => {
  if (file) return;
  if (!passedCase) console.error('Inga registrerade integrationsfall kördes med godkänt resultat.');
  if (!success || !passedCase) process.exitCode = 1;
});

tests.compose(spec).pipe(process.stdout);
