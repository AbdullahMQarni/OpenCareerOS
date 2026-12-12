// Re-download bundled fonts from immutable official sources. Run from spike root.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const manifest = JSON.parse(fs.readFileSync('fonts/manifest.json', 'utf8'));
for (const { name, url, sha256 } of manifest) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error(`Hash mismatch: ${name}`);
  fs.writeFileSync(`fonts/${name}`, bytes);
}
for (const [name, url] of [
  ['OFL-IBM-Plex.txt', 'https://raw.githubusercontent.com/IBM/plex/ba3013d72a8419a22c758cc51c44e04ac7ea565b/LICENSE.txt'],
  ['OFL-Amiri.txt', 'https://raw.githubusercontent.com/google/fonts/97b86ff6f36da243cc5de16185f9e82eebec2970/ofl/amiri/OFL.txt'],
]) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`License download failed: ${url}`);
  fs.writeFileSync(`fonts/${name}`, await response.text());
}