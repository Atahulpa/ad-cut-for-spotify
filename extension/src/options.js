const { api, DEFAULTS, TYPES, EMPTY_STATS, readSettings, writeSettings, readStats } = globalThis.AdCutForSpotify;

const $ = (id) => document.getElementById(id);
const NUMBER_FIELDS = ['threshold', 'confirmMs', 'maxAttempts', 'cooldownS'];
const TEXT_FIELDS = ['playButton', 'pauseWords', 'track'];
const STAT_LABELS = {
  detected: 'Ads detected',
  skipped: 'Ads skipped',
  failed: 'Ads still there after the maximum reloads',
  reloads: 'Reloads',
  otherTrack: 'Resumed on another track',
  resumeBlocked: 'Resume blocked (autoplay refused)',
};

let signals = [];

function notice(text, ok = true) {
  $('notice').textContent = text;
  $('notice').className = ok ? 'ok' : 'ko';
}

function copy(object) {
  return JSON.parse(JSON.stringify(object));
}

function drawSignals() {
  const zone = $('signals');
  zone.textContent = '';
  signals.forEach((s, i) => {
    const row = document.createElement('div');
    row.className = 'signal';

    const toggle = document.createElement('label');
    toggle.className = 'switch';
    toggle.title = 'Turn this signal on';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = s.enabled;
    box.addEventListener('change', () => (s.enabled = box.checked));
    toggle.append(box, document.createElement('span'));

    const body = document.createElement('div');
    body.className = 'body';
    const name = document.createElement('input');
    name.value = s.name;
    name.placeholder = 'Signal name';
    name.addEventListener('input', () => (s.name = name.value));

    const type = document.createElement('select');
    for (const [value, label] of Object.entries(TYPES)) {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = label;
      type.append(o);
    }
    type.value = s.type;
    type.addEventListener('change', () => (s.type = type.value));

    const pair = document.createElement('div');
    pair.className = 'pair';
    const target = document.createElement('input');
    target.value = s.target;
    target.placeholder = 'Target: CSS selector (if the type uses one)';
    target.addEventListener('input', () => (s.target = target.value));
    const pattern = document.createElement('input');
    pattern.value = s.pattern;
    pattern.placeholder = 'Pattern: text or regular expression';
    pattern.addEventListener('input', () => (s.pattern = pattern.value));
    pair.append(target, pattern);
    body.append(name, type, pair);

    const remove = document.createElement('button');
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => {
      signals.splice(i, 1);
      drawSignals();
    });

    row.append(toggle, body, remove);
    zone.append(row);
  });
}

function fill(settings) {
  $('mode').value = settings.mode;
  $('resume').value = settings.resume ? 'yes' : 'no';
  for (const f of NUMBER_FIELDS) $(f).value = settings[f];
  for (const f of TEXT_FIELDS) $(f).value = settings[f];
  signals = copy(settings.signals);
  drawSignals();
}

function checkSignals(list) {
  for (const s of list) {
    if (s.pattern) {
      try {
        new RegExp(s.pattern, 'i');
      } catch (e) {
        return `Invalid pattern in "${s.name || 'unnamed signal'}".`;
      }
    }
    if (s.target) {
      try {
        document.querySelector(s.target);
      } catch (e) {
        return `Invalid CSS selector in "${s.name || 'unnamed signal'}".`;
      }
    }
  }
  return '';
}

async function save() {
  const current = await readSettings();
  const settings = { ...current, mode: $('mode').value, resume: $('resume').value === 'yes', signals: copy(signals) };
  for (const f of NUMBER_FIELDS) {
    const n = Number($(f).value);
    if (!Number.isFinite(n) || n < 0) return notice(`Invalid value: ${f}.`, false);
    settings[f] = n;
  }
  for (const f of TEXT_FIELDS) settings[f] = $(f).value.trim();
  const error = checkSignals(settings.signals);
  if (error) return notice(error, false);
  await writeSettings(settings);
  notice('Settings saved.');
}

async function showStats() {
  const stats = await readStats();
  const table = $('stats');
  table.textContent = '';
  for (const [key, label] of Object.entries(STAT_LABELS)) {
    const tr = document.createElement('tr');
    const a = document.createElement('td');
    a.textContent = label;
    const b = document.createElement('td');
    b.textContent = stats[key];
    tr.append(a, b);
    table.append(tr);
  }
}

$('add').addEventListener('click', () => {
  signals.push({ name: 'New signal', type: 'element-present', target: '', pattern: '', enabled: true });
  drawSignals();
});
$('save').addEventListener('click', save);
$('defaults').addEventListener('click', async () => {
  const current = await readSettings();
  await writeSettings({ ...copy(DEFAULTS), enabled: current.enabled });
  fill(await readSettings());
  notice('Default settings restored.');
});
$('resetStats').addEventListener('click', async () => {
  await api.storage.local.set({ stats: { ...EMPTY_STATS } });
  showStats();
});
$('export').addEventListener('click', async () => {
  $('json').value = JSON.stringify(await readSettings(), null, 2);
});
$('import').addEventListener('click', async () => {
  try {
    const imported = JSON.parse($('json').value);
    if (!imported || !Array.isArray(imported.signals)) throw new Error('signals');
    const error = checkSignals(imported.signals);
    if (error) return notice(error, false);
    await writeSettings({ ...copy(DEFAULTS), ...imported });
    fill(await readSettings());
    notice('Settings imported.');
  } catch (e) {
    notice('Unreadable text: paste settings exported from this page.', false);
  }
});

api.storage.onChanged.addListener((changes) => {
  if (changes.stats) showStats();
});

readSettings().then(fill);
showStats();
