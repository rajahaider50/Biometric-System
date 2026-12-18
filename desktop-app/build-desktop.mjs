import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDist = path.join(__dirname, 'dist');
const outWebDist = path.join(__dirname, 'web-dist');
const outServerBundle = path.join(__dirname, 'server-bundle.cjs');
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
const esbuildBin = path.join(rootDir, 'node_modules', 'esbuild', 'bin', 'esbuild');
const assetsDir = path.join(__dirname, 'assets');
const iconPng = path.join(assetsDir, 'icon.png');
const iconIco = path.join(assetsDir, 'icon.ico');
const rootIconPng = path.join(rootDir, 'public', 'icon-512.png');

if (!fs.existsSync(viteBin) || !fs.existsSync(esbuildBin)) {
  throw new Error('Missing vite or esbuild in root node_modules. Run npm install in repo root first.');
}

fs.mkdirSync(assetsDir, { recursive: true });
if (!fs.existsSync(iconPng) && fs.existsSync(rootIconPng)) {
  fs.copyFileSync(rootIconPng, iconPng);
}
if (!fs.existsSync(iconIco)) {
  throw new Error(`Missing Windows desktop icon at ${iconIco}`);
}

for (const dir of [outDist, outWebDist]) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

console.log('1. Building Electron UI bundle (relative paths)...');
execFileSync(process.execPath, [viteBin, 'build', '--base=./', '--outDir', outDist], {
  cwd: rootDir,
  stdio: 'inherit',
});

console.log('2. Building Web Server static bundle...');
execFileSync(process.execPath, [viteBin, 'build', '--outDir', outWebDist], {
  cwd: rootDir,
  stdio: 'inherit',
});

console.log('3. Bundling self-contained embedded server-bundle.cjs...');
execFileSync(
  process.execPath,
  [
    esbuildBin,
    'server.ts',
    '--bundle',
    '--platform=node',
    '--format=cjs',
    '--external:vite',
    `--outfile=${outServerBundle}`,
  ],
  {
    cwd: rootDir,
    stdio: 'inherit',
  }
);

console.log('Unified Windows Desktop + Embedded Local Server bundles ready.');
