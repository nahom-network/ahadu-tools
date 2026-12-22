import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.BASE_URL ?? 'http://localhost:4173').replace(/\/+$/, '');
const OUT = path.join(ROOT, 'test-results');
fs.mkdirSync(OUT, { recursive: true });

const fixture = (name) => path.join(ROOT, 'tests', 'fixtures', name);
const CHROMIUM = process.env.CHROMIUM_PATH || '/usr/bin/chromium';

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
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
  await page.goto(`${BASE}${pathname}`, { waitUntil: 'networkidle' });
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
  assert.equal(await page.locator('.tool-tile').count(), 16);
  assert.match(await page.locator('h1').innerText(), /Everyday tools/);
  await page.locator('.footer-status', { hasText: 'Cloud API online' }).waitFor({ timeout: 12000 });
  await hasNoOverflow();
});

await step('shelf search and category filters work', async () => {
  await page.locator('#shelf-search-input').fill('qr');
  await page.locator('.tool-tile').first().waitFor();
  assert.equal(await page.locator('.tool-tile').count(), 1);
  assert.equal(await page.locator('.tool-tile h3').innerText(), 'QR Studio');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await page.getByRole('button', { name: /^Design/ }).click();
  assert.equal(await page.locator('.tool-tile').count(), 4);
  await page.getByRole('button', { name: /^All/ }).click();
  assert.equal(await page.locator('.tool-tile').count(), 16);
  await page.locator('#shelf-search-input').fill('zzzz');
  await page.locator('.shelf-empty').waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await page.locator('.tool-tile').count(), 16);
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
  await page.locator('.tool-tile').nth(15).waitFor();
  assert.equal(await page.locator('.tool-tile').count(), 16);
});

await step('all tool routes have no horizontal overflow', async () => {
  const slugs = [
    'ebook-to-pdf',
    'merge-pdf',
    'image-converter',
    'password-generator',
    'file-base64',
    'qr-studio',
    'color-lab',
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
  assert.equal(await mobilePage.locator('.tool-tile').count(), 16);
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
  assert.deepEqual(mobileErrors, []);
  await mobile.close();
});

await step('no browser console or runtime errors were recorded', async () => {
  assert.deepEqual(errors, []);
});

console.log(`\nAll ${passed} end-to-end checks passed against ${BASE}.`);
if (createdSnippetUrl) console.log(`Live snippet created during this run: ${createdSnippetUrl}`);

await browser.close();
