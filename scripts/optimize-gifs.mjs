// Optional: shrinks heavy animated GIFs (profile_cover / profile_image / site_images_to_use) into small animated WebP.
// Usage: node scripts/optimize-gifs.mjs   — originals are moved to ./gif_originals. Saved names stay valid (extensions are ignored by the site).
import sharp from 'sharp'; import fs from 'fs'; import path from 'path';
const dirs = [['src/assets/profile_cover', 256], ['src/assets/profile_image', 256], ['src/assets/site_images_to_use', 900]];
fs.mkdirSync('gif_originals', { recursive: true });
for (const [d, w] of dirs) for (const f of fs.existsSync(d) ? fs.readdirSync(d) : []) {
  if (!/\.gif$/i.test(f)) continue;
  const src = path.join(d, f), out = path.join(d, f.replace(/\.gif$/i, '.webp'));
  await sharp(src, { animated: true }).resize({ width: w, withoutEnlargement: true }).webp({ quality: 70, effort: 4 }).toFile(out);
  fs.renameSync(src, path.join('gif_originals', d.split('/').pop() + '_' + f));
  console.log(f, '→', path.basename(out), (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
}
