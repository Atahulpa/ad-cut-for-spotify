const { api, readSettings, writeSettings, readStats } = globalThis.AdCutForSpotify;

const $ = (id) => document.getElementById(id);

function time(date) {
  return new Date(date).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

async function render() {
  const settings = await readSettings();
  const stats = await readStats();
  const { live, lastMessage } = await api.storage.local.get(['live', 'lastMessage']);

  $('enabled').checked = settings.enabled;
  $('skipped').textContent = stats.skipped;
  $('reloads').textContent = stats.reloads;
  const tries = stats.skipped + stats.failed;
  $('rate').textContent = tries ? `${Math.round((stats.skipped / tries) * 100)}%` : '–';

  const recent = live && Date.now() - live.date < 60000;
  if (!settings.enabled) {
    $('status').textContent = 'Paused';
  } else if (recent && live.ad) {
    $('status').textContent = 'Ad detected';
  } else if (recent) {
    $('status').textContent = live.playing ? `Playing: ${live.track || 'music'}` : 'Spotify open, waiting';
  } else {
    $('status').textContent = 'On, Spotify not open';
  }

  const zone = $('signals');
  if (live && live.results) {
    zone.textContent = '';
    zone.classList.remove('muted');
    settings.signals.forEach((s, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      const dot = document.createElement('span');
      dot.className = 'dot' + (live.results[i] ? ' on' : '');
      const label = document.createElement('span');
      label.textContent = s.name + (s.enabled ? '' : ' (off)');
      if (!s.enabled) label.className = 'muted';
      row.append(dot, label);
      zone.append(row);
    });
    const summary = document.createElement('div');
    summary.className = 'muted';
    summary.style.marginTop = '6px';
    summary.style.fontSize = '12px';
    const count = live.results.filter(Boolean).length;
    summary.textContent = `${count} signal(s) on, ${settings.threshold} needed · updated at ${time(live.date)}`;
    zone.append(summary);
  }

  $('message').textContent = lastMessage ? `${time(lastMessage.date)} · ${lastMessage.text}` : '';
}

$('enabled').addEventListener('change', async (e) => {
  const settings = await readSettings();
  settings.enabled = e.target.checked;
  await writeSettings(settings);
});

$('options').addEventListener('click', () => api.runtime.openOptionsPage());

$('snapshot').addEventListener('click', async () => {
  const tabs = await api.tabs.query({ url: 'https://open.spotify.com/*' });
  if (!tabs.length) {
    $('message').textContent = 'Open open.spotify.com first.';
    return;
  }
  try {
    const snap = await api.tabs.sendMessage(tabs[0].id, { type: 'snapshot' });
    await navigator.clipboard.writeText(JSON.stringify(snap, null, 2));
    $('message').textContent = 'Snapshot copied. Paste it in a file during an ad and during a song to compare.';
  } catch (e) {
    $('message').textContent = 'Cannot read the Spotify tab: reload it and try again.';
  }
});

api.storage.onChanged.addListener(render);
render();
