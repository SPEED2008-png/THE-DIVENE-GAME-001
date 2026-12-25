import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

console.log('[THE DIVINE LEGACY] Starting Authoritative Backend (port 4000) & 3D Game Client (port 5173)...');

const server = spawn(npmCmd, ['run', 'dev:server'], { stdio: 'inherit', shell: true });
const client = spawn(npmCmd, ['run', 'dev:client'], { stdio: 'inherit', shell: true });

// Automatically open browser after Vite & Backend start
setTimeout(() => {
  const url = 'http://localhost:5173';
  console.log(`[THE DIVINE LEGACY] Opening ${url} in your browser...`);
  if (isWin) {
    spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true });
  }
}, 2800);

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
