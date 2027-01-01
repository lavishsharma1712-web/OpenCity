// Prepares desktop/app: a self-contained copy of the web game with Three.js
// vendored locally (no CDN), ready for electron-builder.
// Run after `npm install` in desktop/ (needs three + electron + electron-builder).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desktopDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(desktopDir, '..');
const appDir = path.join(desktopDir, 'app');
const threeDir = path.join(desktopDir, 'node_modules', 'three');
if (!existsSync(path.join(threeDir, 'build', 'three.module.js'))) {
  throw new Error('three not found in desktop/node_modules - run `npm install` in desktop/ first');
}

rmSync(appDir, { recursive: true, force: true });
mkdirSync(appDir, { recursive: true });

// Copy exactly the files the web edition ships (release-files.json), minus repo-only docs.
const release = JSON.parse(readFileSync(path.join(root, 'release-files.json'), 'utf8'));
const skip = new Set(['.gitignore', 'README.md', 'core-lock.json']);
for (const rel of release.files) {
  if (skip.has(rel)) continue;
  const dest = path.join(appDir, rel);
  mkdirSync(path.dirname(dest), { recursive: true });
  cpSync(path.join(root, rel), dest);
}

// Vendor Three.js + the Draco decoder locally so the .exe works fully offline.
const vendor = path.join(appDir, 'vendor');
mkdirSync(path.join(vendor, 'draco', 'gltf'), { recursive: true });
mkdirSync(path.join(vendor, 'addons'), { recursive: true });
cpSync(path.join(threeDir, 'build', 'three.module.js'), path.join(vendor, 'three.module.js'));
cpSync(path.join(threeDir, 'examples', 'jsm'), path.join(vendor, 'addons'), { recursive: true });
for (const f of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  cpSync(path.join(threeDir, 'examples', 'jsm', 'libs', 'draco', 'gltf', f), path.join(vendor, 'draco', 'gltf', f));
}

// Point the copy at the local vendor dir instead of jsDelivr.
function patch(rel, pairs) {
  const file = path.join(appDir, rel);
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`CDN URL not found in ${rel}: ${from} (already patched or upstream changed)`);
    text = text.split(from).join(to);
  }
  writeFileSync(file, text);
}
patch('index.html', [
  ['https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js', './vendor/three.module.js'],
  ['https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/', './vendor/addons/'],
]);
for (const rel of ['js/assetLoader.js', 'js/gltfChar.js', 'js/gltfVehicle.js']) {
  patch(rel, [['https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/', './vendor/draco/gltf/']]);
}

cpSync(path.join(desktopDir, 'electron-main.cjs'), path.join(appDir, 'electron-main.cjs'));

const rootPkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const toolsPkg = JSON.parse(readFileSync(path.join(desktopDir, 'package.json'), 'utf8'));
writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({
  name: 'open-city',
  version: rootPkg.version || '0.1.0',
  private: true,
  description: 'Open City Basic - offline desktop edition (Electron wrapper around the web build)',
  main: 'electron-main.cjs',
  devDependencies: toolsPkg.devDependencies,
  build: {
    appId: 'com.opencity.basic',
    productName: 'Open City',
    asar: false,
    directories: { output: '../dist' },
    files: ['index.html', 'privacy.html', 'sw.js', 'manifest.json', 'icon*.png', 'icon.svg', 'release-files.json', 'js/**', 'assets/**', 'vendor/**', 'electron-main.cjs'],
    win: { target: ['nsis'], artifactName: 'OpenCity.exe', signExecutable: false, signAndEditExecutable: false },
    nsis: { artifactName: 'OpenCity.exe', perMachine: false, oneClick: true },
  },
}, null, 2));
console.log(`Prepared ${appDir} (${release.files.length} release files + vendored three@0.170.0)`);
