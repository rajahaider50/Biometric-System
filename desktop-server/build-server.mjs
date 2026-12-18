import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDist = path.join(__dirname, 'dist');
const outBundle = path.join(__dirname, 'server-bundle.cjs');

if (fs.existsSync(outDist)) {
  fs.rmSync(outDist, { recursive: true, force: true });
}

console.log('1. Building web bundle for Local Server...');
execSync(`npx vite build --outDir "${outDist}"`, {
  cwd: rootDir,
  stdio: 'inherit',
});

console.log('2. Bundling server.ts + Express + WebSocket into server-bundle.cjs...');
execSync(
  `npx esbuild server.ts --bundle --platform=node --format=cjs --external:vite --outfile="${outBundle}"`,
  {
    cwd: rootDir,
    stdio: 'inherit',
  }
);

console.log('Windows Local Server bundle ready:', outBundle);
