import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDist = path.join(__dirname, 'dist');

if (fs.existsSync(outDist)) {
  fs.rmSync(outDist, { recursive: true, force: true });
}

console.log('Building Vite bundle with relative paths for Electron desktop...');
execSync(`npx vite build --base=./ --outDir "${outDist}"`, {
  cwd: rootDir,
  stdio: 'inherit',
});

console.log('Desktop bundle ready at:', outDist);
