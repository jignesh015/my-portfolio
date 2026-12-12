import { readFile, readdir, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const portfolio = JSON.parse(await readFile('src/content/portfolio.json', 'utf8'));
const games = JSON.parse(await readFile('src/content/games.json', 'utf8'));
const paths = ['', 'work', 'experience', 'games', ...portfolio.cases.map(item => `work/${item.id}`),
  ...games.map(item => `games/${item.id}`), 'games/filter/vr', 'games/filter/jam'];
const home = await readFile('dist/index.html', 'utf8');
const size = async (path) => (await stat(`dist/${path}`)).size;
const entryAssets = new Set([...home.matchAll(/(?:src|href)="[^"]*\/(assets\/[^"]+\.(?:js|css))"/g)].map(match => match[1]));
if (!entryAssets.size) throw Error('No initial build assets found');

let initialCode = gzipSync(home).length;
for (const file of entryAssets) {
  if (file.includes('WorkstationScene')) throw Error('The 3D renderer is preloaded');
  initialCode += gzipSync(await readFile(`dist/${file}`)).length;
}
if (initialCode > 200_000) throw Error('Initial home transfer exceeds 200 KB');
if (/<(?:img|picture|source)\b[^>]*desk-(?:wide|mobile)|class="desk-poster"/.test(home)) {
  throw Error('The homepage preloads a rendered desk image');
}

const assets = await readdir('dist/assets');
const sceneChunks = assets.filter(name => /^WorkstationScene.*\.js$/.test(name));
if (sceneChunks.length !== 1) throw Error('Expected one deferred 3D chunk');
const sceneChunk = await readFile(`dist/assets/${sceneChunks[0]}`);
const model = await size(portfolio.desk.model);
const additions = await Promise.all(['night.glb', 'suburb.jpg', 'dusk.jpg'].map(file => size('models/' + file)));
const deferred3D = gzipSync(sceneChunk).length + model + additions.reduce((a, b) => a + b, 0);
if (deferred3D > 1_500_000) throw Error('Deferred 3D transfer exceeds 1.5 MB');
const largestVideo = Math.max(...await Promise.all(games.map(game => size(game.video))));
if (largestVideo > 400_000) throw Error('A gameplay preview exceeds 400 KB');

for (const path of paths) {
  const html = await readFile(`dist/${path ? path + '/' : ''}index.html`, 'utf8');
  if (/<(?:video|canvas)\b/.test(html) || html.includes(portfolio.desk.model) || /<(?:img|link)[^>]+\.gif"/.test(html)) {
    throw Error(`Heavy media loaded by static markup on /${path}`);
  }
  if (!html.includes('Download CV')) throw Error(`Missing CV link on /${path}`);
}

console.log(JSON.stringify({ staticPages: paths.length, initialCodeGzipBytes: initialCode,
  modelBytes: model, deferred3DBytes: deferred3D, largestVideoBytes: largestVideo }, null, 2));
