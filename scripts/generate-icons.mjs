import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const CHROMIUM = process.env.CHROMIUM_PATH || '/usr/bin/chromium';

const baseGlyph = `
  <path d="M9.5 26L18 9.5L26.5 26" fill="none" stroke="#D8F06A" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13.6 20.2H22.4" fill="none" stroke="#FF5B2F" stroke-width="3.6" stroke-linecap="round"/>
  <circle cx="28.2" cy="9.6" r="2.7" fill="#FF5B2F"/>`;

function iconSvg({ rounded = true, maskable = false, glyph = baseGlyph } = {}) {
  const background = maskable || !rounded
    ? '<rect x="0" y="0" width="36" height="36" fill="#13261F"/>'
    : '<rect x="0.5" y="0.5" width="35" height="35" rx="8.5" fill="#13261F"/>';
  const transform = maskable ? ' transform="translate(4.2 4.2) scale(0.78)"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="100%" height="100%">
    ${background}
    <g${transform}>${glyph}</g>
  </svg>`;
}

const shortcutGlyphs = {
  ebook: `
    <path d="M18 11.2C15.7 9.6 12.2 9 8.8 9.4V24.8C12.2 24.4 15.7 25 18 26.6C20.3 25 23.8 24.4 27.2 24.8V9.4C23.8 9 20.3 9.6 18 11.2Z" fill="none" stroke="#D8F06A" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M18 11.4V26.4" stroke="#FF5B2F" stroke-width="2.4" stroke-linecap="round"/>`,
  share: `
    <circle cx="11.5" cy="18" r="3" fill="#D8F06A"/>
    <circle cx="24.5" cy="11.2" r="3" fill="#FF5B2F"/>
    <circle cx="24.5" cy="24.8" r="3" fill="#D8F06A"/>
    <path d="M14.1 16.6L21.9 12.6M14.1 19.4L21.9 23.4" stroke="#FFFEF8" stroke-width="2.1" stroke-linecap="round"/>`,
  tools: `
    <rect x="8.5" y="8.5" width="8" height="8" rx="2.2" fill="#D8F06A"/>
    <rect x="19.5" y="8.5" width="8" height="8" rx="2.2" fill="#FF5B2F"/>
    <rect x="8.5" y="19.5" width="8" height="8" rx="2.2" fill="#FFFEF8"/>
    <rect x="19.5" y="19.5" width="8" height="8" rx="2.2" fill="none" stroke="#D8F06A" stroke-width="2.2"/>`,
};

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();

async function render(name, size, svg, transparent) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<!doctype html><html><head><style>html,body{margin:0;padding:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`,
  );
  await page.screenshot({
    path: path.join(OUT, name),
    omitBackground: transparent,
    clip: { x: 0, y: 0, width: size, height: size },
  });
  console.log(`wrote public/icons/${name}`);
}

await render('icon-192.png', 192, iconSvg({ rounded: true }), true);
await render('icon-512.png', 512, iconSvg({ rounded: true }), true);
await render('icon-maskable-192.png', 192, iconSvg({ maskable: true }), false);
await render('icon-maskable-512.png', 512, iconSvg({ maskable: true }), false);
await render('apple-touch-icon.png', 180, iconSvg({ rounded: false }), false);
await render('shortcut-ebook.png', 96, iconSvg({ maskable: true, glyph: shortcutGlyphs.ebook }), false);
await render('shortcut-share.png', 96, iconSvg({ maskable: true, glyph: shortcutGlyphs.share }), false);
await render('shortcut-tools.png', 96, iconSvg({ maskable: true, glyph: shortcutGlyphs.tools }), false);

await browser.close();
