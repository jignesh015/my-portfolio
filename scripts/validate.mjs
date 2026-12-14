import { readFile, access } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
const site = JSON.parse(await readFile('src/content/site.json', 'utf8'));
const games = JSON.parse(await readFile('src/content/games.json', 'utf8'));
const socials = JSON.parse(await readFile('src/content/socials.json', 'utf8'));
const portfolio = JSON.parse(await readFile('src/content/portfolio.json', 'utf8'));
const ids = new Set();
const requiredSite = ['name','role','navigationLabel','skipLink','meta.title','meta.description','hero.greeting','hero.headline','hero.summary','hero.cta','hero.image','hero.imageSmall','hero.imageAlt','work.eyebrow','work.title','work.description','work.preview','work.stopPreview','work.previewLoading','work.previewError','work.gameLink','work.indexLabel','footer.title','footer.description','footer.backToTop'];
for (const path of requiredSite) {
  const value = path.split('.').reduce((part, key) => part?.[key], site);
  if (typeof value !== 'string' || !value.trim()) throw Error(`Missing site text: ${path}`);
}
const publicRoot = resolve('public') + sep;
async function localAsset(path) {
  if (path.startsWith('/')) throw Error(`Asset must be relative to the public folder: ${path}`);
  const absolute = resolve('public', path);
  if (!absolute.startsWith(publicRoot)) throw Error(`Asset outside public folder: ${path}`);
  await access(absolute);
}
function httpsUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error(`Invalid public URL: ${value}`);
}
function socialUrl(value, icon) {
  const url = new URL(value);
  if (icon === 'email') {
    if (url.protocol !== 'mailto:' || !url.pathname || url.username || url.password) throw Error(`Invalid email URL: ${value}`);
    return;
  }
  httpsUrl(value);
}
for (const link of site.navigation) if (!link.label?.trim() || !['#home','#work','#about','#contact'].includes(link.href)) throw Error('Invalid navigation entry');
for (const game of games) {
  for (const key of ['id', 'title', 'description', 'url', 'gif', 'poster', 'video', 'alt']) if (!game[key]?.trim()) throw Error(`Missing game field ${key}`);
  if (ids.has(game.id)) throw Error(`Duplicate game ID: ${game.id}`);
  ids.add(game.id);
  httpsUrl(game.url);
  await localAsset(game.gif); await localAsset(game.poster); await localAsset(game.video);
}
const socialKeys = new Set();
for (const social of socials) {
  if (!social.label?.trim() || !['github','linkedin','itch','email'].includes(social.icon) || socialKeys.has(social.icon)) throw Error('Invalid or duplicate social record');
  socialKeys.add(social.icon); socialUrl(social.url, social.icon);
}
await localAsset(site.hero.image); await localAsset(site.hero.imageSmall);
const layers = JSON.parse(await readFile('src/content/hero-layers.json', 'utf8'));
if (!site.hero.fallbackAlt?.trim()) throw Error('Missing fallback portrait description');
const layerIds = new Set();
for (const layer of layers) {
  if (!layer.id || layerIds.has(layer.id)) throw Error('Invalid or duplicate hero layer');
  layerIds.add(layer.id);
  for (const key of ['width','height','size']) if (!(layer[key] > 0)) throw Error(`Invalid hero ${key}`);
  for (const key of ['x','y','z','delay']) if (!Number.isFinite(layer[key])) throw Error(`Invalid hero ${key}`);
  await localAsset(layer.src); await localAsset(layer.small);
}
console.log(`Content and assets validated: ${games.length} games, ${socials.length} socials.`);
for (const key of ['eyebrow','title','image','imageSmall','imageAlt']) if (!site.about?.[key]?.trim()) throw Error(`Missing about.${key}`);
if (!Array.isArray(site.about.paragraphs) || site.about.paragraphs.length !== 2 || site.about.paragraphs.some(p => typeof p !== 'string' || !p.trim())) throw Error('About needs two paragraphs');
await localAsset(site.about.image); await localAsset(site.about.imageSmall);
for (const path of [portfolio.cv, portfolio.desk.model,
  'images/workstation/handheld-frame.webp', 'images/workstation/laptop-bodymirror.webp', 'images/workstation/experience-notebook.webp']) {
  await localAsset(path);
}
const caseIds = new Set();
for (const study of portfolio.cases) {
  if (!/^[a-z0-9-]+$/.test(study.id) || caseIds.has(study.id)) throw Error('Invalid or duplicate case study ID');
  caseIds.add(study.id);
  for (const key of ['title', 'label', 'company', 'category', 'summary', 'problem', 'contribution', 'detail']) {
    if (!study[key]?.trim()) throw Error(`Missing ${key} on ${study.id}`);
  }
  if (study.link) httpsUrl(study.link.url);
}
console.log(`Workstation assets and ${caseIds.size} case studies validated.`);
const artefacts = JSON.parse(await readFile('src/content/artefacts.json', 'utf8'));
const artefactIds = new Set();
for (const asset of artefacts) {
  if (!asset.id || artefactIds.has(asset.id)) throw Error('Invalid or duplicate artefact ID');
  artefactIds.add(asset.id);
  if (!['work','about'].includes(asset.section) || asset.semantic !== 'decorative') throw Error(`Invalid artefact section/status: ${asset.id}`);
  if (!['left','right'].includes(asset.anchor) || !['hide','edge'].includes(asset.mobile) || !['left','right','fade'].includes(asset.motion)) throw Error(`Invalid artefact placement: ${asset.id}`);
  for (const key of ['size','width','height']) if (!(asset[key] > 0)) throw Error(`Invalid artefact ${key}`);
  const validTop = /^(?:\d+(\.\d+)?(px|%)|calc\(100% - \d+px\))$/.test(asset.top);
  if (!validTop || !Number.isFinite(asset.rotation) || !Number.isFinite(asset.offsetX) || (asset.visiblePercent !== undefined && (!(asset.visiblePercent >= 30) || !(asset.visiblePercent <= 70))) || !(asset.opacity > 0 && asset.opacity <= 1)) throw Error('Invalid artefact style');
  await localAsset(asset.src);
}
console.log(`About and ${artefacts.length} decorative placements validated.`);
