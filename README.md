<div align="center">

<img src="docs/icon-512.png" width="112" alt="Ad Cut for Spotify icon" />

# Ad Cut for Spotify

**An ad starts on the Spotify web player? The page reloads and the music comes back.**

![MIT license](https://img.shields.io/badge/license-MIT-5ef0b0?style=flat-square)
![Chrome](https://img.shields.io/badge/Chrome-supported-1c1e28?style=flat-square&logo=googlechrome&logoColor=white)
![Firefox](https://img.shields.io/badge/Firefox-supported-1c1e28?style=flat-square&logo=firefoxbrowser&logoColor=white)
![Safari](https://img.shields.io/badge/Safari-supported-1c1e28?style=flat-square&logo=safari&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-1c1e28?style=flat-square)
![No data collected](https://img.shields.io/badge/data%20collected-none-5ef0b0?style=flat-square)

<img src="docs/popup.png" width="320" alt="Extension popup during an ad" />

</div>

---

## The idea

On Spotify Free, reloading the web player during an ad often makes it go away. **Ad Cut for Spotify** **does that for you**:

1. it spots the ad on the page;
2. it reloads the tab (or closes it and opens a fresh one);
3. it starts the music again.

Everything happens in your browser: no server, no account, no data sent anywhere.

## How it works

```mermaid
flowchart TD
    A[Spotify web player<br/>open.spotify.com] -->|signals watched<br/>continuously| B{Enough signals<br/>for 1.5 s?}
    B -- no --> A
    B -- yes --> C[Reload the tab]
    C --> D[Click Play]
    D --> E{Still an ad?}
    E -- no --> F[✓ Ad skipped<br/>counter +1]
    E -- yes, under 3 attempts --> C
    E -- yes, 3 attempts --> G[Give up until<br/>the next ad]
```

**Detection.** The extension watches several **signals** at once:
- the word "advertisement" in the tab title;
- a player with no link to a track;
- the text shown in the player;
- the browser's media info;
- the "next" button being disabled.

By default, **2 of them must be true together for 1.5 seconds**. One clue alone is never enough, which avoids false alarms.

**Safeguards.** At most **3 reloads per ad**, with at least **20 seconds** between two. If Spotify brings the ad back every time, the extension gives up until the next ad instead of looping.

## Install

Ad Cut for Spotify is not in the extension stores (yet). Get the ready-made package from the **[latest release](https://github.com/Atahulpa/ad-cut-for-spotify/releases/latest)**. No terminal needed.

### Chrome (and Edge, Brave, Arc, Opera)
1. Download **`ad-cut-for-spotify-chrome.zip`** from the [latest release](https://github.com/Atahulpa/ad-cut-for-spotify/releases/latest).
2. Double-click it to unzip. You get a folder named `ad-cut-for-spotify-chrome`. Keep it somewhere it won't be deleted (Chrome loads the extension from there).
3. Open `chrome://extensions` and turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the **`ad-cut-for-spotify-chrome` folder** (the one that contains `manifest.json`). Don't pick the .zip.
5. Pin the Ad Cut for Spotify icon to the toolbar.

> "Manifest file is missing or unreadable"? You picked the wrong folder: choose the one that directly contains `manifest.json`.

### Firefox
- **To try it:** download **`ad-cut-for-spotify-firefox.zip`** from the [latest release](https://github.com/Atahulpa/ad-cut-for-spotify/releases/latest). Then open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick the .zip. It goes away when Firefox closes.
- **To keep it:** Firefox only keeps extensions signed by Mozilla. Upload the same .zip to [addons.mozilla.org](https://addons.mozilla.org/developers/) as "On your own" (self-distribution). Signing is free and automatic.

### Safari (Mac)
1. Open `safari/Ad Cut for Spotify/Ad Cut for Spotify.xcodeproj` in Xcode.
2. Pick your team in **Signing & Capabilities** (or "Sign to Run Locally") and run with **⌘R**.
3. In Safari, turn on **Settings → Advanced → Show features for web developers**, then **Settings → Developer → Allow unsigned extensions**. You need to do this again after each Safari restart.
4. In **Settings → Extensions**, tick **Ad Cut for Spotify** and allow it on `open.spotify.com`.

### ⚠️ Allow autoplay
After the reload, the extension clicks Play. If the browser blocks sound, the ad is skipped but the music won't restart on its own. Allow autoplay for `open.spotify.com`:

| Browser | Where |
|---|---|
| Chrome | Padlock left of the address → **Site settings** → **Sound: Allow** |
| Firefox | Padlock → **Autoplay** → **Allow Audio and Video** |
| Safari | **Safari → Settings for open.spotify.com** → **Auto-Play: Allow All Auto-Play** |

## Usage

Open [open.spotify.com](https://open.spotify.com) and start the music. That's it. The popup shows:
- **an on/off switch** to pause the extension;
- **counters**: ads skipped, success rate, reloads;
- **live signals**: an orange dot is a signal that is on;
- **the last event**, for example "Ad skipped, music resumed".

## Tune the detection, no code needed

Spotify changes its website regularly. If an ad is no longer spotted, or a song is taken for an ad, fix it in **Settings**.

<img src="docs/settings.png" width="720" alt="Settings page" />

1. During an ad, click **Copy a snapshot** in the popup and paste the result into a file.
2. Do it again during a song.
3. Compare: whatever changes between the two makes a good signal.
4. In **Settings → Detection signals**, edit a signal or add one, then **Save**.

| Signal type | True when… |
|---|---|
| Tab title | the tab title matches the pattern |
| Media info | the title or artist reported to the browser matches the pattern |
| Element text | an element on the page (CSS selector) matches the pattern |
| Element present | an element on the page (CSS selector) exists |
| Link missing | an element exists but holds no link matching the pattern |

Patterns are case-insensitive regular expressions. A badly written pattern is refused on save and cannot break the extension. Settings can be exported and imported as text, to back them up or share them. **Restore default settings** puts everything back.

## Measured results

This table is filled from real listening sessions on a free account. The popup counters give the numbers.

| Browser | Listening time | Ads detected | Skipped | Missed | False alarms |
|---|---|---|---|---|---|
| Chrome | to be measured | | | | |
| Firefox | to be measured | | | | |
| Safari | to be measured | | | | |

The **default detection rules have not been checked against a real ad yet**. They rely on the current markers of the web player. If they miss an ad, follow "Tune the detection" above.

## Known limits
- **It depends on Spotify.** Nothing guarantees that a reload skips every ad: Spotify may bring it back. The success rate in the popup tells the truth.
- **The track may change.** After a reload, Spotify sometimes resumes on another song. The extension reports it but does not fix it.
- **Web player only.** The extension does not act on the Spotify desktop or mobile apps.
- **One Spotify tab at a time.**

## Roadmap
- [ ] Measure real results in each browser and fill the table
- [ ] Publish on the Chrome Web Store and addons.mozilla.org
- [ ] Smartphone, later. Ideas: a small Android app that restarts the Spotify app, Safari on iPhone. iPhone Shortcuts cannot detect an ad.

## Development

```bash
npm install
npx playwright install chromium
npm test                # end-to-end tests in Chromium
npm run build           # ready-to-load packages in dist/ (Chrome and Firefox)
npm run lint:firefox    # Firefox checks
npm run firefox         # starts Firefox with the extension
```

The tests load the extension in Chromium and replace `open.spotify.com` with a fake page (`tests/fake-player.html`) that mimics the player. They check:
- no action without an ad;
- a reload followed by the music restarting;
- the 3-attempt limit, without looping;
- the paused extension;
- the "close and reopen" mode;
- resistance to badly written settings.

```
extension/
  manifest.json      one manifest for Chrome, Firefox and Safari
  src/rules.js       default settings and shared helpers
  src/detector.js    watches the player, resumes playback
  src/background.js  reloads the tab, counters, safeguards
  src/popup.*        extension popup
  src/options.*      settings page
safari/              Xcode project (Mac wrapper for the extension)
scripts/build.js     builds the Chrome and Firefox packages
tests/               fake player page and tests
```

## Disclaimer

Personal and educational project, **not affiliated with Spotify**. Reloading the page during an ad may go against Spotify's terms of use: use it knowingly. If you love an artist, support them: Spotify Premium, concerts, merch.

## License

[MIT](LICENSE) © 2026 Atahulpa
