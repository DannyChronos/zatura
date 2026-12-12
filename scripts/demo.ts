/**
 * Reproducible demo: run zatura against the vulnerable then the fixed example,
 * and show both reports side by side.
 *
 *   npm run demo
 */
import { startFixedServer } from '../examples/express-server/fixed.js';
import { startVulnerableServer } from '../examples/express-server/vulnerable.js';
import { assemble } from '../src/cli/assemble.js';
import { runTest } from '../src/cli/test.js';

const SECRET = 'wh_demo_secret';
const AMOUNT = 5000;

async function run(label: string, url: string, probeUrl: string): Promise<number> {
  console.log(`\n${'='.repeat(64)}`);
  console.log(label);
  console.log('='.repeat(64));

  return runTest(
    {
      amount: AMOUNT,
      lateDelayMs: 0,
      allowRemote: false,
      json: false,
      target: url,
      env: {
        ZATURA_SECRET: SECRET,
        ZATURA_PROBE: probeUrl,
      } as NodeJS.ProcessEnv,
    },
    assemble(),
  );
}

const vulnerable = await startVulnerableServer();
const vulnerableCode = await run(
  'VULNERABLE SERVER — every scenario it ignores must fail',
  vulnerable.url,
  vulnerable.probeUrl,
);
await vulnerable.close();

const fixed = await startFixedServer({
  secret: SECRET,
  expectedAmount: AMOUNT,
  confirm: async () => true,
});
const fixedCode = await run(
  'FIXED SERVER — every applicable scenario must pass',
  fixed.url,
  fixed.probeUrl,
);
await fixed.close();

console.log(`\nvulnerable exit code: ${vulnerableCode} (expected 1)`);
console.log(`fixed exit code:      ${fixedCode} (expected 0)`);

process.exitCode = vulnerableCode === 1 && fixedCode === 0 ? 0 : 1;
