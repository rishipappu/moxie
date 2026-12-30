/** Turns Expo's web export into one HTML file with the script, fonts and images inside it. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'build/web', out = 'build/Moxie.html', kinds = { ttf: 'font/ttf', png: 'image/png', ico: 'image/x-icon' };
let html = readFileSync(join(dir, 'index.html'), 'utf8');
html = html.replace(/<link rel="(?:icon|shortcut icon)"[^>]*>/g, '');
html = html.replace(/<script src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  let js = readFileSync(join(dir, src), 'utf8');
  js = js.replace(/(["'])(\/?assets\/[^"']+\.(ttf|png|ico))(?:\?[^"']*)?\1/g, (all, q, path, ext) => { const f = join(dir, path); return existsSync(f) ? `"data:${kinds[ext]};base64,${readFileSync(f).toString('base64')}"` : all; });
  return `<script type="module">${js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}</script>`;
});
const icon = readFileSync('assets/favicon.png').toString('base64');
html = html.replace('</head>', `<meta name="description" content="Turn your own Pokémon GBA ROM into a searchable Pokédex. It is read in your browser and never uploaded."><meta name="theme-color" content="#fbd12b" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#2d2a25" media="(prefers-color-scheme: dark)"><link rel="icon" href="data:image/png;base64,${icon}"></head>`);
html = html.replace('</head>', '<style>body{background:#fff}@media (prefers-color-scheme:dark){body{background:#161718}}</style></head>');
if (/<script[^>]+src=/.test(html)) throw new Error('a script was left outside the file');
writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(2), 'MB');

// The same app inside a drawn phone, for trying the mobile version in a browser.
const phone = html.replace('</head>', `${readFileSync('tools/phone.html', 'utf8')}</head>`).replace(/<title>[^<]*/, '<title>Moxie (Phone)');
writeFileSync('build/Prototype.html', phone);
