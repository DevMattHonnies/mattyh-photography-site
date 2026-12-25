#!/usr/bin/env node
// Add a gallery from a folder of JPEGs: resizes to 500/1000/1500 px wide and registers it in content/site.json.
//
//   node tools/add-gallery.mjs --folder ~/Desktop/britt-bonnie-raitt --slug bonnie-raitt \
//     --title "Bonnie Raitt" --subtitle "Britt Festival, Jacksonville, Oregon" --cat concerts \
//     [--meta "SEO description"] [--seo "Bonnie Raitt | Oregon Concert Photographer"] [--max 24] [--cover 3]
//
// --cat is one of: portraits, seniors, weddings, concerts.   --max keeps the first N files (sorted by name).
// --cover picks which image (1-based) is the gallery cover. Needs ImageMagick (`convert`), Python 3 with Pillow, or macOS (falls back to `sips`).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const a = process.argv.slice(2);
const opt = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; };
const folder = opt('folder'), slug = opt('slug'), title = opt('title'), cat = opt('cat');
if (!folder || !slug || !title || !cat) { console.error('Required: --folder --slug --title --cat'); process.exit(1); }
const subtitle = opt('subtitle') || '', max = +(opt('max') || 999), coverIdx = +(opt('cover') || 1) - 1;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/site.json'), 'utf8'));
if (!SITE.categories[cat]) { console.error('cat must be one of ' + Object.keys(SITE.categories).join(', ')); process.exit(1); }

const files = fs.readdirSync(folder).filter(f => /\.jpe?g$/i.test(f)).sort().slice(0, max);
if (!files.length) { console.error('No JPEGs in ' + folder); process.exit(1); }
const has = (cmd, args) => { try { execFileSync(cmd, args, { stdio: 'ignore' }); return true; } catch { return false; } };
const hasMagick = has('convert', ['-version']);
const hasPillow = !hasMagick && has('python3', ['-c', 'import PIL']);
// macOS fallback: sips ships with the system. Resizes by width without upscaling and converts to sRGB.
const sipsResize = (src, out, w) => {
  const info = execFileSync('sips', ['-g', 'pixelWidth', src], { encoding: 'utf8' });
  const srcW = +(info.match(/pixelWidth:\s*(\d+)/) || [])[1] || w;
  const target = Math.min(w, srcW);
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-m', '/System/Library/ColorSync/Profiles/sRGB Profile.icc', '--resampleWidth', String(target), src, '--out', out], { stdio: 'ignore' });
};
const ids = [];
files.forEach((f, i) => {
  const id = `${slug}-${String(i + 1).padStart(3, '0')}`;
  ids.push(id);
  for (const w of [500, 1000, 1500]) {
    const out = path.join(ROOT, 'images', `${id}-${w}.jpg`);
    if (fs.existsSync(out)) continue;
    if (hasMagick) execFileSync('convert', [path.join(folder, f), '-auto-orient', '-resize', `${w}x>`, '-quality', '82', '-strip', '-colorspace', 'sRGB', out]);
    else if (!hasPillow) sipsResize(path.join(folder, f), out, w);
    else execFileSync('python3', ['-c', `from PIL import Image, ImageOps; im=ImageOps.exif_transpose(Image.open(${JSON.stringify(path.join(folder, f))})).convert('RGB'); im.thumbnail((${w}, 100000)); im.save(${JSON.stringify(out)}, quality=82, optimize=True)`]);
  }
  process.stdout.write(`\r${i + 1}/${files.length} ${f}      `);
});
console.log();
SITE.galleries[slug] = {
  title, subtitle, cat, slug,
  meta: opt('meta') || `${title} photographed by Matty H Photography. ${subtitle}`.trim(),
  seo: opt('seo') || `${title} | ${cat === 'concerts' ? 'Oregon Concert Photographer' : 'Matty H Photography'}`,
  images: ids, cover: ids[Math.min(coverIdx, ids.length - 1)]
};
if (!SITE.order[cat].includes(slug)) SITE.order[cat].push(slug);
fs.writeFileSync(path.join(ROOT, 'content/site.json'), JSON.stringify(SITE, null, 1));
console.log(`Added gallery "${title}" (${ids.length} photos) at /${slug}/. Add it to the nav in content/site.json if you want it in the menu, then run: node build.mjs`);
