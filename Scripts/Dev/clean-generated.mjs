import fs from 'node:fs';
import path from 'node:path';

const generatedRoot = path.resolve(process.cwd(), 'Generated');
const cleanable = [
  'FrontendBuild',
  'BackendBuild',
  'CompiledScripts',
  'TestReports',
  'CoverageReports',
  'TemporaryFiles',
];

for (const dir of cleanable) {
  const fullPath = path.join(generatedRoot, dir);
  if (fs.existsSync(fullPath)) {
    fs.rmSync(fullPath, { recursive: true, force: true });
    fs.mkdirSync(fullPath, { recursive: true });
    console.log(`[clean] Reset Generated/${dir}`);
  }
}
