// Builds ready-to-load packages for each browser in dist/.
//   dist/chrome/   and dist/ad-cut-for-spotify-chrome.zip    (manifest.json at the root)
//   dist/firefox/  and dist/ad-cut-for-spotify-firefox.zip
// Chrome gets a manifest without Firefox-only keys, so it loads without any warning.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const source = path.join(root, 'extension');
const dist = path.join(root, 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));

const variants = {
  chrome: (m) => {
    m.background = { service_worker: m.background.service_worker };
    delete m.browser_specific_settings;
    return m;
  },
  firefox: (m) => {
    m.background = { scripts: m.background.scripts };
    return m;
  },
};

fs.mkdirSync(dist, { recursive: true });
for (const [name, adapt] of Object.entries(variants)) {
  const out = path.join(dist, name);
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(source, out, { recursive: true, filter: (f) => !path.basename(f).startsWith('.') });
  const m = adapt(JSON.parse(JSON.stringify(manifest)));
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(m, null, 2) + '\n');
  const zip = path.join(dist, `ad-cut-for-spotify-${name}.zip`);
  fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-rqX', zip, '.'], { cwd: out });
  console.log(`${name}: ${path.relative(root, out)}/ and ${path.relative(root, zip)}`);
}
