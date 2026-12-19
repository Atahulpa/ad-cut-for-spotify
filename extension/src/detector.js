/*
 * Page script on open.spotify.com.
 * Watches the player, reports ads to the background script and resumes playback after a reload.
 */
(function () {
  const { api, readSettings, pattern } = globalThis.AdCutForSpotify;

  let settings = null;
  let adStart = 0; // when the signals started to agree
  let adReported = false; // one report per ad and per page load
  let lastTrack = '';
  let lastState = '';
  let resuming = false;

  function textOf(el) {
    return [el.textContent, el.getAttribute('aria-label'), el.getAttribute('title')]
      .filter(Boolean)
      .join(' ');
  }

  function evaluateSignal(s) {
    if (!s.enabled) return false;
    const re = pattern(s.pattern);
    try {
      switch (s.type) {
        case 'tab-title':
          return !!re && re.test(document.title);
        case 'media-session': {
          const m = navigator.mediaSession && navigator.mediaSession.metadata;
          if (!m || !re) return false;
          return re.test(m.title || '') || re.test(m.artist || '');
        }
        case 'element-text':
          if (!s.target || !re) return false;
          return [...document.querySelectorAll(s.target)].some((el) => re.test(textOf(el)));
        case 'element-present':
          return !!s.target && !!document.querySelector(s.target);
        case 'link-missing': {
          if (!s.target || !re) return false;
          const box = document.querySelector(s.target);
          if (!box || !box.textContent.trim()) return false;
          return ![...box.querySelectorAll('a[href]')].some((a) => re.test(a.getAttribute('href')));
        }
        default:
          return false;
      }
    } catch (e) {
      // Invalid selector typed in the options: signal ignored.
      return false;
    }
  }

  function playButton() {
    try {
      return document.querySelector(settings.playButton);
    } catch (e) {
      return null;
    }
  }

  function isPlaying() {
    if (navigator.mediaSession && navigator.mediaSession.playbackState === 'playing') return true;
    const b = playButton();
    const re = pattern(settings.pauseWords);
    return !!b && !b.disabled && !!re && re.test(b.getAttribute('aria-label') || '');
  }

  function currentTrack() {
    try {
      const el = settings.track && document.querySelector(settings.track);
      if (el && el.textContent.trim()) return el.textContent.trim();
    } catch (e) {
      /* invalid selector: fall back to the browser media info */
    }
    const m = navigator.mediaSession && navigator.mediaSession.metadata;
    return m && m.title ? [m.title, m.artist].filter(Boolean).join(' · ') : '';
  }

  function send(message) {
    try {
      return api.runtime.sendMessage(message);
    } catch (e) {
      // Extension reloaded or disabled while the page stays open.
      return Promise.resolve(null);
    }
  }

  function check() {
    if (!settings) return;
    const results = settings.signals.map(evaluateSignal);
    const count = results.filter(Boolean).length;
    const ad = settings.enabled && count >= settings.threshold;
    const playing = isPlaying();

    if (!ad) {
      adStart = 0;
      adReported = false;
      const t = currentTrack();
      if (t) lastTrack = t;
    } else if (!adStart) {
      adStart = Date.now();
    }

    const confirmed = ad && Date.now() - adStart >= settings.confirmMs;
    if (confirmed && !adReported && !resuming) {
      adReported = true;
      send({ type: 'ad', track: lastTrack });
    }

    // Live state for the popup (sent only when it changes).
    const state = JSON.stringify({ results, ad: confirmed, playing, track: ad ? '' : lastTrack });
    if (state !== lastState) {
      lastState = state;
      send({ type: 'state', results, ad: confirmed, playing, track: ad ? '' : lastTrack });
    }
  }

  function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // After a reload: resume playback (if enabled), then check that the ad is gone.
  async function afterReload(click) {
    resuming = true;
    try {
      // Wait for the player to be ready (20 s at most).
      const end = Date.now() + 20000;
      while (Date.now() < end) {
        const b = playButton();
        if (b && !b.disabled) break;
        await wait(500);
      }
      await wait(1500);
      if (click && !isPlaying()) {
        const b = playButton();
        if (b && !b.disabled) b.click();
      }
      // Give the music (or an ad) time to start before judging.
      await wait(5000);
      const signals = settings.signals.map(evaluateSignal).filter(Boolean).length;
      if (signals >= settings.threshold) return; // still an ad: regular watching takes over
      if (isPlaying()) {
        send({ type: 'resume-ok', track: currentTrack() });
      } else {
        send({ type: 'resume-failed' });
      }
    } finally {
      resuming = false;
    }
  }

  // Raw snapshot used to tune signals without code: copied from the popup.
  function snapshot() {
    const m = navigator.mediaSession && navigator.mediaSession.metadata;
    const zone = document.querySelector('[data-testid="now-playing-bar"]') || document.querySelector('footer, aside');
    return {
      date: new Date().toISOString(),
      tabTitle: document.title,
      mediaSession: {
        state: navigator.mediaSession ? navigator.mediaSession.playbackState : null,
        title: m ? m.title : null,
        artist: m ? m.artist : null,
        album: m ? m.album : null,
      },
      signals: settings.signals.map((s) => ({ name: s.name, true: evaluateSignal(s) })),
      links: zone ? [...zone.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')) : [],
      markers: zone
        ? [...zone.querySelectorAll('[data-testid]')].map((el) => ({
            testid: el.getAttribute('data-testid'),
            text: textOf(el).replace(/\s+/g, ' ').trim().slice(0, 120),
            disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
          }))
        : [],
    };
  }

  api.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message && message.type === 'snapshot') {
      reply(snapshot());
    }
  });

  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) {
      readSettings().then((s) => (settings = s));
    }
  });

  (async function start() {
    settings = await readSettings();
    const answer = await send({ type: 'loaded' });
    if (answer && answer.resume) afterReload(settings.resume);
    // The progress bar changes constantly: checks are grouped (4 per second at most).
    let scheduled = false;
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        check();
      }, 250);
    };
    new MutationObserver(schedule).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    setInterval(check, 1000);
    check();
  })();
})();
