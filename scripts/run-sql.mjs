// Helper to run SQL against the project database.
//
// Usage:
//   DATABASE_URL=postgres://... node scripts/run-sql.mjs "SELECT * FROM profiles"
//   DATABASE_URL=postgres://... node scripts/run-sql.mjs --file scripts/FIX-AND-PAIR.sql
//
// Requires the `psql` client. It deliberately does NOT use the service-role key
// or a privileged `exec_sql` RPC: arbitrary SQL over HTTP with a bypass-RLS key
// is a standing database takeover primitive, so this path is local-only.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('❌ DATABASE_URL must be set (postgres connection string).');
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.log('Usage:');
  console.log('  DATABASE_URL=... node scripts/run-sql.mjs "SELECT * FROM profiles"');
  console.log('  DATABASE_URL=... node scripts/run-sql.mjs --file path/to/file.sql');
  process.exit(1);
}

const psqlArgs = [databaseUrl, '-v', 'ON_ERROR_STOP=1'];
if (args[0] === '--file') {
  const filePath = args[1];
  if (!filePath) {
    console.error('❌ --file requires a path');
    process.exit(1);
  }
  console.log(`📂 Running SQL from: ${filePath}\n`);
  psqlArgs.push('-f', filePath);
} else {
  psqlArgs.push('-c', args.join(' '));
}

const result = spawnSync('psql', psqlArgs, { stdio: 'inherit' });
if (result.error) {
  console.error(`❌ Could not run psql: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 0);
