// Bundles src/main.js (ES modules + Three.js) + template.html into single self-contained ../index.html
//   npm run build            minified
//   npm run build:readable   unminified, for debugging
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const readable = process.argv.includes('--readable');
const tpl = readFileSync(path.join(here, 'template.html'), 'utf8');

const res = await esbuild.build({
  entryPoints: [path.join(here, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: !readable,
  legalComments: 'none',
  write: false,
});

let code = res.outputFiles[0].text.trim();
// Escape </script so embedded strings cannot terminate the inline script tag
code = code.replace(/<\/script/gi, '<\\/script');

let html;
if (readable) {
  html = tpl.replace('/*SCRIPT*/', () => code);
} else {
  const css = (_, s) => '<style>' + esbuild.transformSync(s, { loader: 'css', minify: true }).code.trim() + '</style>';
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
