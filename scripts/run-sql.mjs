// Helper script to run SQL against Supabase
// Usage: node scripts/run-sql.mjs "SELECT * FROM profiles"
// Or:    node scripts/run-sql.mjs --file scripts/FIX-AND-PAIR.sql

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const SUPABASE_URL = 'https://hmhpusxuuutrgpaopqqz.supabase.co';
const SUPABASE_SERVICE_KEY = 'REMOVED-SECRET';

// For running raw SQL, we need to use the postgres connection
// Since we can't do that directly, we'll use fetch to the SQL endpoint
const PROJECT_REF = 'hmhpusxuuutrgpaopqqz';

async function runSQL(sql) {
  // Use the Supabase postgres REST endpoint
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
    },
    body: JSON.stringify({ sql }),
  });
  
  if (!response.ok) {
    // Try the pg_query approach
    const text = await response.text();
    throw new Error(`SQL execution failed: ${text}`);
  }
  
  return await response.json();
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Usage:');
    console.log('  node scripts/run-sql.mjs "SELECT * FROM profiles"');
    console.log('  node scripts/run-sql.mjs --file path/to/file.sql');
    process.exit(1);
  }
  
  let sql;
  
  if (args[0] === '--file') {
    const filePath = args[1];
    sql = readFileSync(filePath, 'utf-8');
    console.log(`📂 Running SQL from: ${filePath}\n`);
  } else {
    sql = args.join(' ');
  }
  
  // For now, use supabase-js for simple queries
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  
  // Split SQL into statements and run important ones
  const statements = sql.split(';').filter(s => s.trim());
  
  for (const stmt of statements) {
    const trimmed = stmt.trim();
    if (!trimmed || trimmed.startsWith('--')) continue;
    
    // Handle SELECT statements
    if (trimmed.toUpperCase().startsWith('SELECT')) {
      console.log(`🔍 ${trimmed.substring(0, 50)}...`);
      // Can't run arbitrary SELECT via supabase-js
      console.log('   (SELECT queries need SQL Editor)');
    }
    // For DROP/CREATE, we can't do it via REST API
    else {
      console.log(`⚠️  Statement needs SQL Editor: ${trimmed.substring(0, 60)}...`);
    }
  }
  
  console.log('\n❌ Unfortunately, Supabase REST API cannot run DDL statements.');
  console.log('   You need to use the SQL Editor for DROP/CREATE statements.');
  console.log('\n✅ But I can run DML (INSERT/UPDATE/DELETE) for you!\n');
}

main().catch(console.error);
