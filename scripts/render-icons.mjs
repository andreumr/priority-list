// Renders public/icon.svg into the PNG icons the manifest and iOS need.
// Needs a Chromium via playwright-core, which is not a project dependency:
//   npx -p playwright-core node scripts/render-icons.mjs
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const svg = readFileSync(fileURLToPath(new URL('../public/icon.svg', import.meta.url)), 'utf8');
const sizes = { 'pwa-192x192.png': 192, 'pwa-512x512.png': 512, 'maskable-512x512.png': 512, 'apple-touch-icon.png': 180 };

const browser = await chromium.launch();
for (const [file, size] of Object.entries(sizes)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<body style="margin:0">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body>`,
  );
  writeFileSync(fileURLToPath(new URL(`../public/${file}`, import.meta.url)), await page.screenshot({ type: 'png' }));
  await page.close();
}
await browser.close();
