import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDist = path.join(__dirname, 'dist');
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

if (!fs.existsSync(viteBin)) {
  throw new Error(`Missing vite binary at ${viteBin}. Run npm install in repo root first.`);
}

if (fs.existsSync(outDist)) {
  fs.rmSync(outDist, { recursive: true, force: true });
}

console.log('Building Vite bundle with relative paths for Electron desktop...');
execFileSync(process.execPath, [viteBin, 'build', '--base=./', '--outDir', outDist], {
  cwd: rootDir,
  stdio: 'inherit',
});

console.log('Desktop bundle ready at:', outDist);
