import fs from 'node:fs';
import path from 'node:path';

const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH || 'Generated/DatabaseGenerated/divine_legacy.sqlite');
const backupDir = path.resolve(process.cwd(), 'Generated/DatabaseGenerated/backups');

if (!fs.existsSync(dbPath)) {
  console.log(`[db:backup] No database file found at ${dbPath}; skipping backup.`);
  process.exit(0);
}

fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dest = path.join(backupDir, `divine_legacy_${stamp}.sqlite`);
fs.copyFileSync(dbPath, dest);
console.log(`[db:backup] Snapshot created: ${dest}`);
