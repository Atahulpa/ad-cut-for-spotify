// End-to-end tests: the extension is loaded in Chromium and open.spotify.com is replaced by a fake player page.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const EXTENSION = path.join(__dirname, '..', 'extension');
const FAKE_PLAYER = fs.readFileSync(path.join(__dirname, 'fake-player.html'), 'utf8');

let context;
let extensionId;

before(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-cut-for-spotify-'));
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, '--autoplay-policy=no-user-gesture-required'],
  });
  await context.route('https://open.spotify.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FAKE_PLAYER })
  );
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  extensionId = new URL(worker.url()).host;
});

after(async () => {
  await context?.close();
});

// Runs code in the extension's options page (access to its storage and helpers).
async function inExtension(fn, arg) {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/src/options.html`);
  const result = await page.evaluate(fn, arg);
  await page.close();
  return result;
}

const readStorage = () => inExtension(() => chrome.storage.local.get(null));

async function fastSettings(extra = {}) {
  await inExtension(async (e) => {
    await chrome.storage.local.clear();
    const s = await globalThis.AdCutForSpotify.readSettings();
    await globalThis.AdCutForSpotify.writeSettings({ ...s, cooldownS: 1, confirmMs: 500, ...e });
  }, extra);
}

async function waitUntil(condition, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const data = await readStorage();
    if (condition(data)) return data;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.fail(`Timed out. State: ${JSON.stringify(await readStorage(), null, 2)}`);
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function openSpotify(ads) {
  const page = await context.newPage();
  await page.goto(`https://open.spotify.com/?ads=${ads}`);
  await page.evaluate(() => window.play());
  await pause(1500); // time to remember the current track
  return page;
}

test('no ad: nothing happens', async () => {
  await fastSettings();
  const page = await openSpotify(1);
  await pause(2000);
  const { stats = {} } = await readStorage();
  assert.equal(stats.detected || 0, 0);
  assert.equal(stats.reloads || 0, 0);
  await page.close();
});

test('one ad: one reload, music resumes, ad counted as skipped', async () => {
  await fastSettings();
  const page = await openSpotify(1);
  await page.evaluate(() => window.startAd());
  const data = await waitUntil((d) => d.stats && d.stats.skipped >= 1);
  assert.equal(data.stats.detected, 1);
  assert.equal(data.stats.reloads, 1);
  assert.equal(data.stats.failed || 0, 0);
  assert.equal(data.stats.otherTrack || 0, 0);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('loads')), '2');
  assert.equal(await page.evaluate(() => navigator.mediaSession.playbackState), 'playing', 'playback must resume after the reload');
  await page.close();
});

test('stubborn ad: 3 reloads at most, then gives up without looping', async () => {
  await fastSettings();
  const page = await openSpotify(10);
  await page.evaluate(() => window.startAd());
  const data = await waitUntil((d) => d.stats && d.stats.failed >= 1, 60000);
  assert.equal(data.stats.reloads, 3);
  assert.equal(data.stats.detected, 1);
  assert.match(data.lastMessage.text, /giving up/);
  await pause(5000); // no further reload
  assert.equal((await readStorage()).stats.reloads, 3);
  await page.close();
});

test('extension paused: no action', async () => {
  await fastSettings({ enabled: false });
  const page = await context.newPage();
  await page.goto('https://open.spotify.com/?ads=1');
  await page.evaluate(() => window.startAd());
  await pause(3000);
  const { stats = {} } = await readStorage();
  assert.equal(stats.reloads || 0, 0);
  await page.close();
});

test('close-and-reopen mode: a new Spotify tab replaces the old one', async () => {
  await fastSettings({ mode: 'close-reopen' });
  const page = await openSpotify(1);
  const opened = context.waitForEvent('page', (p) => p.url().startsWith('https://open.spotify.com'));
  await page.evaluate(() => window.startAd());
  const fresh = await opened;
  await fresh.waitForLoadState();
  const data = await waitUntil((d) => d.stats && d.stats.reloads >= 1);
  assert.equal(data.stats.reloads, 1);
  assert.equal(page.isClosed(), true, 'the old tab must be closed');
  await fresh.close();
});

test('an invalid pattern in the settings breaks nothing', async () => {
  await fastSettings();
  await inExtension(async () => {
    const s = await globalThis.AdCutForSpotify.readSettings();
    s.signals[0].pattern = '(((';
    s.signals[1].target = '[[[';
    await globalThis.AdCutForSpotify.writeSettings(s);
  });
  const page = await openSpotify(1);
  await page.evaluate(() => window.startAd());
  // The other signals are still enough to detect the ad.
  const data = await waitUntil((d) => d.stats && d.stats.skipped >= 1);
  assert.equal(data.stats.detected, 1);
  await page.close();
});
