const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const binDir = path.join(root, 'native', 'bin');
fs.mkdirSync(binDir, { recursive: true });

const exeName = process.platform === 'win32' ? 'meowtron-helper.exe' : 'meowtron-helper';
const srcPath = path.join(root, 'native', 'target', 'release', exeName);
const destPath = path.join(binDir, exeName);

if (fs.existsSync(srcPath)) {
  fs.copyFileSync(srcPath, destPath);
  console.log(`[meowtron] Copied optimized Rust helper to ${destPath} (${fs.statSync(destPath).size} bytes)`);
} else {
  console.warn(`[meowtron] Rust binary not found at ${srcPath}. TypeScript fallback remains active.`);
}
