import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const root = dirname(fileURLToPath(import.meta.url));
const source = join(root, 'src');
const dist = join(root, 'dist');
const readAsset = (name) => readFile(join(source, 'assets', name));
const run = promisify(execFile);
const pdfName = 'Ratta-Kidakarn-Visual-Resume.pdf';

const [template, stylesheet, interactions, fontLicense] = await Promise.all([
  readFile(join(source, 'index.html'), 'utf8'),
  readFile(join(source, 'resume.css'), 'utf8'),
  readFile(join(source, 'resume.js'), 'utf8'),
  readAsset('dm-sans-license.txt'),
]);
const page = template.replace('{{styles}}', () => stylesheet)
  .replace('{{interactions}}', () => interactions)
  .replace('{{licenses}}', () => fontLicense.toString('utf8').replaceAll('\r\n', '\n'));
const mediaTypes = {
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.pdf': 'application/pdf',
};
const assetTag = /\{\{asset:([\w.-]+)\}\}/g;
const names = [...new Set(Array.from(page.matchAll(assetTag), ([, name]) => name))];
const embedded = new Map(await Promise.all(names.map(async (name) => {
  const type = mediaTypes[extname(name)];
  if (!type) throw new Error('Unsupported asset type for ' + name);
  return [name, 'data:' + type + ';base64,' + (await readAsset(name)).toString('base64')];
})));
const document = page.replace(assetTag, (_, name) => embedded.get(name));

async function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await access(candidate, constants.X_OK);
      return candidate;
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EACCES') throw error;
    }
  }
  throw new Error('Set CHROME_PATH to the Chrome or Chromium executable to render the résumé PDF.');
}

// Print the same content before embedding its PDF, so the file never embeds itself.
const chrome = await findChrome();
const temp = await mkdtemp(join(tmpdir(), 'ratta-resume-print-'));
try {
  const printInput = join(temp, 'resume.html');
  const printOutput = join(temp, pdfName);
  await writeFile(printInput, document.replace('{{visual-resume}}', '#'));
  await run(chrome, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-sync', '--disable-extensions', '--no-pdf-header-footer', '--virtual-time-budget=1500',
    '--user-data-dir=' + join(temp, 'profile'), '--print-to-pdf=' + printOutput, pathToFileURL(printInput).href,
  ], { timeout: 60000 });
  const pdf = await readFile(printOutput);
  if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('Chrome did not produce a PDF.');
  const html = document.replace('{{visual-resume}}', () => 'data:application/pdf;base64,' + pdf.toString('base64'));
  await mkdir(dist, {recursive: true});
  await Promise.all([writeFile(join(dist, 'index.html'), html), writeFile(join(dist, pdfName), pdf)]);
  console.log('Built the standalone HTML and its matching visual résumé PDF.');
} finally {
  await rm(temp, {recursive: true, force: true});
}
