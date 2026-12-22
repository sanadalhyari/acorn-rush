// Copies the local copies of Three.js r128 and the Fredoka font into www/, so the app works offline.
import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
mkdirSync('www/lib', { recursive: true });
mkdirSync('www/fonts', { recursive: true });
copyFileSync('node_modules/three/build/three.min.js', 'www/lib/three.min.js');
copyFileSync('node_modules/@capacitor/core/dist/capacitor.js', 'www/lib/capacitor.js');
let css = '';
for (const w of [500, 700]) {
  const f = `fredoka-latin-${w}-normal.woff2`;
  copyFileSync(`node_modules/@fontsource/fredoka/files/${f}`, `www/fonts/${f}`);
  css += `@font-face{font-family:Fredoka;font-style:normal;font-display:swap;font-weight:${w};src:url(${f}) format('woff2')}\n`;
}
writeFileSync('www/fonts/fredoka.css', css);
console.log('Copied three.min.js, capacitor.js and Fredoka into www/');
