/*
 * Background script: decides when to reload Spotify, keeps the counters and the safeguards.
 * Chrome and Safari run it as a service worker, Firefox as a background script.
 */
if (typeof importScripts === 'function' && !globalThis.AdCutForSpotify) {
  importScripts('rules.js');
}

const { api, readSettings, readStats } = globalThis.AdCutForSpotify;

// The ad being handled. Kept in storage, because the background may sleep between two messages.
async function readPending() {
  const { pending } = await api.storage.local.get('pending');
  // After 3 minutes, the old ad is forgotten.
  if (pending && Date.now() - pending.since < 180000) return pending;
  return null;
}

async function record(change, message) {
  const stats = await readStats();
  for (const [key, add] of Object.entries(change)) stats[key] = (stats[key] || 0) + add;
  const data = { stats };
  if (message) data.lastMessage = { text: message, date: Date.now() };
  await api.storage.local.set(data);
}

async function reloadTab(tab, settings) {
  if (settings.mode === 'close-reopen') {
    await api.tabs.create({
      url: tab.url,
      index: tab.index,
      active: tab.active,
      pinned: tab.pinned,
      windowId: tab.windowId,
    });
    await api.tabs.remove(tab.id);
  } else {
    await api.tabs.reload(tab.id);
  }
}

async function onAd(tab, track) {
  const settings = await readSettings();
  if (!settings.enabled) return;
  const { lastReload = 0 } = await api.storage.local.get('lastReload');
  let pending = await readPending();

  if (!pending) {
    pending = { since: Date.now(), attempts: 0, trackBefore: track || '' };
    await record({ detected: 1 });
  }

  if (pending.attempts >= settings.maxAttempts) {
    await api.storage.local.remove('pending');
    await record({ failed: 1 }, `Ad still there after ${pending.attempts} reload(s): giving up until the next ad.`);
    return;
  }

  const waitS = Math.ceil((lastReload + settings.cooldownS * 1000 - Date.now()) / 1000);
  if (waitS > 0) {
    // Too early: try again as soon as the minimum delay is over.
    await api.storage.local.set({
      pending,
      lastMessage: { text: `Ad detected, reloading in ${waitS} s (minimum delay).`, date: Date.now() },
    });
    setTimeout(() => onAd(tab, track), waitS * 1000 + 200);
    return;
  }

  pending.attempts += 1;
  await api.storage.local.set({ pending, lastReload: Date.now() });
  await record({ reloads: 1 }, `Ad detected: reloading Spotify (attempt ${pending.attempts} of ${settings.maxAttempts}).`);
  await reloadTab(tab, settings);
}

async function onResumeOk(track) {
  const pending = await readPending();
  if (!pending) return;
  await api.storage.local.remove('pending');
  const before = (pending.trackBefore || '').trim();
  const other = before && track && !track.includes(before) && !before.includes(track);
  await record(
    other ? { skipped: 1, otherTrack: 1 } : { skipped: 1 },
    other ? `Ad skipped. Note: playback resumed on "${track}" instead of "${before}".` : 'Ad skipped, music resumed.'
  );
}

async function onResumeFailed() {
  const pending = await readPending();
  if (!pending) return;
  await api.storage.local.remove('pending');
  await record(
    { skipped: 1, resumeBlocked: 1 },
    'Ad skipped, but the music did not restart on its own: allow autoplay for open.spotify.com (see the README).'
  );
}

api.runtime.onMessage.addListener((message, sender, reply) => {
  const tab = sender && sender.tab;
  if (!message || !message.type) return undefined;

  switch (message.type) {
    case 'loaded':
      // A Spotify page just loaded: should playback be resumed?
      readPending().then((pending) => reply({ resume: !!pending }));
      return true; // asynchronous reply
    case 'ad':
      if (tab) onAd(tab, message.track);
      break;
    case 'resume-ok':
      onResumeOk(message.track);
      break;
    case 'resume-failed':
      onResumeFailed();
      break;
    case 'state':
      api.storage.local.set({
        live: {
          results: message.results,
          ad: message.ad,
          playing: message.playing,
          track: message.track,
          date: Date.now(),
        },
      });
      break;
    default:
      break;
  }
  return undefined;
});
