import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const requiredTopLevel = ['Source', 'Generated', 'Build', 'Deployment', 'Infrastructure'];
const forbiddenPatterns = ['Dockerfile', 'docker-compose.yml', 'docker-compose.yaml'];

let errors = 0;

for (const dir of requiredTopLevel) {
  if (!fs.existsSync(path.join(root, dir))) {
    console.error(`[FAIL] Missing required root folder: ${dir}`);
    errors++;
  }
}

function walk(dirPath) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dirPath, entry.name);
    if (forbiddenPatterns.includes(entry.name)) {
      console.error(`[FAIL] Forbidden Docker file detected: ${full}`);
      errors++;
    }
    if (entry.isDirectory()) walk(full);
  }
}

walk(root);

if (errors > 0) {
  console.error(`[STRUCTURE VALIDATION FAILED] ${errors} violation(s).`);
  process.exit(1);
}

console.log('[STRUCTURE VALIDATION PASSED] Source/Generated separation verified; zero Docker artifacts.');
