/*
 * Default settings and shared helpers.
 * Loaded by the page script, the background script, the popup and the options page.
 * Everything here can be changed from the options page, without touching the code.
 */
(function (root) {
  const api = root.browser ?? root.chrome;

  const DEFAULTS = {
    enabled: true,
    // How many signals must be true at the same time to call it an ad.
    threshold: 2,
    // How long those signals must stay true (milliseconds).
    confirmMs: 1500,
    // Maximum reloads for the same ad, then give up until the next one.
    maxAttempts: 3,
    // Minimum delay between two reloads (seconds).
    cooldownS: 20,
    // 'reload': reload the tab. 'close-reopen': close the tab and open a fresh one.
    mode: 'reload',
    // Resume playback after the reload.
    resume: true,
    playButton: '[data-testid="control-button-playpause"]',
    // Labels of the button while music is playing (it then offers "Pause").
    pauseWords: 'Pause|Mettre en pause|Pausar|Pausieren|Pausa|השהה',
    // Where to read the current track name (otherwise, the browser's media info).
    track: '[data-testid="context-item-info-title"], [data-testid="context-item-link"]',
    signals: [
      {
        name: 'The word "advertisement" in the tab title',
        type: 'tab-title',
        target: '',
        pattern: '^(Advertisement|Publicité|Annonce|Werbung|Publicidad|Pubblicità|פרסומת)\\b|Spotify\\s*[–-]\\s*(Advertisement|Publicité)',
        enabled: true,
      },
      {
        name: 'Player filled but without a link to a track or episode',
        type: 'link-missing',
        target: '[data-testid="now-playing-widget"]',
        pattern: '/(track|episode|chapter)/',
        enabled: true,
      },
      {
        name: 'The word "advertisement" shown in the player',
        type: 'element-text',
        target: '[data-testid="now-playing-widget"], [data-testid="now-playing-bar"] [data-testid*="ad" i]',
        pattern: '\\b(Advertisement|Publicité|Annonce|Sponsored|Sponsorisé|Werbung|Anuncio|פרסומת)\\b',
        enabled: true,
      },
      {
        name: 'Browser media info (title or artist)',
        type: 'media-session',
        target: '',
        pattern: '^(Advertisement|Publicité|Annonce|Spotify)$',
        enabled: true,
      },
      {
        name: '"Next" button disabled',
        type: 'element-present',
        target: '[data-testid="now-playing-bar"] [data-testid="control-button-skip-forward"]:disabled, [data-testid="now-playing-bar"] [data-testid="control-button-skip-forward"][aria-disabled="true"]',
        pattern: '',
        enabled: true,
      },
    ],
  };

  const TYPES = {
    'tab-title': 'The tab title matches the pattern',
    'media-session': 'The title or artist in the browser media info matches the pattern',
    'element-text': 'The text of an element (target) matches the pattern',
    'element-present': 'An element (target) is present on the page',
    'link-missing': 'The element (target) exists but contains no link matching the pattern',
  };

  const EMPTY_STATS = {
    detected: 0,
    skipped: 0,
    failed: 0,
    reloads: 0,
    otherTrack: 0,
    resumeBlocked: 0,
  };

  async function readSettings() {
    const { settings } = await api.storage.local.get('settings');
    return { ...DEFAULTS, ...(settings || {}) };
  }

  async function writeSettings(settings) {
    await api.storage.local.set({ settings });
  }

  async function readStats() {
    const { stats } = await api.storage.local.get('stats');
    return { ...EMPTY_STATS, ...(stats || {}) };
  }

  // A badly written pattern must never break the extension: it is simply ignored.
  function pattern(text) {
    if (!text) return null;
    try {
      return new RegExp(text, 'i');
    } catch (e) {
      return null;
    }
  }

  root.AdCutForSpotify = { api, DEFAULTS, TYPES, EMPTY_STATS, readSettings, writeSettings, readStats, pattern };
})(typeof globalThis !== 'undefined' ? globalThis : self);
