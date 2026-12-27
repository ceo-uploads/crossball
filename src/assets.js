// Asset loading. Raster images become small WebP thumbnails at build time (vite-imagetools); GIFs are served as-is.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
export const strip = k => String(k || '').split('/').pop().replace(/\.[^.]+$/, '');
const mapBy = o => Object.fromEntries(Object.entries(o).filter(([k]) => !k.endsWith('.gitkeep')).map(([k, v]) => [strip(k), v]));
const IMG_T = mapBy(import.meta.glob('./assets/profile_image/*.{png,jpg,jpeg,webp,avif}', { eager: true, query: { w: 256, h: 256, fit: 'cover', format: 'webp', quality: 72 }, import: 'default' }));
const IMG_B = mapBy(import.meta.glob('./assets/profile_image/*.{png,jpg,jpeg,webp,avif}', { eager: true, query: { w: 900, format: 'webp', quality: 78 }, import: 'default' }));
const IMG_G = mapBy(import.meta.glob('./assets/profile_image/*.{gif,webp,svg}', { eager: true, query: '?url', import: 'default' }));
export const IMG = { ...IMG_T, ...IMG_G }, IMG_BIG = { ...IMG_B, ...IMG_G };
export const COV = mapBy(import.meta.glob('./assets/profile_cover/*', { eager: true, query: '?url', import: 'default' }));
export const SITE = {
  ...mapBy(import.meta.glob('./assets/site_images_to_use/*.{png,jpg,jpeg,webp,avif}', { eager: true, query: { w: 1400, format: 'webp', quality: 74 }, import: 'default' })),
  ...mapBy(import.meta.glob('./assets/site_images_to_use/*.{gif,svg}', { eager: true, query: '?url', import: 'default' })),
};
export const siteFind = re => Object.entries(SITE).find(([k]) => re.test(k))?.[1];
export const LOGO = siteFind(/^logo/i);
export const DECO = Object.entries(SITE).filter(([k]) => !/^(logo|rank_|match|trionda)/i.test(k)).map(x => x[1]);
export const initAv = n => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#16264a"/><text x="50" y="62" font-size="38" text-anchor="middle" fill="#ffb020" font-family="sans-serif" font-weight="700">${esc(ini(n))}</text></svg>`);
export const picUrl = (v, n) => !v ? initAv(n) : /^https?:/.test(v) ? v : IMG[strip(v)] || initAv(n);
export const bigUrl = (v, n) => !v ? initAv(n) : /^https?:/.test(v) ? v : IMG_BIG[strip(v)] || initAv(n);
export const covUrl = v => !v ? '' : /^https?:/.test(v) ? v : COV[strip(v)] || '';
export const flag = c => {
  const code = String(c || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '';
  const emoji = String.fromCodePoint(...[...code].map(ch => ch.charCodeAt(0) + 127397));
  return `<span class="flag-wrap"><img class="flag" src="https://flagcdn.com/w40/${code.toLowerCase()}.png" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="flag-fallback" hidden>${emoji}</span></span>`;
};
export const avatar = (u, size = 80, { sq = false, rank = 0 } = {}) => {
  const rf = rank && siteFind(new RegExp('^rank_' + rank + '$', 'i')), fr = rf || covUrl(u?.cover);
  return `<span class="av ${sq ? 'sq' : ''} ${rank ? 'rk' + rank : ''}" style="--s:${size}px"><img class="pic" src="${esc(picUrl(u?.avatar, u?.name))}" alt="" loading="lazy" decoding="async">${fr ? `<img class="frame" src="${esc(fr)}" alt="" loading="lazy" decoding="async">` : '<i class="ring"></i>'}</span>`;
};
