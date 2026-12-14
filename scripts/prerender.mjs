import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getMeta, render, staticPaths } from '../.prerender/prerender.js';

const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const template = await readFile('dist/index.html', 'utf8');
if (!template.includes('<!--app-html-->') || !template.includes('<!--page-meta-->')) throw Error('Prerender template placeholders missing');
await Promise.all(staticPaths.map(async path => {
  const { title, description } = getMeta(path);
  const html = template.replace('<!--app-html-->', () => render(path))
    .replace('<!--page-meta-->', () => `<title>${escape(title)}</title><meta name="description" content="${escape(description)}">`);
  const directory = join('dist', path);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'index.html'), html);
}));
console.log(`Generated ${staticPaths.length} static portfolio pages.`);
