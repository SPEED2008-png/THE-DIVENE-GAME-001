import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version || '1.0.0';
const releaseName = `the-divine-legacy-v${version}-win64`;
const releaseDir = path.join(root, 'Build', 'Windows', 'Production', releaseName);
const reportPath = path.join(root, 'Generated', 'TestReports', 'build-report.json');

function runStage(name, command) {
  console.log(`\n=== [RELEASE PIPELINE] Stage: ${name} ===`);
  const start = Date.now();
  execSync(command, { stdio: 'inherit', cwd: root });
  return { stage: name, status: 'PASSED', durationMs: Date.now() - start };
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function collectFiles(dir, base = dir) {
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(collectFiles(full, base));
    } else {
      results.push({ full, rel: path.relative(base, full).replace(/\\/g, '/') });
    }
  }
  return results;
}

const stages = [];
stages.push(runStage('Structure Validation', 'npm run validate:structure'));
stages.push(runStage('Backend & Frontend Production Build', 'npm run build'));
stages.push(runStage('Full Automated QA & Security Suite', 'npm test'));

console.log(`\n=== [RELEASE PIPELINE] Stage: Packaging Windows Production Bundle ===`);
fs.rmSync(releaseDir, { recursive: true, force: true });
fs.mkdirSync(releaseDir, { recursive: true });

fs.cpSync(path.join(root, 'Generated', 'BackendBuild'), path.join(releaseDir, 'Generated', 'BackendBuild'), { recursive: true });
fs.cpSync(path.join(root, 'Generated', 'FrontendBuild'), path.join(releaseDir, 'Generated', 'FrontendBuild'), { recursive: true });
fs.copyFileSync(path.join(root, 'package.json'), path.join(releaseDir, 'package.json'));
fs.copyFileSync(path.join(root, 'Source', 'Configuration', '.env.example'), path.join(releaseDir, '.env.example'));
fs.copyFileSync(path.join(root, 'Deployment', 'Windows', 'start-windows.ps1'), path.join(releaseDir, 'start-windows.ps1'));

let gitRev = 'uncommitted';
try {
  gitRev = execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch {
  // Not a git repo yet
}

const metadata = {
  application: 'THE DIVINE LEGACY: QUEST FOR THE ANCIENT WEAPON',
  version,
  buildTimestamp: new Date().toISOString(),
  targetPlatform: 'Windows (x64 / Node 22+)',
  buildConfiguration: 'Production',
  gitRevision: gitRev,
  nodeVersion: process.version,
  dockerUsed: false,
  stages,
};

fs.writeFileSync(path.join(releaseDir, 'release-metadata.json'), JSON.stringify(metadata, null, 2));

const files = collectFiles(releaseDir);
const checksumLines = files.map((f) => `${sha256File(f.full)}  ${f.rel}`);
fs.writeFileSync(path.join(releaseDir, 'SHA256SUMS.txt'), checksumLines.join('\n') + '\n');

fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(
  reportPath,
  JSON.stringify(
    {
      ...metadata,
      artifactPath: path.relative(root, releaseDir).replace(/\\/g, '/'),
      packagedFileCount: files.length,
      checksumFile: path.relative(root, path.join(releaseDir, 'SHA256SUMS.txt')).replace(/\\/g, '/'),
    },
    null,
    2,
  ),
);

console.log(`\n[RELEASE PIPELINE COMPLETE]`);
console.log(`Artifact: ${releaseDir}`);
console.log(`Files packaged: ${files.length}`);
console.log(`Build report: ${reportPath}`);
