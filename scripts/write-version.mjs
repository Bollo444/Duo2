// Stamps the build with the commit it came from so /health can answer
// "is this version live?" without guessing from asset hashes.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const sha = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return process.env.GIT_SHA || 'unknown';
  }
})();

const outDir = path.resolve(process.cwd(), 'build');
mkdirSync(outDir, { recursive: true });
writeFileSync(
  path.join(outDir, 'version.json'),
  `${JSON.stringify({ sha, built_at: new Date().toISOString() }, null, 2)}\n`,
);
console.log(`build/version.json → ${sha}`);
