import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const presetArgument = process.argv[2];

if (!presetArgument) {
  console.error('Uso: npm run export:preset -- <preset.json> [salida.pdf]');
  process.exit(1);
}

const presetPath = path.resolve(presetArgument);
if (!existsSync(presetPath)) {
  console.error(`No existe el preset: ${presetPath}`);
  process.exit(1);
}

const preset = JSON.parse(await readFile(presetPath, 'utf8'));
const data = preset?.data ?? preset;
if (!data?.personalInfo || typeof data.personalInfo !== 'object') {
  console.error('El archivo no contiene un CV ni un preset compatible.');
  process.exit(1);
}

const launchBrowser = async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?.trim();
  if (executablePath) return chromium.launch({ headless: true, executablePath });
  try {
    return await chromium.launch({ headless: true, channel: 'chrome' });
  } catch {
    return chromium.launch({ headless: true, channel: 'msedge' });
  }
};

const server = await createServer({
  root: projectRoot,
  server: { host: '127.0.0.1', port: 0, strictPort: false },
  logLevel: 'error',
});
let browser;
let context;
let page;

try {
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === 'string') throw new Error('Vite no informó el puerto local.');

  browser = await launchBrowser();
  context = await browser.newContext({ acceptDownloads: true });
  page = await context.newPage();
  await page.addInitScript(({ cvData, theme }) => {
    localStorage.setItem('cv_builder_current_cv', JSON.stringify(cvData));
    localStorage.setItem('cv_builder_accent_theme', theme);
  }, { cvData: data, theme: preset?.theme ?? 'graphite' });
  await page.goto(`http://127.0.0.1:${address.port}`, { waitUntil: 'domcontentloaded' });

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-ats-pdf').click();
  const download = await downloadPromise;
  const outputPath = path.resolve(
    process.argv[3] ?? path.join(projectRoot, 'artifacts', download.suggestedFilename()),
  );
  await mkdir(path.dirname(outputPath), { recursive: true });
  await download.saveAs(outputPath);
  console.log(outputPath);
} finally {
  await page?.close();
  await context?.close();
  await browser?.close();
  await server.close();
}
