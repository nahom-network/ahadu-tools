import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import JSZip from 'jszip';
import QRCode from 'qrcode';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.BASE_URL ?? 'http://localhost:4173').replace(/\/+$/, '');
const OUT = path.join(ROOT, 'test-results');
fs.mkdirSync(OUT, { recursive: true });

const fixture = (name) => path.join(ROOT, 'tests', 'fixtures', name);
const CHROMIUM = process.env.CHROMIUM_PATH || '/usr/bin/chromium';

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
  ],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(20000);

const errors = [];
page.on('pageerror', (error) => errors.push(`PAGEERROR ${error.message}`));
page.on('console', (message) => {
  // The missing-snippet test deliberately requests an unknown id and expects a 404.
  if (message.type() === 'error' && !/status of 404/.test(message.text())) {
    errors.push(`CONSOLE ${message.text()}`);
  }
});

let passed = 0;
let totalTools = 0;
async function step(name, fn) {
  process.stdout.write(`• ${name} … `);
  try {
    await fn();
    passed += 1;
    console.log('ok');
  } catch (error) {
    console.log('FAILED');
    await page.screenshot({ path: path.join(OUT, `failure-${passed + 1}.png`), fullPage: true }).catch(() => {});
    throw error;
  }
}

async function goto(pathname) {
  const url = `${BASE}${pathname}`;
  const load = async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.app-shell');
    if (pathname === '/') {
      await page.waitForSelector('.tool-tile');
    } else if (pathname.startsWith('/tools/')) {
      await page.waitForFunction(
        () => Boolean(document.querySelector('.tool-hero h1') || document.querySelector('.notfound')),
      );
      await page.waitForFunction(() => !document.querySelector('.tool-loading'));
    }
  };
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await load();
      return;
    } catch (error) {
      lastError = error;
      if (!(error instanceof Error && /ERR_ABORTED|Timeout/.test(error.message))) throw error;
    }
  }
  throw lastError;
}

async function download(locator, filename) {
  const [event] = await Promise.all([page.waitForEvent('download'), locator.click()]);
  const target = path.join(OUT, filename);
  await event.saveAs(target);
  return { target, buffer: fs.readFileSync(target), suggested: event.suggestedFilename() };
}

async function hasNoOverflow(target = page) {
  const dims = await target.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(dims.scrollWidth <= dims.clientWidth + 1, `horizontal overflow: ${dims.scrollWidth} > ${dims.clientWidth}`);
}

// ---------------------------------------------------------------------------
// Home, navigation, shelf
// ---------------------------------------------------------------------------

await step('home page loads with hero, shelf, and live cloud status', async () => {
  await goto('/');
  assert.match(await page.title(), /Ahadu Tools/);
  totalTools = await page.locator('.tool-tile').count();
  assert.ok(totalTools >= 17, `expected at least 17 tools on the shelf, got ${totalTools}`);
  assert.match(await page.locator('h1').innerText(), /Everyday tools/);
  await page.locator('.footer-status', { hasText: 'Cloud API online' }).waitFor({ timeout: 12000 });
  await hasNoOverflow();
});

await step('shelf search and category filters work', async () => {
  await page.locator('#shelf-search-input').fill('color wheel');
  await page.locator('.tool-tile').first().waitFor();
  assert.equal(await page.locator('.tool-tile').count(), 1);
  assert.equal(await page.locator('.tool-tile h3').innerText(), 'Color Wheel');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await page.getByRole('button', { name: /^Design/ }).click();
  const designCount = await page.locator('.tool-tile').count();
  assert.ok(designCount >= 5, `expected at least 5 design tools, got ${designCount}`);
  await page.getByRole('button', { name: /^All/ }).click();
  assert.equal(await page.locator('.tool-tile').count(), totalTools);
  await page.locator('#shelf-search-input').fill('zzzz');
  await page.locator('.shelf-empty').waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await page.locator('.tool-tile').count(), totalTools);
});

await step('command palette opens with Ctrl+K and navigates', async () => {
  await page.keyboard.press('Control+K');
  const dialog = page.getByRole('dialog', { name: 'Find a tool' });
  await dialog.waitFor();
  await dialog.locator('input').fill('passphrase');
  await dialog.locator('input').press('Enter');
  await page.waitForURL('**/tools/passphrase-forge');
  await page.locator('.tool-hero h1', { hasText: 'Passphrase Forge' }).waitFor();
});

// ---------------------------------------------------------------------------
// Client-side tools
// ---------------------------------------------------------------------------

await step('Passphrase Forge generates random phrases and updates entropy', async () => {
  const first = await page.locator('.passphrase-text').innerText();
  assert.ok(first.split('-').length >= 5, 'expected several tokens');
  await page.getByRole('button', { name: 'New passphrase' }).click();
  const second = await page.locator('.passphrase-text').innerText();
  assert.notEqual(first, second);
  await page.locator('#pass-words').evaluate((element) => {
    const input = element;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '7');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelector('.passphrase-text')?.textContent?.split('-').length === 8);
  assert.match(await page.locator('.passphrase-count').innerText(), /79\.\d bits/);
});

await step('File Checksum produces correct MD5, SHA-1, SHA-256, SHA-512 for "abc"', async () => {
  await goto('/tools/file-checksum');
  await page.getByRole('tab', { name: 'Text' }).click();
  await page.locator('#checksum-text').fill('abc');
  await page.locator('.hash-row').nth(3).waitFor();
  const rows = await page.locator('.hash-row').allInnerTexts();
  const text = rows.join('\n').toLowerCase();
  assert.match(text, /ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad/);
  assert.match(text, /a9993e364706816aba3e25717850c26c9cd0d89d/);
  assert.match(text, /900150983cd24fb0d6963f7d28e17f72/);
  assert.match(text, /ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a/);
});

await step('Base64 & URL converts UTF-8 and strips tracking parameters', async () => {
  await goto('/tools/base64-url');
  const input = page.locator('#b64-input');
  const output = page.locator('.codec-pane--output textarea');
  await input.fill('Hello, Ahadu! 👋');
  assert.equal(await output.inputValue(), 'SGVsbG8sIEFoYWR1ISDwn5GL');
  await page.getByRole('button', { name: 'Use output as input' }).click();
  await page.getByRole('button', { name: 'Decode', exact: true }).waitFor();
  assert.equal(await input.inputValue(), 'SGVsbG8sIEFoYWR1ISDwn5GL');
  assert.equal(await output.inputValue(), 'Hello, Ahadu! 👋');

  await page.getByRole('tab', { name: 'URL cleaner' }).click();
  await page
    .locator('#url-input')
    .fill('https://example.com/page?id=42&utm_source=news&fbclid=abc123&utm_campaign=test#top');
  assert.equal(await page.locator('.url-cleaned').innerText(), 'https://example.com/page?id=42#top');
  assert.equal(await page.locator('.removed-chip').count(), 3);
  assert.match(await page.locator('.url-removed').innerText(), /utm_source=news/);
});

await step('Text Tidy cleans whitespace, changes case, and undoes', async () => {
  await goto('/tools/text-tidy');
  const area = page.locator('#tidy-input');
  await area.fill('  hello    world  \n\n\nsecond line  ');
  await page.getByRole('button', { name: 'Collapse spaces' }).click();
  await page.getByRole('button', { name: 'Trim lines' }).click();
  await page.getByRole('button', { name: 'Remove empty lines' }).click();
  assert.equal(await area.inputValue(), 'hello world\nsecond line');
  await page.getByRole('button', { name: 'UPPERCASE', exact: true }).click();
  assert.equal(await area.inputValue(), 'HELLO WORLD\nSECOND LINE');
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await area.inputValue(), 'hello world\nsecond line');
  assert.match(await page.locator('.tidy-stats').innerText(), /4\s+words/);
});

await step('Color Lab builds a five-colour palette, ramp, and CSS export', async () => {
  await goto('/tools/color-lab');
  assert.equal(await page.locator('.palette-swatch').count(), 5);
  assert.equal(await page.locator('.ramp-swatch').count(), 10);
  assert.match(await page.locator('.css-code').innerText(), /--color-base: #FF5B2F;/);
  const before = await page.locator('.color-base-pick input[type="text"]').inputValue();
  await page.getByRole('button', { name: 'Surprise me' }).click();
  const after = await page.locator('.color-base-pick input[type="text"]').inputValue();
  assert.notEqual(before, after);
  assert.equal(await page.locator('.palette-swatch').count(), 5);
  assert.match(await page.locator('.css-code').innerText(), new RegExp(`--color-base: ${after};`));
});

await step('Color Wheel plots compatible colours, responds to wheel picks, and exports CSS', async () => {
  await goto('/tools/color-wheel');
  assert.equal(await page.locator('.wheel-canvas').count(), 1);
  assert.equal(await page.locator('.harmony-swatch').count(), 3);
  assert.match(await page.locator('.css-code').innerText(), /--wheel-base: #FF5B2F;/);

  await page.getByRole('button', { name: 'Complementary', exact: true }).click();
  assert.equal(await page.locator('.harmony-swatch').count(), 2);

  const before = await page.locator('.wheel-color-pick input[type="text"]').inputValue();
  const wheel = await page.locator('.wheel-overlay').boundingBox();
  assert.ok(wheel, 'colour wheel should be laid out');
  await page.mouse.click(wheel.x + wheel.width * 0.86, wheel.y + wheel.height * 0.5);
  await page.waitForFunction(
    (previous) => (document.querySelector('.wheel-color-pick input[type="text"]')?.value ?? '') !== previous,
    before,
  );

  await page.locator('.harmony-swatch').nth(1).click();
  const rotated = await page.locator('.wheel-color-pick input[type="text"]').inputValue();
  await page.waitForFunction(
    (expected) => (document.querySelector('.css-code')?.textContent ?? '').includes(`--wheel-base: ${expected};`),
    rotated,
  );

  await page.getByRole('button', { name: 'Tetradic', exact: true }).click();
  assert.equal(await page.locator('.harmony-swatch').count(), 4);
  await page.getByRole('button', { name: 'Monochromatic', exact: true }).click();
  assert.equal(await page.locator('.harmony-swatch').count(), 4);
  await page.getByRole('button', { name: 'Analogous', exact: true }).click();
  assert.equal(await page.locator('.harmony-swatch').count(), 3);
});

await step('Color Camera samples a photo, copies formats, saves swatches, and hands off a colour', async () => {
  const twoColorPhoto = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 120;
      const context = canvas.getContext('2d');
      context.fillStyle = '#FF5B2F';
      context.fillRect(0, 0, 120, 120);
      context.fillStyle = '#2B49FF';
      context.fillRect(120, 0, 120, 120);
      return canvas.toDataURL('image/png').split(',')[1];
    }),
    'base64',
  );

  await goto('/tools/color-camera');
  await page.locator('#color-camera-file').setInputFiles({
    name: 'two-colors.png',
    mimeType: 'image/png',
    buffer: twoColorPhoto,
  });
  await page.locator('.color-cam-state', { hasText: 'Photo' }).waitFor();
  const clickCanvas = async (xRatio, yRatio) => {
    const canvasLocator = page.locator('.color-cam-canvas');
    await canvasLocator.scrollIntoViewIfNeeded();
    const box = await canvasLocator.boundingBox();
    assert.ok(box, 'colour camera canvas should be laid out');
    await page.mouse.click(box.x + box.width * xRatio, box.y + box.height * yRatio);
  };

  await clickCanvas(0.25, 0.5);
  await page.waitForFunction(() => document.querySelector('.color-cam-hex')?.textContent === '#FF5B2F');
  await page.getByRole('button', { name: '15×15', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.color-cam-hex')?.textContent === '#FF5B2F');
  assert.match(await page.locator('.color-cam-formats').innerText(), /rgb\(255, 91, 47\)/);
  assert.match(await page.locator('.color-cam-formats').innerText(), /hsl\(13, 100%, 59%\)/);

  await page.getByRole('button', { name: 'Copy HEX', exact: true }).click();
  await page.getByRole('button', { name: 'HEX copied', exact: true }).waitFor();

  await clickCanvas(0.75, 0.5);
  await page.waitForFunction(() => document.querySelector('.color-cam-hex')?.textContent === '#2B49FF');
  await page.getByRole('button', { name: 'Copy HEX', exact: true }).waitFor();

  await page.locator('#color-camera-reference').fill('#2B49FF');
  await page.waitForFunction(() => document.querySelector('.color-cam-contrast-ratio')?.textContent === '1.00:1');
  assert.match(await page.locator('.color-cam-grade').innerText(), /low/i);
  assert.match(await page.locator('.color-cam-pairing').innerText(), /low contrast/i);
  assert.match(await page.locator('.color-cam-difference').innerText(), /0\.0\s+almost identical/i);
  assert.match(await page.locator('.color-cam-channel-shift').innerText(), /R 0 · G 0 · B 0/);

  await page.getByRole('button', { name: 'Use White (#FFFFFF) as reference' }).click();
  await page.waitForFunction(() => document.querySelector('#color-camera-reference')?.value === '#FFFFFF');
  await page.waitForFunction(() => document.querySelector('.color-cam-contrast-ratio')?.textContent === '6.00:1');
  assert.match(await page.locator('.color-cam-grade').innerText(), /^AA$/i);
  assert.match(await page.locator('.color-cam-pairing').innerText(), /Use #2B49FF text on #FFFFFF background/);
  await page.getByRole('button', { name: 'Copy comparison', exact: true }).click();
  await page.getByRole('button', { name: 'Comparison copied', exact: true }).waitFor();

  await page.getByRole('button', { name: 'Save swatch', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.color-cam-history-swatch').length === 1);
  await clickCanvas(0.25, 0.5);
  await page.waitForFunction(() => document.querySelector('.color-cam-hex')?.textContent === '#FF5B2F');
  await page.getByRole('button', { name: 'Save swatch', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.color-cam-history-swatch').length === 2);
  assert.match(await page.locator('.color-cam-history').innerText(), /#FF5B2F/);
  assert.match(await page.locator('.color-cam-history').innerText(), /#2B49FF/);
  assert.equal(await page.getByRole('button', { name: 'Copy CSS', exact: true }).count(), 1);

  await page.getByRole('button', { name: 'Use saved swatch #FF5B2F as reference' }).click();
  await page.waitForFunction(() => document.querySelector('#color-camera-reference')?.value === '#FF5B2F');
  await page.waitForFunction(() => document.querySelector('.color-cam-contrast-ratio')?.textContent === '1.00:1');

  await page.getByRole('link', { name: 'Open in Color Converter' }).click();
  await page.waitForURL('**/tools/color-converter?color=*');
  assert.equal(await page.locator('#color-convert-input').inputValue(), '#FF5B2F');
  assert.match(await page.locator('.tool-pad').innerText(), /#FF5B2F/);

  await goto('/tools/color-lab?color=%232B49FF');
  assert.equal(await page.locator('.color-base-pick input[type="text"]').inputValue(), '#2B49FF');
  await goto('/tools/color-wheel?color=%232B49FF');
  assert.equal(await page.locator('.wheel-color-pick input[type="text"]').inputValue(), '#2B49FF');
});

await step('Color Camera streams live video, flips, freezes, resumes, and releases the camera', async () => {
  await goto('/tools/color-camera');
  await page.getByRole('button', { name: 'Start camera', exact: true }).click();
  await page.locator('.color-cam-state', { hasText: 'Live' }).waitFor();
  await page.waitForFunction(() => /^#[0-9A-F]{6}$/.test(document.querySelector('.color-cam-hex')?.textContent ?? ''));
  const firstStreamId = await page.evaluate(() => {
    const video = document.querySelector('.color-cam-video-source');
    return video instanceof HTMLVideoElement && video.srcObject instanceof MediaStream ? video.srcObject.id : '';
  });
  assert.ok(firstStreamId, 'camera stream should be attached');

  await page.getByRole('button', { name: 'Flip', exact: true }).click();
  await page.waitForFunction(
    (previous) => {
      const video = document.querySelector('.color-cam-video-source');
      const live = document.querySelector('.color-cam-state')?.textContent?.includes('Live');
      return Boolean(
        live &&
          video instanceof HTMLVideoElement &&
          video.srcObject instanceof MediaStream &&
          video.srcObject.id !== previous,
      );
    },
    firstStreamId,
  );

  await page.getByRole('button', { name: 'Freeze', exact: true }).click();
  await page.locator('.color-cam-state', { hasText: 'Frozen' }).waitFor();
  await page.getByRole('button', { name: 'Resume live', exact: true }).click();
  await page.locator('.color-cam-state', { hasText: 'Live' }).waitFor();
  await page.getByRole('button', { name: 'Stop camera', exact: true }).click();
  await page.locator('.color-cam-state', { hasText: 'Camera off' }).waitFor();
  assert.equal(
    await page.evaluate(() => {
      const video = document.querySelector('.color-cam-video-source');
      return video instanceof HTMLVideoElement ? video.srcObject === null : true;
    }),
    true,
    'stopping the camera should detach the stream',
  );
});

await step('Markdown Studio renders sanitised Markdown and exports .md and .html', async () => {
  await goto('/tools/markdown-studio');
  assert.match(await page.locator('.md-prose').innerText(), /Notes from the workbench/);
  await page.locator('.md-editor').fill('# Hello\n\nSome **bold** text and `code`.\n\n<script>window.__xss = true</script>');
  assert.equal(await page.locator('.md-prose h1').innerText(), 'Hello');
  assert.equal(await page.locator('.md-prose strong').innerText(), 'bold');
  assert.equal(await page.locator('.md-prose code').first().innerText(), 'code');
  assert.equal(await page.evaluate(() => Boolean(window.__xss)), false);

  const md = await download(page.getByRole('button', { name: 'Download .md' }), 'notes.md');
  assert.match(md.buffer.toString('utf8'), /# Hello/);
  const html = await download(page.getByRole('button', { name: 'Download .html' }), 'notes.html');
  const htmlText = html.buffer.toString('utf8');
  assert.match(htmlText, /<!doctype html>/i);
  assert.match(htmlText, /<h1>Hello<\/h1>/);
  assert.doesNotMatch(htmlText, /<script>window\.__xss/);
});

await step('QR Studio fits its preview and downloads PNG + SVG', async () => {
  await goto('/tools/qr-studio');
  await page.locator('#qr-text').fill('https://example.com/ahadu');
  await page.waitForFunction(() => !document.querySelector('.qr-preview-empty'));
  const box = await page.locator('.qr-preview').boundingBox();
  const canvas = await page.locator('.qr-preview canvas').boundingBox();
  assert.ok(box && canvas);
  assert.ok(canvas.width <= box.width + 1 && canvas.height <= box.height + 1, 'QR canvas should fit its frame');
  const png = await download(page.getByRole('button', { name: /PNG · 512px/ }), 'qr.png');
  assert.deepEqual([...png.buffer.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.ok(png.buffer.length > 1000);
  const svg = await download(page.getByRole('button', { name: 'SVG', exact: true }), 'qr.svg');
  assert.match(svg.buffer.toString('utf8'), /<svg/);
});

await step('QR Studio builds styled Wi-Fi and contact codes with a centre logo', async () => {
  await goto('/tools/qr-studio');
  await page.waitForFunction(() => !document.querySelector('.qr-preview-empty'));
  await page.getByRole('button', { name: 'Cobalt', exact: true }).click();
  await page.getByRole('button', { name: 'Dots', exact: true }).click();
  await page.getByRole('button', { name: 'Wi-Fi', exact: true }).click();
  await page.locator('#qr-wifi-ssid').fill('AhaduNet');
  await page.locator('#qr-wifi-password').fill('secret123');
  assert.equal(await page.locator('.qr-payload-preview').innerText(), 'WIFI:T:WPA;S:AhaduNet;P:secret123;;');
  await page.waitForFunction(() => !document.querySelector('.qr-preview-empty'));

  await page.locator('#qr-logo-input').setInputFiles(fixture('sample.png'));
  await page.locator('.qr-logo-thumb').waitFor();
  assert.equal(await page.getByRole('button', { name: 'H', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => {
    const image = document.querySelector('.qr-logo-thumb');
    return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
  });
  await page.waitForTimeout(150);

  const svg = await download(page.getByRole('button', { name: 'SVG', exact: true }), 'qr-styled.svg');
  const svgText = svg.buffer.toString('utf8');
  assert.match(svgText, /<svg/);
  assert.match(svgText, /<circle /);
  assert.match(svgText, /<image /);
  assert.match(svgText, /#1E37D6/);
  const png = await download(page.getByRole('button', { name: /PNG · 512px/ }), 'qr-styled.png');
  assert.deepEqual([...png.buffer.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.equal(png.buffer.readUInt32BE(16), 512);
  assert.equal(png.buffer.readUInt32BE(20), 512);

  await page.getByRole('button', { name: 'Contact', exact: true }).click();
  await page.locator('#qr-contact-name').fill('Selam Bekele');
  await page.locator('#qr-contact-phone').fill('+251911234567');
  const vcard = await page.locator('.qr-payload-preview').innerText();
  assert.match(vcard, /BEGIN:VCARD/);
  assert.match(vcard, /FN:Selam Bekele/);
  assert.match(vcard, /TEL;TYPE=CELL:\+251911234567/);
  assert.match(vcard, /END:VCARD/);
});

await step('Doodle QR keeps the classic select options and emoji engine in the style dropdown', async () => {
  await goto('/tools/doodle-qr');
  await page.locator('#doodle-url').fill('https://ahadu.dev/doodle');
  await page.locator('#doodle-text').fill('Hello from Ahadu');
  await page.waitForFunction(
    () => /Scans correctly|Didn’t scan/.test(document.querySelector('.doodle-status')?.textContent ?? ''),
    null,
    { timeout: 30000 },
  );
  assert.match(await page.locator('.doodle-status').innerText(), /Scans correctly/);
  assert.equal(await page.locator('#doodle-font').count(), 1);
  assert.equal(await page.locator('#doodle-noise').count(), 1);
  const canvasBox = await page.locator('.doodle-preview canvas').boundingBox();
  const frameBox = await page.locator('.doodle-preview').boundingBox();
  assert.ok(canvasBox && frameBox && canvasBox.width <= frameBox.width + 1);
  const classicPng = await download(page.getByRole('button', { name: /Save PNG/ }), 'classic-doodle-qr.png');
  assert.deepEqual([...classicPng.buffer.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);

  await page.locator('#doodle-style').selectOption('emoji');
  await page.waitForFunction(
    () => {
      const svg = document.querySelector('.doodle-preview svg');
      const status = document.querySelector('.doodle-status')?.textContent ?? '';
      return Boolean(
        svg &&
          (svg.getAttribute('aria-label') ?? '').includes('Hello from Ahadu') &&
          status.includes('Scans correctly'),
      );
    },
    null,
    { timeout: 30000 },
  );
  assert.ok((await page.locator('.doodle-preview svg path').count()) > 30);
  const png = await download(page.getByRole('button', { name: /Save PNG/ }), 'doodle-qr.png');
  assert.equal(png.buffer.readUInt32BE(16), 1600);
  assert.equal(png.buffer.readUInt32BE(20), 1600);
  const svg = await download(page.getByRole('button', { name: 'Save SVG', exact: true }), 'doodle-qr.svg');
  const svgText = svg.buffer.toString('utf8');
  assert.match(svgText, /<svg/);
  assert.doesNotMatch(svgText.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''), /https?:\/\//);

  const before = await page.locator('.doodle-preview svg').evaluate((node) => node.outerHTML);
  await page.getByRole('button', { name: /Draw it again/ }).click();
  await page.waitForFunction(
    (previous) => {
      const svgNode = document.querySelector('.doodle-preview svg');
      const status = document.querySelector('.doodle-status')?.textContent ?? '';
      const meta = document.querySelector('.doodle-meta')?.textContent ?? '';
      return Boolean(
        svgNode && meta.includes('seed 1') && svgNode.outerHTML !== previous && status.includes('Scans correctly'),
      );
    },
    before,
    { timeout: 30000 },
  );

  await page.getByRole('button', { name: 'Clear link' }).click();
  await page.locator('.doodle-preview-empty', { hasText: 'Paste a link to make a doodle QR' }).waitFor();
});

await step('Image Converter resizes PNG to 320px JPEG and downloads it', async () => {
  await goto('/tools/image-converter');
  await page.locator('.tool-workbench input[type=file]').setInputFiles(fixture('sample.png'));
  await page.locator('.image-preview img').waitFor();
  await page.locator('#image-max-width').fill('320');
  await page.getByRole('button', { name: 'JPEG', exact: true }).click();
  await page.getByRole('button', { name: 'Convert image' }).click();
  await page.locator('.result-card').waitFor();
  assert.match(await page.locator('.result-card').innerText(), /320 × 200/);
  const jpeg = await download(page.getByRole('button', { name: /Download JPEG/ }), 'sample-320.jpg');
  assert.deepEqual([...jpeg.buffer.subarray(0, 3)], [0xff, 0xd8, 0xff]);
  assert.ok(jpeg.buffer.length > 1000);
});

await step('Image Converter crops interactively to a square PNG', async () => {
  await goto('/tools/image-converter');
  await page.locator('.tool-workbench input[type=file]').setInputFiles(fixture('sample.png'));
  await page.locator('.image-preview img').waitFor();
  await page.getByRole('button', { name: 'Crop image' }).click();
  assert.equal(await page.locator('.crop-box').count(), 1);
  const before = await page.locator('.crop-bar-head .mono').innerText();
  const handle = await page.locator('.crop-handle--se').boundingBox();
  assert.ok(handle, 'crop corner handle should be visible');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x - 70, handle.y - 40, { steps: 6 });
  await page.mouse.up();
  const afterDrag = await page.locator('.crop-bar-head .mono').innerText();
  assert.notEqual(afterDrag, before, 'dragging the corner handle should resize the crop box');

  await page.getByRole('button', { name: 'Reset crop' }).click();
  await page.getByRole('button', { name: '1:1', exact: true }).click();
  assert.match(await page.locator('.crop-bar').innerText(), /400 × 400 px/);
  assert.match(await page.locator('.image-preview-meta').innerText(), /cropped to 400 × 400/);
  await page.getByRole('button', { name: 'PNG', exact: true }).click();
  await page.getByRole('button', { name: 'Convert image' }).click();
  await page.locator('.result-card').waitFor();
  assert.match(await page.locator('.result-card').innerText(), /400 × 400/);
  const cropped = await download(page.getByRole('button', { name: /Download PNG/ }), 'sample-cropped.png');
  assert.deepEqual([...cropped.buffer.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(cropped.buffer.readUInt32BE(16), 400);
  assert.equal(cropped.buffer.readUInt32BE(20), 400);
});

await step('Merge PDFs combines two generated PDFs into one five-page file', async () => {
  const makePdf = async (pages, title) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i += 1) doc.addPage([300, 400]);
    doc.setTitle(title);
    return Buffer.from(await doc.save());
  };
  const first = path.join(OUT, 'merge-a.pdf');
  const second = path.join(OUT, 'merge-b.pdf');
  fs.writeFileSync(first, await makePdf(2, 'First'));
  fs.writeFileSync(second, await makePdf(3, 'Second'));

  await goto('/tools/merge-pdf');
  await page.locator('.tool-workbench input[type=file]').setInputFiles([first, second]);
  await page.locator('.file-row').nth(1).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.file-row').length === 2 && document.querySelectorAll('.file-row-error').length === 0);
  await page.getByRole('button', { name: /Merge 2 PDFs/ }).click();
  await page.locator('.result-card').waitFor();
  assert.match(await page.locator('.result-card').innerText(), /5 pages/);
  const merged = await download(page.getByRole('button', { name: 'Download PDF' }), 'merged.pdf');
  const doc = await PDFDocument.load(merged.buffer);
  assert.equal(doc.getPageCount(), 5);
});

await step('Password Generator creates strong passwords and honours the controls', async () => {
  await goto('/tools/password-generator');
  const password = () => page.locator('.password-text').innerText();
  const first = await password();
  assert.equal(first.length, 20);
  assert.match(first, /^[A-Za-z0-9!@#$%^&*()\-_=+\[\]{};:,.?/]+$/);
  await page.getByRole('button', { name: 'Generate new' }).click();
  const second = await password();
  assert.notEqual(first, second);
  assert.equal(second.length, 20);

  await page.getByRole('button', { name: '32', exact: true }).click();
  assert.equal((await password()).length, 32);

  for (const type of ['Uppercase', 'Lowercase', 'Numbers', 'Symbols']) {
    await page.getByRole('checkbox', { name: new RegExp(type) }).uncheck();
  }
  await page.locator('.password-empty').waitFor();
  assert.ok(await page.getByRole('button', { name: 'Generate new' }).isDisabled());

  await page.getByRole('checkbox', { name: /Uppercase/ }).check();
  await page.getByRole('checkbox', { name: /Numbers/ }).check();
  const limited = await password();
  assert.equal(limited.length, 32);
  assert.match(limited, /^[A-Z0-9]+$/);
  assert.match(limited, /[A-Z]/);
  assert.match(limited, /[0-9]/);
});

await step('File & Base64 encodes a PNG and decodes it back byte-for-byte', async () => {
  await goto('/tools/file-base64');
  const original = fs.readFileSync(fixture('sample.png'));
  await page.locator('.tool-workbench input[type=file]').first().setInputFiles(fixture('sample.png'));
  const output = page.locator('.base64-output');
  await page.waitForFunction(() => (document.querySelector('.base64-output')?.value?.length ?? 0) > 1000);
  const raw = await output.inputValue();
  assert.equal(raw, original.toString('base64'));

  await page.getByRole('checkbox', { name: /Include/ }).check();
  assert.equal(await output.inputValue(), `data:image/png;base64,${raw}`);

  await page.getByRole('tab', { name: 'Base64 → File' }).click();
  await page.locator('#file-b64-input').fill(`data:image/png;base64,${raw}`);
  await page.locator('#file-b64-name').fill('roundtrip.png');
  await page.getByRole('button', { name: 'Decode to file' }).click();
  await page.locator('.base64-result-card').waitFor();
  const info = await page.locator('.base64-result-card').innerText();
  assert.match(info, /roundtrip\.png/);
  assert.match(info, /image\/png/);
  assert.match(info, /5\.3 KB/);
  const decoded = await download(page.getByRole('button', { name: 'Download file' }), 'roundtrip.png');
  assert.ok(decoded.buffer.equals(original), 'decoded file bytes should match the original PNG');
});

await step('Image to ASCII renders a photo with classic and Braille styles', async () => {
  await goto('/tools/image-to-ascii');
  await page.locator('.tool-workbench input[type=file]').first().setInputFiles(fixture('sample.png'));
  await page.waitForFunction(() => {
    const el = document.querySelector('.ascii-output');
    return Boolean(el && (el.textContent ?? '').split('\n').length > 8);
  });
  const classic = await page.locator('.ascii-output').evaluate((el) => el.textContent ?? '');
  assert.match(classic, /[#@%*+=-]/);
  assert.ok(classic.split('\n').length >= 16, 'classic ASCII should have a readable number of rows');

  await page.locator('#img-ascii-style').selectOption('braille');
  await page.waitForFunction(() => /[\u2800-\u28FF]/.test(document.querySelector('.ascii-output')?.textContent ?? ''));
  const braille = await page.locator('.ascii-output').evaluate((el) => el.textContent ?? '');
  assert.match(braille, /[\u2800-\u28FF]/);
  const txt = await download(page.getByRole('button', { name: 'Download .txt' }), 'image-ascii.txt');
  assert.equal(txt.buffer.toString('utf8'), braille);
});

await step('Text to ASCII renders Latin and Amharic art, including classic ASCII mode', async () => {
  await goto('/tools/text-to-ascii');
  const artText = () => page.locator('.ascii-output').evaluate((el) => el.textContent ?? '');
  await page.waitForFunction(() => {
    const el = document.querySelector('.ascii-output');
    return Boolean(el && el.getAttribute('aria-busy') === 'false' && (el.textContent ?? '').length > 80);
  });
  const defaultArt = await artText();
  assert.match(defaultArt, /█/);
  assert.ok(defaultArt.split('\n').length > 5);

  const fontsReady = await page.evaluate(async () => {
    await document.fonts.load('800 100px "Noto Sans Ethiopic Variable"', 'ሰላም ዓለም');
    return document.fonts.check('800 100px "Noto Sans Ethiopic Variable"', 'ሰላም ዓለም');
  });
  assert.ok(fontsReady, 'Noto Sans Ethiopic should be loaded for Amharic');

  await page.getByRole('button', { name: 'ሰላም ዓለም', exact: true }).click();
  await page.waitForFunction(
    (previous) => {
      const el = document.querySelector('.ascii-output');
      return Boolean(
        el &&
          el.getAttribute('aria-busy') === 'false' &&
          (el.textContent ?? '') !== previous &&
          (el.textContent ?? '').length > 80,
      );
    },
    defaultArt,
  );
  const amharicBlocks = await artText();
  assert.match(amharicBlocks, /█/);
  assert.notEqual(amharicBlocks, defaultArt);

  await page.getByRole('button', { name: 'Classic ASCII', exact: true }).click();
  await page.waitForFunction(
    (previous) => {
      const el = document.querySelector('.ascii-output');
      const text = el?.textContent ?? '';
      return Boolean(
        el &&
          el.getAttribute('aria-busy') === 'false' &&
          text !== previous &&
          text.length > 50 &&
          /^[# \n]+$/.test(text),
      );
    },
    amharicBlocks,
  );
  const classicArt = await artText();
  assert.match(classicArt, /#/);
  assert.match(classicArt, /^[# \n]+$/);
  const txt = await download(page.getByRole('button', { name: 'Download .txt' }), 'ahadu-text-art.txt');
  assert.equal(txt.buffer.toString('utf8'), classicArt);

  await page.getByRole('button', { name: 'Braille', exact: true }).click();
  await page.waitForFunction(() => /[\u2800-\u28FF]/.test(document.querySelector('.ascii-output')?.textContent ?? ''));
  assert.match(await artText(), /[\u2800-\u28FF]/);
});

await step('Code to Image highlights code and exports a crisp 2× PNG', async () => {
  await goto('/tools/code-to-image');
  await page.locator('.code-shot').waitFor();
  assert.ok((await page.locator('.code-shot-ln').count()) >= 6, 'line numbers should render');
  assert.match(await page.locator('.code-shot-pre').innerText(), /pickTool/);
  await page.locator('#code-theme').selectOption('paper');
  await page.waitForFunction(() => (document.querySelector('.code-shot')?.getAttribute('style') ?? '').includes('--cs-bg'));
  const png = await download(page.getByRole('button', { name: 'Download PNG' }), 'code-shot-e2e.png');
  assert.deepEqual([...png.buffer.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.buffer.readUInt32BE(16), 1760, 'exported PNG should be 880px × 2 device pixels wide');
  assert.ok(png.buffer.readUInt32BE(20) > 500, 'exported PNG should include the full code canvas height');
  assert.ok(png.buffer.length > 20_000);
});

// ---------------------------------------------------------------------------
// Developer, everyday, and PDF workbench tools
// ---------------------------------------------------------------------------

await step('JWT Decoder, Regex Tester, YAML ↔ JSON, and Diff Checker work live', async () => {
  await goto('/tools/jwt-decoder');
  assert.match(await page.locator('.tool-pad').innerText(), /HS256/);
  await page.locator('#jwt-input').fill('bad');
  await page.locator('.alert').waitFor();

  await goto('/tools/regex-tester');
  await page.locator('#regex-pattern').fill('\\d+');
  await page.locator('#regex-text').fill('a1 b22 c333');
  assert.equal(await page.locator('.regex-mark').count(), 3);

  await goto('/tools/yaml-json');
  assert.match(await page.locator('#yaml-json-output').inputValue(), /"name": "Ahadu Tools"/);
  await page.getByRole('button', { name: 'JSON → YAML' }).click();
  await page.waitForFunction(() => document.querySelector('#yaml-json-output')?.value?.includes('name: Ahadu Tools'));

  await goto('/tools/diff-checker');
  await page.locator('#diff-left').fill('one\ntwo');
  await page.locator('#diff-right').fill('one\nthree\ntwo');
  await page.waitForFunction(() => document.querySelector('.diff-stats')?.textContent?.includes('1 added'));
});

await step('Cron Generator, HTML entities, timestamps, hashes, JSON→TS, and colour convert', async () => {
  await goto('/tools/cron-expression-generator');
  assert.match(await page.locator('.cron-description').innerText(), /weekday/i);
  assert.equal(await page.locator('.run-list li').count(), 5);

  await goto('/tools/html-entity-encoder');
  await page.locator('#html-entity-input').fill('<b>&"</b>');
  assert.equal(await page.locator('#html-entity-output').inputValue(), '&lt;b&gt;&amp;&quot;&lt;/b&gt;');

  await goto('/tools/unix-timestamp-converter');
  await page.locator('#timestamp-input').fill('0');
  assert.match(await page.locator('.tool-pad').innerText(), /1970-01-01T00:00:00\.000Z/);

  await goto('/tools/hash-generator');
  await page.locator('#hash-input').fill('abc');
  await page.waitForFunction(() =>
    (document.querySelector('.hash-list')?.textContent ?? '').includes('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'),
  );

  await goto('/tools/json-to-typescript');
  assert.match(await page.locator('#json-ts-output').innerText(), /interface Root/);

  await goto('/tools/color-converter');
  await page.locator('#color-convert-input').fill('rgb(255, 0, 0)');
  assert.match(await page.locator('.tool-pad').innerText(), /#FF0000/);
});

await step('QR reader, Wi-Fi QR, age, percentage, loan, date, currency, and unit calculators work', async () => {
  const qrPath = path.join(OUT, 'e2e-qr.png');
  fs.writeFileSync(qrPath, await QRCode.toBuffer('https://ahadu.dev/hello', { width: 300 }));
  await goto('/tools/qr-code-reader');
  await page.locator('#qr-file').setInputFiles(qrPath);
  await page.locator('#qr-reader-result').waitFor();
  assert.match(await page.locator('#qr-reader-result').innerText(), /https:\/\/ahadu\.dev\/hello/);

  await goto('/tools/wifi-qr-generator');
  await page.waitForFunction(() => document.querySelector('.qr-preview img')?.src?.startsWith('data:image/png'));

  await goto('/tools/age-calculator');
  await page.locator('#age-birth').fill('2000-01-01');
  await page.locator('#age-asof').fill('2020-01-01');
  assert.match(await page.locator('.big-result-line').innerText(), /20\s+years/);

  await goto('/tools/percentage-calculator');
  await page.locator('#pct-of-percent').fill('15');
  await page.locator('#pct-of-value').fill('2400');
  assert.equal(await page.locator('#pct-of-result').innerText(), '360');

  await goto('/tools/loan-calculator');
  await page.locator('#loan-principal').fill('100000');
  await page.locator('#loan-rate').fill('12');
  await page.locator('#loan-years').fill('1');
  await page.waitForFunction(() => document.querySelector('#loan-payment')?.textContent?.includes('8,884'));

  await goto('/tools/date-calculator');
  await page.locator('#date-start').fill('2026-01-01');
  await page.locator('#date-end').fill('2026-01-15');
  await page.waitForFunction(() => document.querySelector('.tool-pad')?.textContent?.includes('14'));

  await goto('/tools/currency-converter');
  await page.locator('#currency-amount').fill('1');
  assert.match(await page.locator('#currency-result').innerText(), /155\.00/);

  await goto('/tools/unit-converter');
  await page.locator('#unit-value').fill('1');
  await page.locator('#unit-from').selectOption('m');
  await page.locator('#unit-to').selectOption('ft');
  assert.match(await page.locator('#unit-result').innerText(), /3\.2808/);
});

await step('Ethiopian tax calculator and invoice generator work', async () => {
  await goto('/tools/ethiopian-tax-calculator');
  await page.locator('#tax-gross').fill('10000');
  await page.locator('#tax-basic').fill('10000');
  assert.equal(await page.locator('#tax-employment-result').innerText(), '1,475.00');
  await page.locator('#tax-profit').fill('1000');
  await page.locator('#tax-turnover').fill('1000000');
  assert.match(await page.locator('.tool-pad').innerText(), /25,000\.00/);

  await goto('/tools/invoice-generator');
  await page.locator('#invoice-business').fill('Ahadu Test Co');
  const pdf = await download(page.getByRole('button', { name: /Download PDF invoice/ }), 'e2e-invoice.pdf');
  assert.equal(pdf.buffer.subarray(0, 5).toString('latin1'), '%PDF-');
  const doc = await PDFDocument.load(pdf.buffer);
  assert.ok(doc.getPageCount() >= 1);
});

const makeWorkbenchPdf = async (name, pages, withForm = false) => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i += 1) {
    const page = doc.addPage([400, 500]);
    page.drawText(`Hello Ahadu page ${i + 1}`, { x: 40, y: 420, size: 16, font });
  }
  if (withForm) {
    const form = doc.getForm();
    form.createTextField('fullName').addToPage(doc.getPage(0), { x: 40, y: 200, width: 200, height: 30 });
    form.createCheckBox('agree').addToPage(doc.getPage(0), { x: 40, y: 150, width: 20, height: 20 });
  }
  const target = path.join(OUT, name);
  fs.writeFileSync(target, await doc.save());
  return target;
};

await step('PDF compressor, PDF to Word, and Word to PDF convert locally', async () => {
  const src = await makeWorkbenchPdf('e2e-workbench.pdf', 2);
  await goto('/tools/pdf-compressor');
  await page.locator('#pdf-compress-file').setInputFiles(src);
  await page.locator('.util-card--accent').waitFor();
  const compact = await download(page.getByRole('button', { name: /Download optimised PDF/ }), 'e2e-compact.pdf');
  assert.equal((await PDFDocument.load(compact.buffer)).getPageCount(), 2);

  await goto('/tools/pdf-to-word');
  await page.locator('#pdf-word-file').setInputFiles(src);
  await page.locator('.util-card--accent').waitFor();
  const docx = await download(page.getByRole('button', { name: /Download \.docx/ }), 'e2e-out.docx');
  const zip = await JSZip.loadAsync(docx.buffer);
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Hello Ahadu page 1/);

  const wordZip = new JSZip();
  wordZip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  wordZip.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello from Word doc.</w:t></w:r></w:p></w:body></w:document>');
  const wordPath = path.join(OUT, 'e2e-input.docx');
  fs.writeFileSync(wordPath, await wordZip.generateAsync({ type: 'nodebuffer' }));
  await goto('/tools/word-to-pdf');
  await page.locator('#word-pdf-file').setInputFiles(wordPath);
  await page.locator('.util-card--accent').waitFor();
  const pdf = await download(page.getByRole('button', { name: /Download PDF/ }), 'e2e-word.pdf');
  assert.equal(pdf.buffer.subarray(0, 5).toString('latin1'), '%PDF-');
});

await step('PDF password protector, page organizer, and form filler work', async () => {
  const src = await makeWorkbenchPdf('e2e-tools.pdf', 3, true);
  await goto('/tools/pdf-password-protector');
  await page.locator('#pdf-password-file').setInputFiles(src);
  await page.locator('#pdf-user-password').fill('secret123');
  await page.getByRole('button', { name: 'Protect PDF' }).click();
  await page.locator('.util-card--accent').waitFor();
  const protectedPdf = await download(page.getByRole('button', { name: /Download protected PDF/ }), 'e2e-protected.pdf');
  assert.ok(protectedPdf.buffer.includes(Buffer.from('/Encrypt')));

  await goto('/tools/pdf-page-organizer');
  await page.locator('#pdf-organizer-file').setInputFiles(src);
  await page.locator('.page-card').nth(2).waitFor();
  await page.getByRole('button', { name: 'Move page 3 up' }).click();
  await page.getByRole('button', { name: 'Rotate page 1' }).click();
  await page.getByRole('button', { name: /Apply changes/ }).click();
  await page.locator('.util-card--accent').waitFor();
  const organized = await download(page.getByRole('button', { name: 'Download PDF' }), 'e2e-organized.pdf');
  const organizedDoc = await PDFDocument.load(organized.buffer);
  assert.equal(organizedDoc.getPageCount(), 3);
  assert.equal(organizedDoc.getPage(0).getRotation().angle, 90);

  await goto('/tools/pdf-form-filler');
  await page.locator('#pdf-form-file').setInputFiles(src);
  await page.locator('#form-fullName').fill('Abebe Bikila');
  await page.getByRole('checkbox', { name: 'agree' }).check();
  await page.getByRole('button', { name: /Fill & prepare PDF/ }).click();
  await page.locator('.util-card--accent').waitFor();
  const filled = await download(page.getByRole('button', { name: /Download filled PDF/ }), 'e2e-filled.pdf');
  const filledDoc = await PDFDocument.load(filled.buffer);
  assert.equal(filledDoc.getForm().getTextField('fullName').getText(), 'Abebe Bikila');
  assert.equal(filledDoc.getForm().getCheckBox('agree').isChecked(), true);
});

// ---------------------------------------------------------------------------
// Cloud-backed tools: live Worker + KV
// ---------------------------------------------------------------------------

await step('suggestion box sends an idea to the Worker and resets for another', async () => {
  await goto('/');
  const ideaField = page.locator('#suggestion-idea');
  await ideaField.fill('hi');
  assert.ok(await page.getByRole('button', { name: 'Send suggestion' }).isDisabled(), 'short ideas should be blocked');
  const idea = `E2E idea ${Date.now()}: a tiny browser tool that turns a shopping list into a checklist.`;
  await ideaField.fill(idea);
  await page.locator('#suggestion-name').fill('E2E');
  await page.getByRole('button', { name: 'Send suggestion' }).click();
  await page.locator('.suggestion-success').waitFor({ timeout: 15000 });
  assert.match(await page.locator('.suggestion-success').innerText(), /Idea received/);
  await page.getByRole('button', { name: 'Suggest another tool' }).click();
  await page.locator('#suggestion-idea').waitFor();
  assert.equal(await page.locator('#suggestion-idea').inputValue(), '');
  assert.match(await page.locator('.suggestion-form-head').innerText(), /ideas? in the box so far/);
});

let createdSnippetUrl = '';
await step('Share Snippet creates a live Worker/KV link and the snippet page reads it back', async () => {
  await goto('/tools/share-snippet');
  await page.locator('.cloud-strip', { hasText: 'shared so far' }).waitFor({ timeout: 12000 });
  assert.doesNotMatch(await page.locator('.cloud-strip').innerText(), /Stats unavailable/);
  const unique = `e2e-${Date.now()}`;
  await page.locator('#share-title').fill(`E2E note ${unique}`);
  await page.selectOption('#share-language', 'JavaScript');
  await page.selectOption('#share-expiry', '7');
  await page
    .locator('#share-content')
    .fill(`// ${unique}\nconst answer = 6 * 7;\nconsole.log("share me", answer);`);
  await page.getByRole('button', { name: 'Create share link' }).click();
  await page.locator('.share-result').waitFor();
  const resultText = await page.locator('.share-result').innerText();
  assert.match(resultText, /live for 7 days/);
  createdSnippetUrl = (await page.locator('.share-link-box code').innerText()).trim();
  assert.ok(createdSnippetUrl.startsWith(`${BASE}/s/`), `unexpected share URL: ${createdSnippetUrl}`);

  await page.goto(createdSnippetUrl, { waitUntil: 'networkidle' });
  await page.locator('.snippet-card').waitFor();
  assert.match(await page.locator('.snippet-title-wrap h1').innerText(), new RegExp(unique));
  assert.match(await page.locator('.snippet-title-wrap').innerText(), /JavaScript/);
  assert.match(await page.locator('.snippet-code').innerText(), new RegExp(`// ${unique}`));
  assert.match(await page.locator('.snippet-code').innerText(), /const answer = 6 \* 7;/);
});

await step('unknown snippet id shows a friendly not-found state', async () => {
  await goto('/s/zzzzzzzz');
  await page.locator('.snippet-state').waitFor();
  assert.match(await page.locator('.snippet-state').innerText(), /gone or never existed/i);
});

// ---------------------------------------------------------------------------
// Ebook converter: MOBI via WASM, EPUB via local unzip, SVG + inline images
// ---------------------------------------------------------------------------

async function convertBook(fileName, outputName, expectations = {}) {
  const fileInput = page.locator('.tool-workbench .converter > input[type=file]');
  await fileInput.setInputFiles(fixture(fileName));
  await page.getByRole('button', { name: 'Convert to PDF' }).click();
  await page.locator('.converter-success').waitFor({ timeout: 90000 });
  const successText = await page.locator('.converter-success').innerText();
  const pdf = await download(page.getByRole('button', { name: 'Download PDF' }), outputName);
  const doc = await PDFDocument.load(pdf.buffer);
  if (expectations.minPages) assert.ok(doc.getPageCount() >= expectations.minPages, `expected ≥ ${expectations.minPages} pages, got ${doc.getPageCount()}`);
  if (expectations.exactPages) assert.equal(doc.getPageCount(), expectations.exactPages);
  if (expectations.title) assert.equal(doc.getTitle(), expectations.title);
  if (expectations.minBytes) assert.ok(pdf.buffer.length >= expectations.minBytes, `expected ≥ ${expectations.minBytes} bytes, got ${pdf.buffer.length}`);
  if (expectations.matches) assert.match(successText, expectations.matches);
  assert.ok(pdf.buffer.subarray(0, 5).toString('latin1') === '%PDF-', 'output should be a PDF');
  await page.getByRole('button', { name: 'Convert another' }).click();
  return { pages: doc.getPageCount(), bytes: pdf.buffer.length, successText };
}

await step('Ebook to PDF converts MOBI with the WebAssembly core', async () => {
  await goto('/tools/ebook-to-pdf');
  const result = await convertBook('alice.mobi', 'alice-mobi.pdf', {
    minPages: 60,
    title: "Alice's Adventures in Wonderland",
    minBytes: 300_000,
    matches: /Unpacked in \d+ ms on this device/,
  });
  assert.ok(result.pages >= 60);
});

await step('Ebook to PDF converts EPUB 2 locally and preserves cover + chapters', async () => {
  const result = await convertBook('alice.epub', 'alice-epub.pdf', {
    minPages: 60,
    title: "Alice's Adventures in Wonderland",
    minBytes: 300_000,
    matches: /Unzipped and read locally/,
  });
  assert.ok(result.pages >= 60);
  assert.equal(await page.locator('.pdf-preview').count(), 0, 'preview only appears while a result is shown');
});

await step('Ebook to PDF converts illustrated EPUB with inline images', async () => {
  const result = await convertBook('alice-illustrated.epub', 'alice-illustrated-epub.pdf', {
    minPages: 25,
    minBytes: 500_000,
    matches: /Unzipped and read locally/,
  });
  assert.ok(result.pages >= 25);
});

await step('Ebook to PDF handles SVG images, nested paths, and remote-image privacy', async () => {
  await goto('/tools/ebook-to-pdf');
  await page.locator('.tool-workbench .converter > input[type=file]').setInputFiles(fixture('svg-test.epub'));
  await page.getByRole('button', { name: 'Convert to PDF' }).click();
  await page.locator('.converter-success').waitFor({ timeout: 60000 });
  const text = await page.locator('.converter-success').innerText();
  assert.match(text, /The SVG & Image Test Book/);
  assert.match(text, /Remote images weren’t fetched/);
  const pdf = await download(page.getByRole('button', { name: 'Download PDF' }), 'svg-test.pdf');
  const doc = await PDFDocument.load(pdf.buffer);
  assert.equal(doc.getPageCount(), 3);
  await page.locator('.pdf-preview iframe').waitFor();
  assert.ok(await page.locator('.pdf-preview iframe').getAttribute('src'));
});

await step('Ebook to PDF rejects a non-book file with a clear message', async () => {
  await goto('/tools/ebook-to-pdf');
  await page.locator('.tool-workbench .converter > input[type=file]').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not a book'),
  });
  await page.locator('.converter-error').waitFor();
  assert.match(await page.locator('.converter-error').innerText(), /isn’t a supported ebook/);
  await page.getByRole('button', { name: 'Try another book' }).click();
  await page.locator('.tool-workbench .dropzone').waitFor();
});

// ---------------------------------------------------------------------------
// 404, mobile, console hygiene
// ---------------------------------------------------------------------------

await step('unknown route renders the custom 404 page', async () => {
  await goto('/tools/not-a-real-tool');
  assert.match(await page.locator('.notfound').innerText(), /isn’t on the bench/);
  await page.getByRole('link', { name: /Back to Ahadu/ }).click();
  await page.waitForURL(`${BASE}/`);
  await page.locator('.tool-tile').last().waitFor();
  assert.ok((await page.locator('.tool-tile').count()) >= 17);
});

await step('all tool routes have no horizontal overflow', async () => {
  const required = [
    'ebook-to-pdf',
    'merge-pdf',
    'image-converter',
    'password-generator',
    'file-base64',
    'qr-studio',
    'color-lab',
    'color-wheel',
    'image-to-ascii',
    'text-to-ascii',
    'code-to-image',
    'markdown-studio',
    'text-tidy',
    'share-snippet',
    'base64-url',
    'file-checksum',
    'passphrase-forge',
  ];
  await goto('/');
  const slugs = await page.locator('.tool-tile').evaluateAll((tiles) =>
    tiles.map((tile) => (tile.getAttribute('href') ?? '').replace(/^\/tools\//, '')).filter(Boolean),
  );
  for (const slug of required) assert.ok(slugs.includes(slug), `missing route ${slug}`);
  for (const slug of slugs) {
    await goto(`/tools/${slug}`);
    assert.equal(await page.locator('.tool-hero h1').count(), 1, `${slug} should render`);
    await hasNoOverflow();
  }
});

await step('mobile layout: home, menu, converter and QR do not overflow', async () => {
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const mobilePage = await mobile.newPage();
  const mobileErrors = [];
  mobilePage.on('pageerror', (error) => mobileErrors.push(error.message));
  await mobilePage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  assert.ok((await mobilePage.locator('.tool-tile').count()) >= 17);
  await hasNoOverflow(mobilePage);
  await mobilePage.locator('.mobile-menu-btn').click();
  await mobilePage.locator('#mobile-nav').waitFor();
  assert.ok(await mobilePage.locator('#mobile-nav a', { hasText: 'All tools' }).isVisible());
  await mobilePage.locator('#mobile-nav a', { hasText: 'All tools' }).click();
  await mobilePage.waitForTimeout(350);
  await mobilePage.goto(`${BASE}/tools/ebook-to-pdf`, { waitUntil: 'networkidle' });
  await hasNoOverflow(mobilePage);
  await mobilePage.goto(`${BASE}/tools/qr-studio`, { waitUntil: 'networkidle' });
  await mobilePage.waitForFunction(() => !document.querySelector('.qr-preview-empty'));
  await hasNoOverflow(mobilePage);
  await mobilePage.goto(`${BASE}/tools/color-wheel`, { waitUntil: 'networkidle' });
  await mobilePage.locator('.wheel-overlay').waitFor();
  await hasNoOverflow(mobilePage);
  await mobilePage.goto(`${BASE}/tools/color-camera`, { waitUntil: 'networkidle' });
  await mobilePage.locator('.color-cam-stage').waitFor();
  await hasNoOverflow(mobilePage);
  assert.deepEqual(mobileErrors, []);
  await mobile.close();
});

await step('no browser console or runtime errors were recorded', async () => {
  assert.deepEqual(errors, []);
});

console.log(`\nAll ${passed} end-to-end checks passed against ${BASE}.`);
if (createdSnippetUrl) console.log(`Live snippet created during this run: ${createdSnippetUrl}`);

await browser.close();
