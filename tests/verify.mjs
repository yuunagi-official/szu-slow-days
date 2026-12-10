/* Self-contained regression & integrity verification suite for 深大出走 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n`, err);
    process.exitCode = 1;
  }
}

console.log('\n[1/3] Data & Asset Integrity');
const areas = JSON.parse(fs.readFileSync(path.join(root, 'data/areas.json'), 'utf8'));
const experiences = JSON.parse(fs.readFileSync(path.join(root, 'data/experiences.json'), 'utf8'));
const photos = JSON.parse(fs.readFileSync(path.join(root, 'data/photos.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const skyJs = fs.readFileSync(path.join(root, 'assets/sky.js'), 'utf8');

test('100 experiences, 88 areas, 72 photos intact with no broken refs', () => {
  assert.equal(experiences.length, 100);
  assert.equal(areas.length, 88);
  assert.equal(photos.length, 72);
  const areaIds = new Set(areas.map(a => a.id));
  const photoIds = new Set(photos.map(p => p.id));
  const expIds = new Set();
  for (const e of experiences) {
    assert.ok(!expIds.has(e.id), `Duplicate experience id: ${e.id}`);
    expIds.add(e.id);
    assert.ok(areaIds.has(e.areaId), `Missing areaId: ${e.areaId}`);
    for (const pid of e.photoIds || []) assert.ok(photoIds.has(pid), `Missing photoId: ${pid}`);
  }
});

test('all photo files & thumbnail variants exist on disk', () => {
  for (const ph of photos) {
    assert.ok(fs.existsSync(path.join(root, ph.file)), `Missing photo: ${ph.file}`);
    for (const v of ph.variants || []) {
      assert.ok(fs.existsSync(path.join(root, v.file)), `Missing thumb: ${v.file}`);
    }
  }
});

test('manifest.webmanifest is valid and points to existing icon', () => {
  assert.equal(manifest.short_name, '深大出走');
  assert.ok(fs.existsSync(path.join(root, manifest.icons[0].src)));
});

test('all SVG icon symbols referenced in HTML/JS exist in index.html', () => {
  const defined = new Set([...html.matchAll(/<symbol\s+id="(i-[a-z-]+)"/g)].map(m => m[1]));
  const usedHtml = [...html.matchAll(/href="#(i-[a-z-]+)"/g)].map(m => m[1]);
  const usedJs = [...appJs.matchAll(/icon\('([a-z-]+)'\)/g)].map(m => 'i-' + m[1]);
  for (const sym of [...usedHtml, ...usedJs]) {
    assert.ok(defined.has(sym), `Undefined SVG symbol: ${sym}`);
  }
});

test('no syntax errors in app.js, sky.js, forecast-core.js', () => {
  new Function(appJs);
  new Function(skyJs);
  new Function(fs.readFileSync(path.join(root, 'assets/forecast-core.js'), 'utf8'));
});

test('all static IDs queried in app.js and sky.js exist in index.html', () => {
  const staticIds = [
    'sky-card', 'sky-place', 'sky-regions', 'sky-refresh', 'sky-compare-btn', 'sky-compare-panel',
    'sky-update', 'sky-days', 'sky-content', 'sky-routes', 'sky-kind', 'sky-peek', 'sky-peek-title',
    'sky-peek-text', 'sky-atmosphere', 'hero-spotlight', 'collections-grid', 'collection-banner',
    'search-hints', 'quick-ready', 'decide-dialog', 'decide-result', 'decide-reroll', 'decide-go',
    'back-to-top', 'lightbox-dialog', 'filter-dialog', 'guide-dialog', 'about-dialog'
  ];
  for (const id of staticIds) {
    assert.ok(html.includes(`id="${id}"`), `Missing HTML id: ${id}`);
  }
});

test('styles.css supports light/dark tokens, 16:10 cards, compact mode, and mobile ergonomics', () => {
  assert.ok(css.includes(':root[data-theme="dark"]'));
  assert.ok(css.includes('body[data-glass="off"]'));
  assert.ok(css.includes('aspect-ratio: 16 / 10'));
  assert.ok(css.includes('.card-grid.is-compact'));
  assert.ok(css.includes('.guide-sticky-bar.is-scrolled'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('@media (prefers-reduced-transparency: reduce)'));
});

console.log('\n[2/3] Forecast Core Logic (assets/forecast-core.js)');
const SkyCore = require(path.join(root, 'assets/forecast-core.js'));

test('astronomy computes ordered sunrise/sunset golden & blue windows', () => {
  const loc = SkyCore.LOCATIONS[0];
  const a = SkyCore.astronomy('2026-12-10', loc);
  assert.ok(a.sunrise < a.sunset);
  assert.ok(a.sunriseBlue[0] < a.sunriseBlue[1]);
  assert.ok(a.sunriseGolden[0] < a.sunriseGolden[1]);
  assert.ok(a.sunsetGolden[0] < a.sunsetGolden[1]);
  assert.ok(a.sunsetBlue[0] < a.sunsetBlue[1]);
  assert.equal(a.sunsetGlow[0], a.sunset);
});

test('score handles ideal evening sky, heavy low cloud, missing clouds, and thunderstorm risk', () => {
  const ideal = SkyCore.score({
    low: 5, mid: 30, high: 65, pathLow: 10, pathMid: 20, visibility: 20000,
    aod: 0.12, rain: 0, rainProbability: 5, code: 1,
    rainComplete: true, probabilityComplete: true, codeComplete: true
  });
  assert.ok(ideal.value >= 65 && ideal.label === '可以期待');
  assert.equal(ideal.risk, false);

  const overcast = SkyCore.score({
    low: 95, mid: 80, high: 40, pathLow: 90, pathMid: 70, visibility: 6000,
    aod: 0.4, rain: 0.1, rainProbability: 30, code: 3,
    rainComplete: true, probabilityComplete: true, codeComplete: true
  });
  assert.ok(overcast.value < 20);

  const missingCloud = SkyCore.score({
    low: null, mid: 30, high: 50, pathLow: 10, pathMid: 10, visibility: 15000,
    aod: 0.2, rain: 0, rainProbability: 0, code: 1,
    rainComplete: true, probabilityComplete: true, codeComplete: true
  });
  assert.equal(missingCloud.value, null);
  assert.ok(missingCloud.missing.includes('云层'));

  const thunder = SkyCore.score({
    low: 10, mid: 30, high: 60, pathLow: 10, pathMid: 10, visibility: 15000,
    aod: 0.2, rain: 5, rainProbability: 85, code: 95,
    rainComplete: true, probabilityComplete: true, codeComplete: true
  });
  assert.equal(thunder.risk, true);
  assert.ok(thunder.value <= 10);
});

test('build & cacheStatus enforce schema v2, TTL, MAX_AGE, and midnight rollover', () => {
  const now = Date.parse('2026-12-10T10:00:00+08:00');
  const loc = SkyCore.LOCATIONS[0];
  const start = Date.parse('2026-12-10T00:00:00+08:00') / 1000;
  const times = Array.from({ length: 72 }, (_, i) => start + i * 3600);
  const mkSeries = (low, mid, high) => ({
    hourly: {
      time: times,
      cloud_cover_low: times.map(() => low),
      cloud_cover_mid: times.map(() => mid),
      cloud_cover_high: times.map(() => high),
      visibility: times.map(() => 18000),
      precipitation: times.map(() => 0),
      precipitation_probability: times.map(() => 10),
      weather_code: times.map(() => 1)
    }
  });
  const air = { hourly: { time: times, aerosol_optical_depth: times.map(() => 0.18) } };
  const built = SkyCore.build([mkSeries(8, 25, 60), mkSeries(10, 20, 40), mkSeries(12, 18, 45)], air, loc, now);
  assert.equal(built.version, 2);
  assert.equal(built.days.length, 3);
  assert.equal(SkyCore.cacheStatus(built, loc, now + 30 * 60 * 1000), 'fresh');
  assert.equal(SkyCore.cacheStatus(built, loc, now + 2 * 60 * 60 * 1000), 'stale');
  assert.equal(SkyCore.cacheStatus(built, loc, now + 7 * 60 * 60 * 1000), 'expired');
  assert.equal(SkyCore.cacheStatus(built, loc, Date.parse('2026-12-11T00:05:00+08:00')), 'invalid');
});

console.log('\n[3/3] Experience Domain Rules');
const areaMap = new Map(areas.map(a => [a.id, a]));
const merged = experiences.map(e => ({ ...areaMap.get(e.areaId), activity: 'walk', ...e, ...(e.placeOverrides || {}) }));

test('indoor detection identifies >= 15 indoor/rain-friendly spots', () => {
  const indoor = merged.filter(p => /室内/.test(p.comfort?.shade || ''));
  assert.ok(indoor.length >= 15, `Found only ${indoor.length} indoor places`);
});

test('all 5 sky regions map cleanly to curated sunset spots', () => {
  const sunsetRegions = new Set(merged.filter(p => p.sunset).map(p => p.sunset.region));
  for (const loc of SkyCore.LOCATIONS) {
    assert.ok(sunsetRegions.has(loc.id), `No sunset spot for region: ${loc.id}`);
  }
});

test('low-budget <=10 and same-area sibling counts match expectations', () => {
  const under10 = merged.filter(p => !p.costPending && p.cost[1] <= 10);
  assert.ok(under10.length >= 25, `Expected >= 25 under-10 places, got ${under10.length}`);
  const groups = new Map();
  for (const p of merged) groups.set(p.areaId, (groups.get(p.areaId) || 0) + 1);
  assert.ok([...groups.values()].filter(n => n > 1).length >= 8);
});

console.log(`\nSummary: ${passed} checks passed.\n`);
