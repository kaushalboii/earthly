// Bundles src/*.js + template.html into the single self-contained ../index.html
//   npm run build            minified
//   npm run build:readable   unminified, for debugging
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILES = ['quality.js', 'math.js', 'shaders.js', 'mizu.js', 'world.js', 'audio.js', 'main.js'];
const readable = process.argv.includes('--readable');

let js = FILES.map((f) => readFileSync(path.join(here, 'src', f), 'utf8')).join('\n');
const tpl = readFileSync(path.join(here, 'template.html'), 'utf8');
const wrap = (body) =>
  `(async()=>{${body}\n})().catch(e=>{console.error(e);document.body.className='l e';document.getElementById('s').textContent=(e.cause?'':'Failed to start: ')+e.message});`;

function minWgsl(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ?([{}()[\],;:=+\-*\/<>&|!%@]) ?/g, '$1')
    .trim();
}

function findEsbuild() {
  const req = createRequire(import.meta.url);
  try { return req('esbuild'); } catch {}
  try { return req('/Users/kaushal/Downloads/abyssal-garden/source/node_modules/esbuild'); } catch {}
  return null;
}

let html;
if (readable) {
  html = tpl.replace('/*SCRIPT*/', () => wrap(js));
} else {
  js = js.replace(/\/\*wgsl\*\/`([^`]*)`/g, (_, w) => {
    const parts = [];
    const masked = w.replace(/\$\{[^}]*\}/g, (m) => `__P${parts.push(m) - 1}__`);
    const out = minWgsl(masked).replace(/__P(\d+)__/g, (_, i) => parts[Number(i)]);
    return '`' + out + '`';
  });
  const esbuild = findEsbuild();
  const wrapped = wrap(js);
  const code = esbuild
    ? esbuild.transformSync(wrapped, { minify: true, target: 'es2022', legalComments: 'none' }).code.trim()
    : wrapped;
  const css = (_, s) => '<style>' + (esbuild ? esbuild.transformSync(s, { loader: 'css', minify: true }).code.trim() : s) + '</style>';
  html = tpl
    .replace(/<style>([^]*?)(?=<\/style>)/, css)
    .replace(/>\s+</g, '><')
    .replace('/*SCRIPT*/', () => code)
    .replace(/<script>\s+/, '<script>')
    .replace(/\s+<\/script>/, '</script>');
}

writeFileSync(path.join(here, '..', 'index.html'), html);
const gz = gzipSync(Buffer.from(html), { level: 9 }).length;
console.log(`index.html: ${(html.length / 1024).toFixed(1)} kB${readable ? ' (readable)' : ''}, ${(gz / 1024).toFixed(1)} kB gzipped`);
